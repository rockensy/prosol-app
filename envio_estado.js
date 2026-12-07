/* envio_estado.js · PROSOL Campo · envío de órdenes a OFICINA por la nube (Supabase).
   v3.46: la orden se envía COMPLETA y SOLA (cabecera + actividades + técnico + fotos + firma):
   - al guardarla, al entrar, al volver internet y al regresar a la app; también con «Enviar a oficina ahora».
   - Cada OT queda rastreada (✅ en oficina / ⏳ pendiente / ⚠ error con el motivo), por técnico.
   - Fuente: el historial del técnico (antes solo miraba las órdenes sin empaquetar: al crear el ZIP
     la lista quedaba vacía y la OT ya no se podía subir).
   - No duplica: si la OT ya está en la nube (por su id, o N° + serie + fecha con cualquier origen), solo completa lo que le falte.
   - Sin internet no se pierde nada: queda pendiente y se reintenta sola.
   Va FUERA del IIFE de app.js: usa window._prosolEstado y API (lib/api.js). */
(() => {
  'use strict';
  const KEY = (t) => 'prosol_subidas::' + t;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const est = () => window._prosolEstado;
  const idOT = (o) => o.COD_TEMP || ((o.NUMERO_OT || '') + '|' + (o.SERIE || ''));
  const cargar = (t) => { try { return JSON.parse(localStorage.getItem(KEY(t)) || 'null') || { ordenes: {}, ultimo: null }; } catch (e) { return { ordenes: {}, ultimo: null }; } };
  const guardar = (t, d) => { try { localStorage.setItem(KEY(t), JSON.stringify(d)); } catch (e) { /* sin almacenamiento */ } };
  const ahora = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  const toast = (m, t) => { if (typeof toastG === 'function') toastG(m, t); };
  const hayNube = () => typeof API !== 'undefined' && API.hayNube();
  let subiendo = null, ultimoId = null;

  // Todas las órdenes del técnico (historial + las aún no empaquetadas), sin repetir
  function fuente() {
    const e = est(); if (!e || !e.tecnico) return [];
    const vistos = new Set(), out = [];
    (e.historial || []).concat(e.ordenes || []).forEach((o) => { const k = idOT(o); if (!vistos.has(k)) { vistos.add(k); out.push(o); } });
    return out;
  }
  function estadoDe(o) {
    const e = est(); if (!e || !e.tecnico || !o) return { cod: 'pend', txt: '⏳ por enviar a oficina' };
    const r = cargar(e.tecnico).ordenes[idOT(o)];
    if (r && r.ok) return { cod: 'ok', txt: '☁ en oficina', ts: r.ts, nota: r.nota || '' };
    if (r && r.err) return { cod: 'err', txt: '⚠ no se envió', err: r.err, ts: r.ts };
    return { cod: 'pend', txt: '⏳ por enviar a oficina' };
  }
  function pendientes() { return fuente().filter((o) => estadoDe(o).cod !== 'ok'); }

  const cuerpo = (o, tecnico) => ({
    numero_ot: o.NUMERO_OT || '', fecha: o.FECHA || null, serie: o.SERIE || '',
    cliente_nombre: o.RAZON_SOCIAL || '', tipo_ot: o.TIPO_OT || 'PREVENTIVO', estado: o.ESTADO || 'REALIZADO',
    trabajo_realizado: o.TRABAJO_REALIZADO || '',
    observaciones: o.CLASE_VISITA === 'URGENTE' ? '[URGENTE]' : o.CLASE_VISITA === 'NO_PROGRAMADA' ? '[NO PROGRAMADA]' : '',
    clase_visita: o.CLASE_VISITA || null, horas_maquina: o.HORAS_MAQUINA || null,
    gps_lat: o.GPS_LAT || null, gps_lng: o.GPS_LON || null,
    gps_link: (o.GPS_LAT && o.GPS_LON) ? 'https://maps.google.com/?q=' + o.GPS_LAT + ',' + o.GPS_LON : null,
    firma_realiza: tecnico || '', firma_recibe: o.FIRMA_RECIBE || '', origen: 'CAMPO'   // v4.22 · quién recibe
  });

  // v4.36 · C1: código provisional de la terminal de campo (OT-<n>-<SUFIJO>, sufijo = 3 letras del técnico, lo da la nube);
  // la nube lo cambia por el definitivo OT-#### al llegar. Solo cuando la nube lo tiene activo (ot_codigo_activo).
  async function codigoProvisional(tecnico) {
    try {
      if (!(await API.rpc('ot_codigo_activo', {}))) return null;
      let term = localStorage.getItem('prosol_ot_terminal');
      if (!term) {
        const u = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : (Date.now() + '' + Math.random());
        term = 'CAMPO-' + u.replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toUpperCase();
        localStorage.setItem('prosol_ot_terminal', term);
      }
      let suf = localStorage.getItem('prosol_ot_sufijo');
      if (!suf) {
        suf = await API.rpc('ot_sufijo_terminal', { p_terminal: term, p_usuario: tecnico || term, p_tipo: 'CAMPO' });
        if (!/^[A-Z0-9]{2,8}$/.test(suf || '')) return null;
        localStorage.setItem('prosol_ot_sufijo', suf);
      }
      const n = (parseInt(localStorage.getItem('prosol_ot_prov_n') || '0', 10) || 0) + 1;
      localStorage.setItem('prosol_ot_prov_n', String(n));
      return 'OT-' + String(n).padStart(4, '0') + '-' + suf;
    } catch (e) { return null; }
  }

  // Sube una OT completa; si ya existe en la nube solo agrega lo que falte (reintento seguro)
  async function subirUna(o, tecnico, idPrevio) {
    // v4.35: la OT se busca por su id de la nube (si ya se subió antes) o por N° + serie + fecha con CUALQUIER origen:
    // si la oficina ya la unió (RECONCILIADO / ESCRITORIO) no se vuelve a crear (antes solo miraba origen CAMPO → duplicaba).
    let id = null;
    if (idPrevio) { const r0 = await API.select('ordenes', { id: idPrevio }); id = r0 && r0.length ? r0[0].id : null; }
    if (!id) {
      const f = { numero_ot: o.NUMERO_OT || '', serie: o.SERIE || '' };
      if (o.FECHA) f.fecha = String(o.FECHA).slice(0, 10);
      const ya = await API.select('ordenes', f);
      id = ya && ya.length ? ya[0].id : null;
    }
    let nota = id ? 'ya estaba en la nube; se completó' : '';
    if (!id) {
      const fila = cuerpo(o, tecnico);
      const prov = await codigoProvisional(tecnico);
      if (prov) fila.id_escritorio = prov;
      const r = await API.insert('ordenes', fila); id = r && r.id;
    }
    ultimoId = id;
    if (!id) throw new Error('La nube no devolvió el id de la orden');
    const acts = (o.ACTIVIDADES || []).filter((a) => a && a.DESCRIPCION);
    if (acts.length) {
      const hay = await API.select('ot_actividades', { id_orden: id });
      if (!(hay && hay.length)) {
        for (const a of acts) {
          await API.insert('ot_actividades', { id_orden: id, descripcion: a.DESCRIPCION, cantidad: a.CANTIDAD || 1, valor: a.VALOR || 0, nivel: a.NIVEL || 'rubro' });
        }
      }
    }
    const tec = await API.select('ot_tecnicos', { id_orden: id });
    if (!(tec && tec.length) && tecnico) await API.insert('ot_tecnicos', { id_orden: id, nombre_tecnico: tecnico });
    const fotos = o._fotos || [];
    let nFotos = 0;
    if (fotos.length) {
      const subidas = new Set(((await API.select('ot_fotos', { id_orden: id })) || []).map((f) => f.nombre_archivo));
      for (const f of fotos) {
        if (!f || !f.dataUrl || subidas.has(f.nombre)) continue;
        // v3.51: la foto va al almacenamiento y en la base queda solo el enlace.
        // Si el almacenamiento no responde, se guarda como antes (dentro de la base) para no perder la foto.
        let enlace = f.dataUrl;
        try { enlace = await API.subirFoto('ot/' + id + '/' + (f.nombre || ('foto_' + nFotos + '.jpg')), f.dataUrl); }
        catch (e) { nota = (nota ? nota + '; ' : '') + 'foto ' + (f.nombre || '') + ' guardada sin almacenamiento (' + e.message + ')'; }
        await API.insert('ot_fotos', { id_orden: id, tipo: /_firma\./i.test(f.nombre || '') ? 'FIRMA' : 'EVIDENCIA',
          nombre_archivo: f.nombre, data_url: enlace, descripcion: 'OT ' + (o.NUMERO_OT || '') });
        nFotos++;
      }
    } else if (o._fotosLiberadas) nota = (nota ? nota + '; ' : '') + 'fotos ya liberadas en el celular (más de 15 días)';
    return { id, nota, nFotos };
  }

  // opts.silencioso: sin avisos salvo que algo se haya enviado o fallado
  function subir(opts) {
    if (subiendo) return subiendo;
    subiendo = _subir(opts || {}).finally(() => { subiendo = null; });
    return subiendo;
  }
  async function _subir(opts) {
    const sil = !!opts.silencioso;
    const e = est();
    if (!e || !e.tecnico) { if (!sil) toast('Entra con tu nombre primero.', 'err'); return { ok: 0, fail: 0 }; }
    if (!hayNube()) { if (!sil) toast('Configura Supabase primero', 'err'); return { ok: 0, fail: 0, sinNube: true }; }
    const pend = pendientes();
    if (!pend.length) { if (!sil) toast('Todas tus órdenes ya están en oficina ✅', 'ok'); render(); return { ok: 0, fail: 0 }; }
    const d = cargar(e.tecnico);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!sil) toast('📴 Sin internet: se enviarán solas cuando haya señal', 'err');
      render(); return { ok: 0, fail: pend.length, sinRed: true };
    }
    const btn = $('btn-reintentar-ot'); if (btn) btn.disabled = true;
    if (!sil) toast('☁ Enviando ' + pend.length + ' orden(es) a oficina…', 'ok');
    let ok = 0, fail = 0;
    for (const o of pend) {
      const k = idOT(o);
      try {
        ultimoId = null;
        const r = await subirUna(o, e.tecnico, (d.ordenes[k] || {}).id_sb);
        d.ordenes[k] = { ok: true, ts: ahora(), id_sb: r.id, nota: r.nota };
        ok++;
      } catch (err) {
        d.ordenes[k] = { ok: false, ts: ahora(), id_sb: ultimoId || (d.ordenes[k] || {}).id_sb || null, err: String((err && err.message) || err).slice(0, 300) };
        fail++;
      }
      guardar(e.tecnico, d);
    }
    d.ultimo = { ts: ahora(), ok, fail };
    guardar(e.tecnico, d); if (btn) btn.disabled = false;
    if (ok && window._prosolTrasSubir) { try { await window._prosolTrasSubir(); } catch (x) { /* nada */ } }
    render();
    if (!sil || ok || fail) toast(fail ? '⚠ En oficina: ' + ok + ' · sin enviar: ' + fail + ' (se reintenta sola)' : '✅ ' + ok + ' orden(es) enviada(s) a oficina', fail ? 'err' : 'ok');
    return { ok, fail };
  }

  function render() {
    const e = est(); const card = $('envio-estado');
    if (card) {
      if (!e || !e.tecnico) card.hidden = true;
      else {
        card.hidden = false;
        const d = cargar(e.tecnico), pend = pendientes(), todas = fuente();
        let h = '<b>' + pend.length + '</b> pendiente(s) de enviar a oficina · <b>' + (todas.length - pend.length) + '</b> ya en oficina';
        if (d.ultimo) h += '<br>Último envío: ' + esc(d.ultimo.ts) + ' — ' + d.ultimo.ok + ' correcta(s)' + (d.ultimo.fail ? ', <b style="color:#C0392B">' + d.ultimo.fail + ' con error</b>' : '');
        else h += '<br>Las órdenes se envían solas al guardarlas (con internet).';
        $('envio-resumen').innerHTML = h;
        $('envio-errores').innerHTML = pend.filter((o) => estadoDe(o).err)
          .map((o) => '<li>OT ' + esc(o.NUMERO_OT) + ' (' + esc(o.SERIE) + '): ' + esc(estadoDe(o).err) + '</li>').join('');
        $('btn-reintentar-ot').hidden = pend.length === 0;
      }
    }
    // Pantalla «Enviar a oficina»: lista rastreada de órdenes
    const ul = $('nube-lista');
    if (ul && e && e.tecnico) {
      const todas = fuente().slice(0, 40), pend = pendientes();
      $('nube-resumen').innerHTML = !hayNube() ? 'Sin conexión a la nube configurada: usa el respaldo en archivo de abajo.'
        : (pend.length ? '<b>' + pend.length + '</b> orden(es) por enviar. Se envían solas con internet; o tócalo ahora.' : 'Todas tus órdenes están en oficina ✅');
      const b = $('btn-enviar-oficina'); if (b) { b.hidden = !hayNube() || !pend.length; b.textContent = '☁ Enviar a oficina ahora (' + pend.length + ')'; }
      ul.innerHTML = todas.length ? todas.map((o) => {
        const s = estadoDe(o);
        return '<li class="row"><div class="row-main"><div class="row-title">OT ' + esc(o.NUMERO_OT || '—') + ' · ' + esc(o.RAZON_SOCIAL || '') + '</div>' +
          '<div class="row-sub">' + esc(o.FECHA || '') + ' · Serie ' + esc(o.SERIE || '') + (s.err ? ' · ' + esc(s.err) : (s.nota ? ' · ' + esc(s.nota) : '')) + '</div></div>' +
          '<span class="nube-chip nube-' + s.cod + '">' + esc(s.txt) + '</span></li>';
      }).join('') : '<li class="hint">Todavía no has guardado órdenes.</li>';
    }
  }

  window._prosolSubirPendientes = subir;
  window._prosolRenderEnvio = render;
  window._prosolEstadoNube = estadoDe;
  window._prosolPendientesNube = () => pendientes().length;
  const auto = () => { if (est() && est().tecnico && hayNube() && navigator.onLine !== false && pendientes().length) subir({ silencioso: true }); };
  document.addEventListener('DOMContentLoaded', () => {
    const b = $('btn-reintentar-ot'); if (b) b.addEventListener('click', () => subir());
    const b2 = $('btn-enviar-oficina'); if (b2) b2.addEventListener('click', () => subir());
    const hp = $('hero-pend'); if (hp && window.MutationObserver) new MutationObserver(render).observe(hp, { childList: true, characterData: true, subtree: true });
    window.addEventListener('online', () => { render(); auto(); });
    document.addEventListener('visibilitychange', () => { render(); if (document.visibilityState === 'visible') auto(); });
    render(); setTimeout(() => { render(); auto(); }, 1500);
  });
})();
