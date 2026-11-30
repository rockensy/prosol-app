/* PROSOL · lib/ruteo_core.js (v4.14) — F2 Ruteo de técnicos: lógica común de la web (🗺 Ruteo) y el celular (🧭 Mi ruta).
   Igual que data/ruteo.py del escritorio: punto de partida (RUTA_BASE), orden guardado (orden_ruta) o sugerido (siempre a la
   visita más cercana), km en línea recta, minutos estimados (km × 1,3 a 30 km/h), sin GPS al final por ciudad/zona/ciudadela,
   enlace de Google Maps y texto de WhatsApp. Módulo fuera del IIFE base.
   v4.16 (T1–T4, M2, aprobado 29/11 17:19): trayectoria por calles con OSRM (servicio público gratis, sin clave; si no
   responde, línea recta), km y minutos reales por tramo, guardada en el celular para verla sin señal · pin numerado con la
   siguiente por atender resaltada y las terminadas en verde · navegar la ruta completa en Google Maps por tramos de 10
   paradas · GPS real con precisión · catálogos compartidos para cargar varios días sin repetir descargas.
   v4.17 (S1–S7, D1–D3, aprobado 29/11 18:24 y 18:29): estado de cada visita con los 5 pasos del celular (📅 Programada ·
   🚚 En camino · 📍 En sitio · 🔧 En proceso · ✅ Finalizada) uniendo el seguimiento del celular (seguimiento_etapas),
   los toques de Mi ruta y el estado de la visita · colores de estado: azul pendiente, amarillo en atención, verde
   finalizada, rojo no realizada o con novedad · el día trae también las realizadas y no realizadas · dirección de la
   visita · ubicación aproximada (por confirmar) en la ruta, marcada «aprox.».
   v4.18 (C1–C6, aprobado 29/11 19:23 y 19:28): orden sugerido por calles con la matriz de tiempos de OSRM (respeta
   sentidos de vía y retornos; exacto hasta 10 paradas) · fin de ruta variable (última visita o regreso a un punto) en el
   cálculo, la trayectoria y la navegación · dirección siempre de la propia visita (la de la programación; si falta, la del
   cliente, sin textos de RUC/CI).
   v4.19 (Luis 29/11 20:01–20:08): el estado sigue la línea de tiempo (volver atrás en el celular o «🔄 Reiniciar estados»
   desde el Ruteo vuelven la visita a «Programada»). */
(() => {
  const FACTOR_VIA = 1.3, VEL_KMH = 30, SIN = '— sin asignar —';
  const PIE = 'Potenciado por ROCKENSY S.A. & MIG — Tec. Master Luis Martínez Ibáñez';
  const rad = (x) => x * Math.PI / 180;
  const NO_DIR = /^\s*(ruc|ci|c\.i\.?|c[eé]dula)\b|^[\s0-9/.\-]*$/i;
  const dirValida = (t) => { t = String(t || '').trim(); return !t || NO_DIR.test(t) ? '' : t; };
  function km(a, b) {
    if (!a || !b) return null;
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }
  const minutos = (k) => (k == null ? null : Math.round(k * FACTOR_VIA / VEL_KMH * 60));
  function gps(p) {
    const la = parseFloat(p && p.lat), lo = parseFloat(p && p.lng);
    return isFinite(la) && isFinite(lo) && !(la === 0 && lo === 0) ? { lat: la, lng: lo } : null;
  }
  // p = {id, hora, orden_ruta, lat, lng, ciudad, zona, ciudadela, ...}
  function ordenar(ps, origen, usarGuardado = true) {
    const con = ps.filter((p) => gps(p)), sin = ps.filter((p) => !gps(p));
    const kSin = (p) => [p.ciudad || '~', p.zona || '~', p.ciudadela || '~', p.hora || '99'].join('|');
    if (usarGuardado && ps.length && ps.every((p) => p.orden_ruta != null && p.orden_ruta !== '')) {
      return { lista: ps.slice().sort((a, b) => (+a.orden_ruta - +b.orden_ruta) || String(a.hora || '').localeCompare(String(b.hora || ''))), sugerido: false };
    }
    // v4.17: las ya atendidas (finalizadas / no realizadas) van primero, en el orden en que se cerraron; el resto se
    // ordena desde la última atendida con ubicación (donde está el técnico) o desde la partida
    const cerr = (p) => { const c = estado(p).clase; return c === 'fin' || c === 'nov'; };
    const tCierre = (p) => { const h = estado(p).horas; return hhmm(h.FINALIZADA || h.EN_PROCESO || h.EN_SITIO) || String(p.hora || '99').padStart(5, '0'); };
    const hechas = con.filter(cerr).sort((a, b) => tCierre(a).localeCompare(tCierre(b)));
    const enAt = con.filter((p) => estado(p).clase === 'aten').sort((a, b) => tCierre(a).localeCompare(tCierre(b)));   // las en atención, enseguida
    hechas.push(...enAt);
    const pend = con.filter((p) => !cerr(p) && estado(p).clase !== 'aten').sort((a, b) => String(a.hora || '99').localeCompare(String(b.hora || '99'))), res = hechas.slice();
    let pos = (hechas.length && gps(hechas[hechas.length - 1])) || origen || (pend[0] && gps(pend[0]));
    while (pend.length) {
      let mi = 0;
      pend.forEach((p, i) => { if (km(pos, gps(p)) < km(pos, gps(pend[mi]))) mi = i; });
      const s = pend.splice(mi, 1)[0]; res.push(s); pos = gps(s);
    }
    return { lista: res.concat(sin.sort((a, b) => kSin(a).localeCompare(kSin(b)))), sugerido: true };
  }
  function tramos(lista, origen) {
    let prev = origen || null, tot = 0;
    const out = lista.map((p, i) => {
      const g = gps(p), d = prev && g ? km(prev, g) : null;
      if (d != null) tot += d;
      if (g) prev = g;
      return Object.assign({}, p, { n: i + 1, km: d == null ? null : Math.round(d * 10) / 10, min: minutos(d), km_acum: Math.round(tot * 10) / 10 });
    });
    return { paradas: out, km: Math.round(tot * 10) / 10, min: minutos(tot) || 0 };
  }
  function enlaceMapa(lista, origen) {
    const pts = lista.map(gps).filter(Boolean).map((g) => g.lat.toFixed(6) + ',' + g.lng.toFixed(6));
    if (!pts.length) return '';
    let u = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + pts[pts.length - 1];
    if (origen) u += '&origin=' + origen.lat.toFixed(6) + ',' + origen.lng.toFixed(6);
    if (pts.length > 1) u += '&waypoints=' + encodeURIComponent(pts.slice(0, -1).slice(0, 9).join('|'));
    return u;
  }
  const comoLlegar = (g) => 'https://www.google.com/maps/dir/?api=1&destination=' + g.lat.toFixed(6) + ',' + g.lng.toFixed(6);
  const waze = (g) => 'https://waze.com/ul?ll=' + g.lat.toFixed(6) + ',' + g.lng.toFixed(6) + '&navigate=yes';
  function mensaje(tecnico, fecha, ruta, origen) {
    const L = ['*PROSOL · Ruta del ' + fecha + '*', 'Técnico: ' + tecnico,
      ruta.paradas.length + ' visita(s) · ≈ ' + ruta.km + ' km · ≈ ' + ruta.min + ' min de viaje', ''];
    ruta.paradas.forEach((p) => {
      L.push(p.n + '. ' + (p.hora ? p.hora + ' · ' : '') + (p.cliente || '') + ' · ' + (p.serie || ''));
      const d = [p.direccion, p.ciudadela, p.ciudad].filter(Boolean).join(', ');
      if (d) L.push('   📍 ' + d);
      if (p.contacto || p.telefono) L.push('   👤 ' + [p.contacto, p.telefono].filter(Boolean).join(' '));
      const g = gps(p);
      L.push(g ? '   🧭 ' + comoLlegar(g) : '   (sin GPS: ubicarlo al llegar; se guarda con la OT)');
    });
    const m = enlaceMapa(ruta.paradas, origen);
    if (m) L.push('', '🗺 Ruta completa: ' + m);
    if (ruta.enlace) L.push('📋 Rutero y avance: ' + ruta.enlace);
    L.push('', PIE);
    return L.join('\n');
  }
  const numWA = (tel) => { let d = String(tel || '').replace(/\D/g, ''); if (d.startsWith('593')) return d; if (d.startsWith('0')) d = d.slice(1); return d.length >= 8 ? '593' + d : ''; };
  async function base() {
    try { const r = (await API.select('config', { clave: 'RUTA_BASE' }).catch(() => []))[0]; if (r && r.valor) { const d = JSON.parse(r.valor); if (gps(d)) return { lat: +d.lat, lng: +d.lng, nombre: d.nombre || 'Oficina PROSOL' }; } } catch (e) {}
    return null;
  }
  // visitas de un día ya unidas con cliente, equipo (GPS) → paradas del ruteo
  // v4.15: + base adicional de ubicaciones (GPS del equipo → ubicación del equipo → del cliente), ruteros del día y
  // seguimiento de paradas (En camino / Llegué / Terminé)
  let CAT = null;
  function catalogos(fresco) {
    if (!fresco && CAT && Date.now() - CAT.t < 120000) return CAT.p;
    const p = Promise.all([API.select('clientes').catch(() => []), API.select('equipos').catch(() => []), API.select('tecnicos').catch(() => []),
      window.PROSOL_UBIC ? PROSOL_UBIC.traer() : Promise.resolve([])]);
    CAT = { t: Date.now(), p }; return p;
  }
  async function datosDia(fecha, opc) {
    const [vis, [cls, eqs, tecs, ubs], ruts] = await Promise.all([API.select('visitas_programadas', { fecha_programada: fecha }).catch(() => []),
      catalogos(!(opc && opc.cache)), API.select('ruteros', { fecha }).catch(() => [])]);
    const C = {}, E = {}, ES = {}; cls.forEach((c) => { C[c.id] = c; }); eqs.forEach((e) => { E[e.id] = e; if (e.serie) ES[e.serie] = e; });
    const IX = window.PROSOL_UBIC ? PROSOL_UBIC.indices(ubs) : { E: {}, C: {}, P: [] };
    const ids = vis.map((v) => v.id);
    const evs = ids.length ? await API.select('ruta_eventos', { id_visita: 'in.(' + ids.join(',') + ')' }).catch(() => []) : [];
    const EV = {}; evs.sort((a, b) => String(a.momento).localeCompare(String(b.momento))).forEach((x) => { (EV[x.id_visita] = EV[x.id_visita] || []).push(x); });
    const ESTADOS_DIA = ['PROGRAMADA', 'EJECUTADA', 'REALIZADA', 'NO_REALIZADA'];   // v4.17 · S5: también las ya atendidas
    const vivas = vis.filter((v) => ESTADOS_DIA.includes(String(v.estado || 'PROGRAMADA').toUpperCase()));
    const claves = []; vivas.forEach((v) => { if (v.id_escritorio) claves.push('PROG:' + v.id_escritorio); claves.push('PROG:' + v.id); });
    const SG = {};
    if (claves.length) { try { ((await API.rpc('seguimiento_etapas', { p_claves: claves })) || []).forEach((x) => { SG[x.clave_visita] = x; }); } catch (e) { /* sin etapas del celular */ } }
    const ps = vivas.map((v) => {
      const c = C[v.id_cliente] || {}, e = E[v.id_equipo] || ES[v.serie] || {};
      return { id: v.id, id_escritorio: v.id_escritorio, hora: v.hora || '', orden_ruta: v.orden_ruta, tecnico: (v.tecnico_asignado || '').trim() || SIN,
        cliente: c.razon_social || '', serie: v.serie || '', tipo: v.tipo_mantenimiento || '', aprobacion: v.aprobacion || '',
        ciudad: c.ciudad || '', zona: c.zona || '', ciudadela: c.ciudadela_urb || '', direccion: dirValida(e.ubicacion) || dirValida(c.direccion),   // v4.18 · C2
        contacto: v.contacto_cita || e.contacto || c.contacto || '', telefono: v.telefono_cita || e.contacto_tel || c.telefono || '',
        id_cliente: v.id_cliente || e.id_cliente || null, id_equipo: e.id || v.id_equipo || null,
        ...(() => { const m = window.PROSOL_UBIC ? PROSOL_UBIC.mejor(e.id ? e : null, IX, v.id_cliente || e.id_cliente) : (e.gps_lat != null ? { lat: e.gps_lat, lng: e.gps_lng, origen: 'GPS del equipo' } : null);
          return m ? { lat: m.lat, lng: m.lng, origen_gps: m.origen, aprox: !!m.aprox } : { lat: null, lng: null, origen_gps: '', aprox: false }; })(),
        eventos: EV[v.id] || [], estado_visita: String(v.estado || 'PROGRAMADA').toUpperCase(), novedad: String(v.novedad_tecnico || '').trim(),
        seg: SG['PROG:' + v.id_escritorio] || SG['PROG:' + v.id] || null };
    });
    const act = tecs.filter((t) => String(t.estado || 'ACTIVO').toUpperCase() === 'ACTIVO');
    fijarRoster(act.map(nombreTec));
    return { paradas: ps, tecnicos: act, partidas: IX.P, ruteros: ruts };
  }
  // origen: un punto para todos, o {técnico: punto} (cada rutero con su punto de partida)
  function rutas(paradas, origen, soloTec, fines) {
    const por = {};
    paradas.forEach((p) => { if (!soloTec || p.tecnico === soloTec) (por[p.tecnico] = por[p.tecnico] || []).push(p); });
    const R = {};
    Object.keys(por).sort().forEach((t) => {
      const o0 = origen && !('lat' in origen) ? (origen[t] || origen._def || null) : origen;
      const o = ordenar(por[t], o0), f0 = fines ? (fines[t] || null) : null;
      R[t] = Object.assign(tramos(o.lista, o0), { sugerido: o.sugerido, origen: o0, fin: f0 && gps(f0) ? { lat: +f0.lat, lng: +f0.lng, nombre: f0.nombre || 'Regreso' } : null });
    });
    return R;
  }
  // último toque de seguimiento de una parada y si va atrasada (sin «Llegué» pasada su hora, solo hoy)
  const EVT = { EN_CAMINO: '🚗 En camino', LLEGUE: '📍 Llegó', TERMINE: '✅ Terminó' };
  function avance(p, hoy) {
    const u = (p.eventos || []).slice(-1)[0];
    const llego = (p.eventos || []).some((x) => x.evento === 'LLEGUE' || x.evento === 'TERMINE');
    const ahora = new Date(), hh = String(ahora.getHours()).padStart(2, '0') + ':' + String(ahora.getMinutes()).padStart(2, '0');
    const atrasada = !!hoy && !llego && estado(p).clase === 'pend' && /^\d{1,2}:\d{2}$/.test(p.hora || '') && (p.hora.padStart(5, '0') < hh);
    return { ultimo: u ? u.evento : '', texto: u ? EVT[u.evento] + ' ' + String(u.momento || '').slice(11, 16) : 'Pendiente', atrasada,
      color: u ? ({ EN_CAMINO: '#2471A3', LLEGUE: '#E67E22', TERMINE: '#1E8449' })[u.evento] : '#95A5A6' };
  }
  // ── v4.16 · T1 trayectoria por calles (OSRM) ─────────────────────
  const OSRM = 'https://router.project-osrm.org/route/v1/driving/';
  const TZ = {}, FALLO = {};
  const clavePts = (pts) => pts.map((g) => (+g.lat).toFixed(5) + ',' + (+g.lng).toFixed(5)).join(';');
  function trazaGuardada(k) {
    if (TZ[k]) return TZ[k];
    try { const t = (JSON.parse(localStorage.getItem('prosol_trazas') || '{}'))[k]; if (t) TZ[k] = t; return t || null; } catch (e) { return null; }
  }
  function guardarTraza(k, t) {
    TZ[k] = t;
    try { const o = JSON.parse(localStorage.getItem('prosol_trazas') || '{}'); o[k] = t; const ks = Object.keys(o); while (ks.length > 60) delete o[ks.shift()];
      localStorage.setItem('prosol_trazas', JSON.stringify(o)); } catch (e) {}
  }
  async function trazar(pts) {
    if (!pts || pts.length < 2 || pts.length > 90) return null;
    const k = clavePts(pts), g = trazaGuardada(k); if (g) return g;
    if (FALLO[k] && Date.now() - FALLO[k] < 120000) return null;
    if (navigator.onLine === false) return null;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = setTimeout(() => ctl && ctl.abort(), 9000);
    try {
      const r = await fetch(OSRM + pts.map((p) => (+p.lng).toFixed(6) + ',' + (+p.lat).toFixed(6)).join(';') + '?overview=full&geometries=geojson&steps=false', ctl ? { signal: ctl.signal } : {});
      const j = await r.json(); const ro = j && j.code === 'Ok' && j.routes && j.routes[0];
      if (!ro) throw new Error('sin ruta');
      const t = { linea: ro.geometry.coordinates.map((c) => [+c[1].toFixed(6), +c[0].toFixed(6)]),
        legs: ro.legs.map((l) => ({ km: Math.round(l.distance / 100) / 10, min: Math.round(l.duration / 60) })),
        km: Math.round(ro.distance / 100) / 10, min: Math.round(ro.duration / 60) };
      guardarTraza(k, t); return t;
    } catch (e) { FALLO[k] = Date.now(); return null; } finally { clearTimeout(tm); }
  }
  // ruta (de tramos/rutas) → copia con la trayectoria por calles si ya está; si no, línea recta y la pide (alListo al llegar)
  function conTraza(ruta, alListo) {
    const o = ruta.origen && gps(ruta.origen) ? gps(ruta.origen) : null;
    const fn = ruta.fin && gps(ruta.fin) ? gps(ruta.fin) : null;
    const pts = (o ? [o] : []).concat(ruta.paradas.map(gps).filter(Boolean), fn ? [fn] : []);
    const recta = pts.map((g) => [g.lat, g.lng]);
    if (pts.length < 2) return Object.assign({}, ruta, { linea: recta, real: false });
    const t = trazaGuardada(clavePts(pts));
    if (!t) { trazar(pts).then((x) => { if (x && alListo) alListo(); }); return Object.assign({}, ruta, { linea: recta, real: false }); }
    let j = o ? 0 : -1;
    const paradas = ruta.paradas.map((p) => { if (!gps(p)) return Object.assign({}, p, { km: null, min: null }); const l = j >= 0 ? t.legs[j] : null; j++;
      return Object.assign({}, p, { km: l ? l.km : null, min: l ? l.min : null }); });
    const vuelta = fn && t.legs.length ? t.legs[t.legs.length - 1] : null;
    return Object.assign({}, ruta, { paradas, linea: t.linea, km: t.km, min: t.min, real: true, regreso: vuelta });
  }
  // ── v4.17 · S2/S3 estado de la visita: 5 pasos del celular + toques de Mi ruta + estado de la visita ──
  const PASOS = [['PROGRAMADA', '📅', 'Programada'], ['EN_CAMINO', '🚚', 'En camino'], ['EN_SITIO', '📍', 'En sitio'], ['EN_PROCESO', '🔧', 'En proceso'], ['FINALIZADA', '✅', 'Finalizada']];
  const COL_EST = { pend: '#3498DB', aten: '#D4AC0D', fin: '#1E8449', nov: '#C0392B' };
  const TXT_EST = { pend: 'Pendiente', aten: 'En atención', fin: 'Finalizada', nov: 'No realizada / novedad' };
  const EV_PASO = { EN_CAMINO: 'EN_CAMINO', LLEGUE: 'EN_SITIO', TERMINE: 'FINALIZADA' };
  const hhmm = (t) => { if (!t) return ''; const d = new Date(t); return isNaN(d) ? String(t).slice(11, 16) : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  // v4.19: línea de tiempo. Un paso hacia atrás (el celular permite volver a «Programada») o un REINICIO desde el Ruteo
  // borran lo que había después; la etapa actual del seguimiento manda si es lo último que pasó.
  function estado(p) {
    const idx = (k) => PASOS.findIndex((x) => x[0] === k);
    const tl = [];
    ((p.seg && p.seg.etapas) || []).forEach((x) => { if (idx(x.e) >= 0) tl.push({ i: idx(x.e), k: x.e, t: String(x.t || '') }); });
    (p.eventos || []).forEach((x) => { if (x.evento === 'REINICIO') tl.push({ i: 0, k: 'PROGRAMADA', t: String(x.momento || ''), reinicio: true });
      else if (EV_PASO[x.evento]) tl.push({ i: idx(EV_PASO[x.evento]), k: EV_PASO[x.evento], t: String(x.momento || '') }); });
    tl.sort((a, b) => (Date.parse(a.t) || 0) - (Date.parse(b.t) || 0));
    let max = 0, horas = {};
    const ultimo = tl.length ? tl[tl.length - 1].t : '';
    tl.forEach((x) => {
      if (x.reinicio || x.i < max) { Object.keys(horas).forEach((k) => { if (idx(k) > x.i) delete horas[k]; }); max = x.i; if (x.i > 0 || x.k === 'PROGRAMADA') horas[x.k] = horas[x.k] || x.t; return; }
      max = x.i; if (!horas[x.k]) horas[x.k] = x.t;
    });
    if (p.seg && p.seg.etapa && idx(p.seg.etapa) >= 0) {   // la etapa actual del celular, si es lo último
      const ia = idx(p.seg.etapa), ta = String(p.seg.actualizado || '');
      if (!ultimo || !ta || (Date.parse(ta) || 0) >= (Date.parse(ultimo) || 0)) { if (ia < max) Object.keys(horas).forEach((k) => { if (idx(k) > ia) delete horas[k]; }); max = ia; }
    }
    const ev = p.estado_visita || 'PROGRAMADA';
    if (ev === 'EJECUTADA' || ev === 'REALIZADA') { max = 4; horas.FINALIZADA = horas.FINALIZADA || ''; }
    const etapa = PASOS[max][0];
    const nov = ev === 'NO_REALIZADA' || !!p.novedad;
    const clase = nov ? 'nov' : (etapa === 'FINALIZADA' ? 'fin' : (max > 0 ? 'aten' : 'pend'));
    return { etapa, max, horas, clase, color: COL_EST[clase], texto: nov ? (ev === 'NO_REALIZADA' ? 'No realizada' : 'Con novedad') : PASOS[max][2] };
  }
  // fila de los 5 pasos (S2): los alcanzados en color, el actual resaltado, con su hora
  function pasosHtml(p) {
    const e = estado(p);
    return '<span class="ru-pasos">' + PASOS.map(([k, ic, t], i) => {
      const hecho = i <= e.max, act = i === e.max;
      return `<span class="ru-paso${hecho ? ' ok' : ''}${act ? ' act' : ''}" title="${t}" style="${hecho ? 'border-color:' + e.color + ';' : ''}${act ? 'background:' + e.color + ';color:#fff;' : ''}">${ic} ${t}${e.horas[k] ? ' <b>' + hhmm(e.horas[k]) + '</b>' : ''}</span>`;
    }).join('') + (e.clase === 'nov' ? `<span class="ru-paso act" style="background:${COL_EST.nov};color:#fff">⚠ ${e.texto}${p.novedad ? ': ' + String(p.novedad).replace(/[<>&"]/g, '').slice(0, 80) : ''}</span>` : '') + '</span>';
  }
  // ── v4.16 · T2 siguiente por atender y pin (v4.17: color del estado, borde del color del técnico, «aprox.») ──
  const terminada = (p) => { const c = estado(p).clase; return c === 'fin' || c === 'nov'; };
  const siguiente = (paradas) => { const p = paradas.find((x) => estado(x).clase === 'aten') || paradas.find((x) => !terminada(x)); return p ? p.id : null; };   // v4.17: la que se está atendiendo
  function pinHtml(txt, color, p, sigId) {
    const e = estado(p || {}), cls = [terminada(p || {}) ? 'term' : (p && p.id === sigId ? 'sig' : ''), p && p.aprox ? 'aprox' : ''].join(' ').trim();
    return `<span class="${cls}" style="background:${e.color};border-color:${color}" title="${e.texto}${p && p.aprox ? ' · ubicación aproximada' : ''}">${txt}${p && p.aprox ? '<i>≈</i>' : ''}</span>`;
  }
  // ── v4.16 · T4 ruta completa en Google Maps por tramos de 10 paradas ─
  function enlacesRuta(lista, origen, fin) {
    const S = lista.map(gps).filter(Boolean).concat(fin && gps(fin) ? [gps(fin)] : []), f = (g) => g.lat.toFixed(6) + ',' + g.lng.toFixed(6), out = [];
    for (let i = 0; i < S.length; i += 10) {
      const tr = S.slice(i, i + 10), og = i === 0 ? (origen && gps(origen)) : S[i - 1];
      let u = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + f(tr[tr.length - 1]);
      if (og) u += '&origin=' + f(og);
      if (tr.length > 1) u += '&waypoints=' + encodeURIComponent(tr.slice(0, -1).map(f).join('|'));
      out.push({ url: u, desde: i + 1, hasta: i + tr.length });
    }
    return out;
  }
  // ── v4.18 · C3 orden por calles: matriz de tiempos de manejo (OSRM /table), asimétrica ──
  const MZ = {};
  async function matriz(pts) {
    const k = clavePts(pts); if (MZ[k]) return MZ[k];
    if (navigator.onLine === false || pts.length > 90) return null;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = setTimeout(() => ctl && ctl.abort(), 9000);
    try {
      const r = await fetch('https://router.project-osrm.org/table/v1/driving/' + pts.map((p) => (+p.lng).toFixed(6) + ',' + (+p.lat).toFixed(6)).join(';') + '?annotations=duration', ctl ? { signal: ctl.signal } : {});
      const j = await r.json(); if (!j || j.code !== 'Ok') return null;
      return (MZ[k] = j.durations.map((f) => f.map((x) => (x == null ? 1e9 : x))));
    } catch (e) { return null; } finally { clearTimeout(tm); }
  }
  // mejor orden de `nodos` desde `inicio` (y hasta `fin` si se da): exacto hasta 10 (programación dinámica), si no vecino + 2-opt
  function mejorCamino(D, inicio, nodos, fin) {
    const n = nodos.length; if (n <= 1) return nodos.slice();
    const costo = (o) => { let c = 0, a = inicio; o.forEach((b) => { c += D[a][b]; a = b; }); if (fin != null) c += D[a][fin]; return c; };
    if (n <= 10) {
      const N = 1 << n, dp = new Float64Array(N * n).fill(Infinity), pr = new Int8Array(N * n).fill(-1);
      for (let i = 0; i < n; i++) dp[(1 << i) * n + i] = D[inicio][nodos[i]];
      for (let m = 1; m < N; m++) for (let j = 0; j < n; j++) {
        const c = dp[m * n + j]; if (!(m >> j & 1) || c === Infinity) continue;
        for (let k = 0; k < n; k++) { if (m >> k & 1) continue; const nm = m | (1 << k), nc = c + D[nodos[j]][nodos[k]]; if (nc < dp[nm * n + k]) { dp[nm * n + k] = nc; pr[nm * n + k] = j; } }
      }
      const F = N - 1; let last = 0, best = Infinity;
      for (let j = 0; j < n; j++) { const c = dp[F * n + j] + (fin != null ? D[nodos[j]][fin] : 0); if (c < best) { best = c; last = j; } }
      const o = []; let m = F, j = last;
      while (j >= 0) { o.push(nodos[j]); const p = pr[m * n + j]; m ^= 1 << j; j = p; }
      return o.reverse();
    }
    let pend = nodos.slice(), o = [], pos = inicio;
    while (pend.length) { let k = 0; pend.forEach((x, i) => { if (D[pos][x] < D[pos][pend[k]]) k = i; }); pos = pend.splice(k, 1)[0]; o.push(pos); }
    for (let mejoro = true; mejoro;) {
      mejoro = false;
      for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { const nu = o.slice(0, i).concat(o.slice(i, j + 1).reverse(), o.slice(j + 1)); if (costo(nu) + 1e-6 < costo(o)) { o = nu; mejoro = true; } }
    }
    return o;
  }
  // orden por calles de las pendientes (las atendidas y en atención quedan primero); null si no hay servicio de calles
  async function ordenCalles(paradas, origen, fin) {
    const cerr = (p) => ['fin', 'nov', 'aten'].includes(estado(p).clase);
    const fijas = ordenar(paradas.filter(cerr), origen, false).lista;
    const pend = paradas.filter((p) => !cerr(p)), con = pend.filter((p) => gps(p)), sin = pend.filter((p) => !gps(p));
    const desde = (fijas.filter((p) => gps(p)).slice(-1)[0] && gps(fijas.filter((p) => gps(p)).slice(-1)[0])) || (origen && gps(origen)) || null;
    if (con.length < 2) return null;
    const pts = (desde ? [desde] : []).concat(con.map(gps), fin && gps(fin) ? [gps(fin)] : []);
    const D = await matriz(pts); if (!D) return null;
    const off = desde ? 1 : 0, idx = con.map((_, i) => i + off), fi = fin && gps(fin) ? pts.length - 1 : null;
    let orden;
    if (desde) orden = mejorCamino(D, 0, idx, fi);
    else { let best = null, bc = Infinity; idx.forEach((i) => { const o = [i].concat(mejorCamino(D, i, idx.filter((x) => x !== i), fi)); let c = 0; for (let q = 1; q < o.length; q++) c += D[o[q - 1]][o[q]]; if (fi != null) c += D[o[o.length - 1]][fi]; if (c < bc) { bc = c; best = o; } }); orden = best; }
    const kSin = (p) => [p.ciudad || '~', p.zona || '~', p.hora || '99'].join('|');
    return fijas.concat(orden.map((i) => con[i - off]), sin.sort((a, b) => kSin(a).localeCompare(kSin(b))));
  }
  // ── v4.19 · números de la edición: repetidos o faltantes (no se puede confirmar así) ──
  function revisarNumeros(num, total) {
    const cuenta = {}; Object.values(num).forEach((n) => { cuenta[n] = (cuenta[n] || 0) + 1; });
    const rep = Object.keys(cuenta).filter((n) => cuenta[n] > 1).map(Number).sort((a, b) => a - b);
    const falta = []; for (let i = 1; i <= total; i++) if (!cuenta[i]) falta.push(i);
    const fuera = Object.values(num).filter((n) => !(n >= 1 && n <= total) || Math.round(n) !== n);
    const msg = [...rep.map((n) => 'el número ' + n + ' está repetido en ' + cuenta[n] + ' pines'), ...(falta.length ? ['falta el número ' + falta.join(', ')] : []),
      ...(fuera.length ? ['números fuera de 1 a ' + total + ': ' + fuera.join(', ')] : [])];
    return { ok: !msg.length, rep, falta, msg: msg.join(' · ') };
  }
  // ── v4.19 · «🔄 Reiniciar»: ubicaciones marcadas, orden y/o estados de avance de las visitas de una ruta ──
  function dialogoReinicio(titulo, paradas) {
    return new Promise((fin) => {
      const e = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const f = document.createElement('div');
      f.className = 'ru-rein-fondo';
      f.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:10050;display:flex;align-items:center;justify-content:center;padding:10px';
      f.innerHTML = `<div style="background:#fff;border-radius:14px;max-width:460px;width:100%;padding:14px;max-height:90vh;overflow:auto">
        <b style="font-size:16px">🔄 Reiniciar · ${e(titulo)}</b>
        <p style="font-size:13px;color:#566573;margin:6px 0">${paradas.length} visita(s): ${e(paradas.map((p) => p.cliente).join(', '))}</p>
        <label style="display:block;margin:6px 0"><input type="checkbox" id="reUb"> 📍 Ubicaciones marcadas a mano o por dirección (se archivan; se pueden recuperar en 📍 Ubicaciones)</label>
        <label style="display:block;margin:6px 0"><input type="checkbox" id="reOr" checked> 🔢 Orden de la ruta (vuelve al sugerido)</label>
        <label style="display:block;margin:6px 0"><input type="checkbox" id="reEs"> 📅 Estados de avance marcados por error (vuelven a «Programada»; queda el registro)</label>
        <p id="reErr" style="color:#C0392B;font-size:13px;margin:4px 0"></p>
        <div style="display:flex;gap:8px;justify-content:flex-end"><button id="reNo" class="btn-web sec">Cancelar</button><button id="reSi" class="btn-web prim">🔄 Reiniciar</button></div></div>`;
      document.body.appendChild(f);
      const cerrar = (v) => { f.remove(); fin(v); };
      f.querySelector('#reNo').onclick = () => cerrar(null);
      f.querySelector('#reSi').onclick = () => {
        const o = { ubic: f.querySelector('#reUb').checked, orden: f.querySelector('#reOr').checked, estados: f.querySelector('#reEs').checked };
        if (!o.ubic && !o.orden && !o.estados) { f.querySelector('#reErr').textContent = 'Marque qué desea reiniciar.'; return; }
        cerrar(o);
      };
    });
  }
  async function reiniciar(paradas, o, quien, fecha) {
    const ahora = () => new Date().toISOString();
    let n = 0;
    if (o.ubic) {
      const eqs = [...new Set(paradas.map((p) => p.id_equipo).filter(Boolean))], cls = [...new Set(paradas.map((p) => p.id_cliente).filter(Boolean))];
      const ubs = (await API.select('ubicaciones').catch(() => [])).filter((u) => u.estado !== 'ARCHIVADA'
        && ((u.tipo === 'EQUIPO' && eqs.includes(u.ref_id)) || (u.tipo === 'CLIENTE' && cls.includes(u.ref_id) && ['CLIC', 'OSM', 'MANUAL', 'ENLACE'].includes(u.fuente))));
      for (const u of ubs) { await API.update('ubicaciones', u.id, { estado: 'ARCHIVADA', actualizado: ahora() }); n++; }
    }
    for (const p of paradas) {
      if (o.orden) await API.update('visitas_programadas', p.id, { orden_ruta: null, actualizado: ahora() });
      if (o.estados) await API.upsert('ruta_eventos', { id_visita: p.id, fecha_ruta: fecha || null, tecnico: p.tecnico, evento: 'REINICIO', momento: ahora(), por: quien,
        cliente_id: 'RE-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) }, 'cliente_id', true);
    }
    return n;
  }
  // ── v4.16 · T3 GPS real del momento (sin posiciones viejas), con precisión ─
  // si «Mi ruta» ya sigue el GPS en vivo (window._prosolFix, tomado hace ≤ 5 s), esa es la posición real de este momento
  const gpsReal = () => new Promise((ok) => {
    const fx = window._prosolFix; if (fx && Date.now() - fx.t <= 5000) return ok({ lat: fx.lat, lng: fx.lng, acc: fx.acc, hora: new Date().toTimeString().slice(0, 5) });
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: +p.coords.latitude.toFixed(7), lng: +p.coords.longitude.toFixed(7), acc: Math.round(p.coords.accuracy || 0),
      hora: new Date().toTimeString().slice(0, 5) }), () => ok(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
  const textoMiUbic = (g) => '📡 Mi ubicación' + (g && g.acc ? ' ± ' + g.acc + ' m' : '') + (g && g.hora ? ' · ' + g.hora : '');
  // ── v4.16 · un color fijo por técnico, igual en Ruteo, Mi ruta, «Hoy» y el calendario (Luis 29/11 17:22) ──
  const PALETA = ['#E67E22', '#2471A3', '#8E44AD', '#C0392B', '#B7950B', '#34495E', '#EC407A', '#6D4C41', '#0097A7'];
  const nTec = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
  let ROSTER = null;
  function rosterLeer() { if (!ROSTER) { try { ROSTER = JSON.parse(localStorage.getItem('prosol_colores_tec') || '[]'); } catch (e) { ROSTER = []; } } return ROSTER; }
  // nombres = técnicos activos (nube o catálogo del celular); se ordenan para que el color no dependa del día
  function fijarRoster(nombres) {
    const n = [...new Set((nombres || []).map(nTec).filter(Boolean))].sort();
    if (!n.length) return;
    const prev = rosterLeer(); if (JSON.stringify(prev.slice(0, n.length)) === JSON.stringify(n) && prev.length === n.length) return;
    ROSTER = n; try { localStorage.setItem('prosol_colores_tec', JSON.stringify(n)); } catch (e) {}
  }
  function colorDe(nombre) {
    const k = nTec(nombre); if (!k || k === nTec(SIN)) return '#7F8C8D';
    const r = rosterLeer(); let i = r.indexOf(k);
    if (i < 0) { r.push(k); i = r.length - 1; }
    return PALETA[i % PALETA.length];
  }
  const nombreTec = (t) => ((t.nombres || '') + ' ' + (t.apellidos || '')).trim();
  window.PROSOL_RUTA = { revisarNumeros, dialogoReinicio, reiniciar, matriz, mejorCamino, ordenCalles, dirValida, estado, pasosHtml, PASOS, COL_EST, TXT_EST, hhmm, colorDe, fijarRoster, PALETA, trazar, conTraza, siguiente, terminada, pinHtml, enlacesRuta, gpsReal, textoMiUbic, catalogos, km, minutos, gps, ordenar, tramos, enlaceMapa, comoLlegar, waze, mensaje, numWA, base, datosDia, rutas, nombreTec, avance, EVT, SIN, FACTOR_VIA, VEL_KMH };
})();
