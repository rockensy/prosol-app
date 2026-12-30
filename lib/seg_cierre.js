/* PROSOL v4.62 · Cierre seguro del seguimiento del cliente — fuera del IIFE de app.js.
   Causa (OT 2775 Yankovic, 30/12): al enviar el reporte final, el celular subía primero TODAS las fotos y recién al final
   publicaba el reporte. Con señal lenta la subida se quedaba a medias (sin límite de tiempo) o la app se cerraba, y el
   reporte nunca llegaba: el enlace del cliente quedaba sin reporte, sin fotos ni firma.
   Corrección: toda OT enviada cuyo reporte no se cerró (h._segToken sin h._segCerrado) se publica aquí:
     1) primero el reporte completo de texto (actividades, trabajo, horas, quién recibe) → el cliente ya lo ve;
     2) después cada foto y la firma, una por una, con límite de 45 s; cada foto subida se guarda en la orden
        (h._segSubidas) y se vuelve a publicar el reporte con las fotos que van;
     3) al terminar marca la orden como cerrada (h._segCerrado). Si falta señal, sigue en el próximo intento
        (cada 60 s, al recuperar señal y al abrir la app). Las fotos ya subidas no se vuelven a subir. */
(() => {
  'use strict';
  const E = () => window._prosolEstado || {};
  const guardar = () => { try { window._prosolGuardarLocal && window._prosolGuardarLocal(); } catch (e) {} };
  const INICIO = Date.now();
  const vistas = {};          // token -> primera vez que se vio pendiente en esta sesión
  let ocupado = false;

  const conTiempo = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('tiempo')), ms))]);
  function reducir(dataUrl, max) {
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => { try { const e = Math.min(1, (max || 800) / Math.max(img.width, img.height)); const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        res(cv.toDataURL('image/jpeg', 0.72)); } catch (x) { res(null); } };
      img.onerror = () => res(null); img.src = dataUrl;
    });
  }
  function equipoTxt(serie) {
    const e = ((E().catalogo && E().catalogo.equipos) || []).find((q) => String(q.SERIE || '').toUpperCase() === String(serie || '').toUpperCase());
    if (!e) return null;
    return [(e.MARCA || 'GENERAC') + (e.MODELO ? ' ' + e.MODELO : ''), Number(e.POTENCIA_KW) > 0 ? e.POTENCIA_KW + ' kW' : ''].filter(Boolean).join(' · ');
  }
  function sgDeOT(h) { return Object.values(E().seguim || {}).find((s) => s.numero_ot && String(s.numero_ot) === String(h.NUMERO_OT)) || null; }
  function base(h) {
    const sg = sgDeOT(h);
    if (!sg) return { etapas: [], avances: [] };
    const m = sg.meta || {};
    return { clave_visita: sg.key, serie: m.serie || null, cliente_nombre: m.cliente || null, equipo_txt: m.equipo || null,
      tipo_mant: m.tipoMant || null, clase: m.clase || null, etapas: (sg.ev || []).map((x) => ({ e: x.e, t: x.t })),
      avances: (sg.av || []).map((x) => ({ t: x.t, texto: x.texto || '', n: x.n || 0, visible: x.visible !== false, fotos: x.fotos || [] })) };
  }
  // fotos elegidas para el seguimiento (por defecto todas) y la firma
  function fotosDe(h) {
    const eleg = Array.isArray(h._segFotos) ? h._segFotos : null;
    const conf = (f) => !eleg || eleg.includes(f.nombre);
    const fs = (h._fotos || []).filter((f) => f && f.dataUrl);
    return { fotos: fs.filter((f) => !/_firma\./i.test(f.nombre || '') && conf(f)), firma: fs.find((f) => /_firma\./i.test(f.nombre || '') && conf(f)) || null };
  }
  function datos(h, sub, fotos, firma) {
    const reporte = {
      fecha: h.FECHA || null, tipo: h.TIPO_OT || null, horas: h.HORAS_MAQUINA ?? null,
      actividades: (h.ACTIVIDADES || []).filter((a, i, arr) => !(a.NIVEL === 'sub' && arr.some((b) => b.NIVEL !== 'sub' && b.DESCRIPCION === a.DESCRIPCION)))
        .map((a) => ({ d: a.DESCRIPCION, n: a.NIVEL })),
      observaciones: h.TRABAJO_REALIZADO || '',
      ubicacion: h.GPS_LAT && h.GPS_LON ? 'https://maps.google.com/?q=' + h.GPS_LAT + ',' + h.GPS_LON : null,
      recibe: h.FIRMA_RECIBE || null, no_atendido: !!h.NO_ATENDIDO,
      fotos: fotos.map((f) => sub[f.nombre]).filter(Boolean),
      firma: firma ? (sub[firma.nombre] || null) : null
    };
    return Object.assign(base(h), {
      numero_ot: h.NUMERO_OT || null, serie: h.SERIE || null, cliente_nombre: h.RAZON_SOCIAL || null, equipo_txt: equipoTxt(h.SERIE),
      tecnico: E().tecnico || null, tipo_mant: h.TIPO_OT || null, clase: h.CLASE_VISITA || null, etapa: 'FINALIZADA', estado: 'FINALIZADA', reporte });
  }
  async function subir(token, f, i, max) {
    if (API.esEnlaceFoto(f.dataUrl)) return f.dataUrl;                       // ya es un enlace guardado
    const red = await reducir(f.dataUrl, max);
    if (!red) return null;
    const nombre = 'c' + String(i + 1).padStart(2, '0') + '_' + String(f.nombre || 'foto.jpg').replace(/[^\w.\-]/g, '_');
    return await conTiempo(API.subirFoto('seguimiento/' + token + '/' + nombre, red), window.__segFotoMs || 45000);
  }
  async function cerrarUna(h) {
    const token = h._segToken;
    const sub = h._segSubidas = h._segSubidas || {};
    const { fotos, firma } = fotosDe(h);
    await API.rpc('seguimiento_guardar', { p_token: token, p_datos: datos(h, sub, fotos, firma) });   // 1) texto ya visible
    const lado = fotos.length > 8 ? 720 : 800;
    let faltan = 0;
    const todas = fotos.map((f) => [f, lado]).concat(firma ? [[firma, 500]] : []);
    for (let i = 0; i < todas.length; i++) {
      const [f, max] = todas[i];
      if (sub[f.nombre]) continue;
      try {
        const url = await subir(token, f, i, max);
        if (url) { sub[f.nombre] = url; guardar(); await API.rpc('seguimiento_guardar', { p_token: token, p_datos: datos(h, sub, fotos, firma) }); }
      } catch (e) { faltan++; }
    }
    if (!faltan) { h._segCerrado = new Date().toISOString(); guardar(); }
    return faltan;
  }
  async function revisar() {
    if (ocupado || typeof API === 'undefined' || !API.hayNube() || navigator.onLine === false) return;
    const lim = Date.now() - 30 * 86400000;
    const pend = (E().historial || []).filter((h) => h && h._enviada && h._segToken && !h._segCerrado
      && (Date.parse(String(h._creado || h.FECHA || '').replace(' ', 'T')) || Date.now()) >= lim);
    if (!pend.length) return;
    ocupado = true;
    try {
      for (const h of pend) {
        const t = h._segToken;
        if (!vistas[t]) vistas[t] = Date.now();
        // si la OT se envió en esta sesión, se deja trabajar 3 min al envío original antes de retomarla
        if (vistas[t] > INICIO + 30000 && Date.now() - vistas[t] < (window.__segEsperaMs || 180000)) continue;
        try { await cerrarUna(h); } catch (e) { /* sin señal: se reintenta */ }
      }
    } finally { ocupado = false; }
  }
  window._prosolSegCierre = { revisar };
  setTimeout(revisar, 20000);
  setInterval(() => { if (document.visibilityState !== 'hidden') revisar(); }, 60000);
  window.addEventListener('online', () => setTimeout(revisar, 3000));
})();
