/* PROSOL Campo · lib/movil_ruta.js (v4.15) — «🧭 Mi ruta de hoy» en el celular del técnico.
   v4.14 R4: visitas de hoy en orden, «Cómo llegar» y ruta completa.
   v4.15 (U1–U6, aprobado 29/11): · U1a punto de partida elegible (puntos guardados, mi ubicación) · U1c el técnico arma y
   reordena su rutero (▲▼ o tocar los pines del mapa en orden) y lo publica · U1d seguimiento por parada: 🚗 En camino /
   📍 Llegué / ✅ Terminé con hora y GPS de ese momento · U5 «📍 Guardar ubicación aquí» (cliente o equipo) · U6b selector
   de navegación (Google Maps, Waze, Organic Maps o elegir app), recordado · U6c sin conexión: el rutero del día queda en el
   celular y los toques y ubicaciones se envían solos al volver la señal. Módulo fuera del IIFE base. */
(() => {
  const E = () => window._prosolEstado;
  const R = () => window.PROSOL_RUTA;
  const UB = () => window.PROSOL_UBIC;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (x) => String(x).padStart(2, '0');
  const HOY = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
  const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  const enLinea = () => typeof API !== 'undefined' && API.hayNube() && navigator.onLine !== false && API.sesionNube && API.sesionNube();
  const toast = (m) => { try { const t = document.createElement('div'); t.textContent = m; t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1C2733;color:#fff;padding:10px 14px;border-radius:10px;z-index:10100;font-size:14px;max-width:90%'; document.body.appendChild(t); setTimeout(() => t.remove(), 3000); window._mrUltimoAviso = m; } catch (e) {} };
  let st = null;

  // ── cola sin señal: toques de seguimiento y ubicaciones ──────────
  const COLA = 'prosol_ruta_cola';
  function encolar(x) { const c = LS(COLA) || []; c.push(x); LS(COLA, c); }
  async function vaciarCola() {
    if (!enLinea()) return 0;
    const c = LS(COLA) || []; if (!c.length) return 0;
    const quedan = []; let n = 0;
    for (const x of c) {
      try {
        if (x.k === 'EV') await API.upsert('ruta_eventos', x.row, 'cliente_id', true);
        else if (x.k === 'UB') await UB().guardar(x.tipo, x.ref, x.d);
        n++;
      } catch (e) { quedan.push(x); }
    }
    LS(COLA, quedan); return n;
  }
  window.addEventListener('online', () => { vaciarCola().catch(() => {}); });
  setInterval(() => { vaciarCola().catch(() => {}); }, 60000);
  const gpsAhora = () => new Promise((ok) => {
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: +p.coords.latitude.toFixed(7), lng: +p.coords.longitude.toFixed(7) }), () => ok(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });

  function delCatalogo(fecha, tec) {
    const c = (E() && E().catalogo) || {};
    const EQ = {}, CL = {};
    (c.equipos || []).forEach((e) => { EQ[e.SERIE] = e; });
    (c.clientes || []).forEach((x) => { CL[x.ID_SB] = x; CL[x.ID_CLIENTE] = x; });
    return (c.programaciones || []).filter((p) => p.FECHA_PROGRAMADA === fecha && String(p.ESTADO || 'PROGRAMADA').toUpperCase() === 'PROGRAMADA'
        && norm(p.TECNICO_ASIGNADO) === norm(tec)).map((p) => {
      const e = EQ[p.SERIE] || {}, cl = CL[p.ID_CLIENTE] || {};
      return { id: p.ID_SB, hora: p.HORA || '', orden_ruta: null, tecnico: tec, cliente: cl.RAZON_SOCIAL || '', serie: p.SERIE || '',
        tipo: p.TIPO_MANTENIMIENTO || '', ciudad: cl.CIUDAD || '', zona: cl.ZONA || '', ciudadela: '', direccion: e.UBICACION || cl.DIRECCION || '',
        contacto: p.CONTACTO_CITA || e.CONTACTO || cl.CONTACTO || '', telefono: p.TELEFONO_CITA || e.CONTACTO_TEL || cl.TELEFONO || '',
        id_cliente: cl.ID_SB || null, id_equipo: e.ID_SB || null, lat: e.GPS_LAT, lng: e.GPS_LNG, eventos: [] };
    });
  }
  async function datos(fecha, tec) {
    const clave = 'prosol_mi_ruta_' + fecha + '_' + norm(tec);
    let x = { ps: delCatalogo(fecha, tec), partida: null, partidas: [], rutero: null, fuente: 'catálogo del celular' };
    const guardado = LS(clave);
    if (guardado && guardado.ps && guardado.ps.length) x = Object.assign(x, guardado, { fuente: 'guardado en el celular' });
    if (!x.partida) { const b = LS('prosol_ruta_base'); if (b) x.partida = b; }
    if (enLinea()) {
      try {
        await vaciarCola();
        const [d, b] = await Promise.all([R().datosDia(fecha), R().base()]);
        const GC = {}; (((E() && E().catalogo) || {}).equipos || []).forEach((e) => { const g = R().gps({ lat: e.GPS_LAT, lng: e.GPS_LNG }); if (g && e.SERIE) GC[e.SERIE] = g; });
        const ps = d.paradas.filter((p) => norm(p.tecnico) === norm(tec)).map((p) => (R().gps(p) || !GC[p.serie]) ? p : Object.assign(p, { lat: GC[p.serie].lat, lng: GC[p.serie].lng, origen_gps: 'GPS del catálogo' }));
        const rut = (d.ruteros || []).find((r) => norm(r.tecnico) === norm(tec)) || null;
        if (b) LS('prosol_ruta_base', b);
        x = { ps, partida: (rut && rut.partida && R().gps(rut.partida)) ? rut.partida : b, partidas: d.partidas || [], rutero: rut, fuente: 'nube' };
        LS(clave, x);
      } catch (e) { /* queda lo guardado */ }
    }
    return x;
  }

  async function abrir() {
    const tec = (E() && E().tecnico) || '';
    const fecha = HOY();
    const fondo = document.createElement('div');
    fondo.id = 'mrFondo';
    fondo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:flex-end;justify-content:center';
    fondo.innerHTML = `<div style="background:#fff;width:100%;max-width:640px;max-height:94vh;overflow:auto;border-radius:16px 16px 0 0;padding:12px">
      <div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px">🧭 Mi ruta de hoy</b><span style="font-size:12px;color:#566573">${esc(tec)} · ${esc(fecha)}</span>
      <button id="mrX" style="margin-left:auto;border:0;background:#eee;border-radius:8px;padding:6px 10px">✕</button></div><div id="mrC" style="margin-top:8px">Cargando…</div></div>`;
    document.body.appendChild(fondo);
    const cerrar = () => fondo.remove();
    fondo.querySelector('#mrX').onclick = cerrar;
    fondo.onclick = (e) => { if (e.target === fondo) cerrar(); };
    if (!tec) { fondo.querySelector('#mrC').textContent = 'Ingrese con su usuario de técnico.'; return; }
    const d = await datos(fecha, tec);
    st = Object.assign(d, { tec, fecha, orden: null, marcar: null, sucio: false });
    pintar();
  }

  function lista() {
    const o = R().gps(st.partida || {}) ? { lat: +st.partida.lat, lng: +st.partida.lng, nombre: st.partida.nombre } : null;
    let ps = st.ps.slice();
    if (st.orden) ps = st.orden.map((id) => ps.find((p) => p.id === id)).filter(Boolean).concat(ps.filter((p) => !st.orden.includes(p.id)));
    const ord = st.orden ? { lista: ps, sugerido: false } : R().ordenar(ps, o);
    return Object.assign(R().tramos(ord.lista, o), { sugerido: ord.sugerido, origen: o });
  }

  function pintar() {
    const C = document.querySelector('#mrC'); if (!C) return;
    if (!st.ps.length) { C.innerHTML = '<p>No tiene visitas asignadas para hoy.</p>'; return; }
    const r = lista(), nav = UB().navActual(), todo = R().enlaceMapa(r.paradas, r.origen), cola = (LS(COLA) || []).length;
    const pub = st.rutero && st.rutero.estado === 'PUBLICADA';
    C.innerHTML = `<p style="font-size:13px;color:#566573;margin:0 0 6px">${r.paradas.length} visita(s) · ≈ ${r.km} km · ≈ ${r.min} min · ${r.sugerido ? 'orden sugerido' : (st.sucio ? 'orden cambiado (sin guardar)' : 'orden de la ruta')}
        · ${pub ? '📤 publicado' + (st.rutero.por ? ' por ' + esc(st.rutero.por) : '') : '📝 borrador'} · datos: ${esc(st.fuente)}${cola ? ' · <b style="color:#B9770E">' + cola + ' por enviar</b>' : ''}</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
        <select id="mrPart" style="flex:1;min-width:160px;padding:8px;border-radius:8px">
          <option value="">${r.origen ? '📍 ' + esc(r.origen.nombre || 'Partida') : '— desde la 1.ª visita —'}</option>${(st.partidas || []).map((p) => `<option value="P:${p.id}">${esc(p.nombre)}</option>`).join('')}<option value="YO">📡 Mi ubicación actual</option></select>
        <select id="mrNav" style="flex:1;min-width:160px;padding:8px;border-radius:8px">${Object.entries(UB().NAVS).map(([k, t]) => `<option value="${k}" ${k === nav ? 'selected' : ''}>🧭 ${esc(t)}</option>`).join('')}</select></div>
      <div id="mrMapa" style="height:220px;border:1px solid #ddd;border-radius:12px;margin-bottom:6px"></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
        <button id="mrMar" style="flex:1;padding:9px;border-radius:8px;border:1px solid #ccc;background:${st.marcar ? '#F5A623' : '#fff'};font-weight:700">${st.marcar ? '✔ Listo (' + st.marcar.length + ')' : '🖱 Tocar pines en orden'}</button>
        <button id="mrSug" style="flex:1;padding:9px;border-radius:8px;border:1px solid #ccc;background:#fff">⚡ Orden sugerido</button>
        <button id="mrGuar" style="flex:1;padding:9px;border-radius:8px;border:0;background:#1C2733;color:#fff;font-weight:700" ${enLinea() ? '' : 'disabled title="Sin señal"'}>📤 Guardar y publicar</button></div>
      ${todo ? `<a href="${todo}" target="_blank" rel="noopener" id="mrTodo" style="display:block;text-align:center;background:#F5A623;color:#1C2733;font-weight:700;padding:11px;border-radius:10px;text-decoration:none;margin-bottom:10px">🗺 Abrir ruta completa en Google Maps</a>` : ''}
      ${r.paradas.map((p, i) => { const g = R().gps(p), a = R().avance(p, true); return `<div class="mr-p" style="border:1px solid #E5E8EB;border-radius:12px;padding:10px;margin-bottom:8px">
        <div style="display:flex;gap:8px;align-items:flex-start"><span style="background:#F5A623;color:#1C2733;font-weight:700;border-radius:50%;min-width:26px;height:26px;display:flex;align-items:center;justify-content:center">${p.n}</span>
        <div style="flex:1"><b>${esc(p.hora ? p.hora + ' · ' : '')}${esc(p.cliente)}</b> <span style="background:${a.color};color:#fff;border-radius:8px;padding:1px 6px;font-size:11px">${esc(a.texto)}</span>
        <br><span style="font-size:13px;color:#566573">${esc(p.serie)} · ${esc(p.tipo)}</span>
        ${[p.direccion, p.ciudadela, p.ciudad].filter(Boolean).length ? `<br><span style="font-size:13px">📍 ${esc([p.direccion, p.ciudadela, p.ciudad].filter(Boolean).join(', '))}</span>` : ''}
        ${p.contacto || p.telefono ? `<br><span style="font-size:13px">👤 ${esc(p.contacto)} ${p.telefono ? `<a href="tel:${esc(p.telefono)}">${esc(p.telefono)}</a>` : ''}</span>` : ''}
        ${p.km != null ? `<br><span style="font-size:12px;color:#566573">≈ ${p.km} km · ≈ ${p.min} min desde la anterior</span>` : ''}</div>
        <div style="display:flex;flex-direction:column;gap:2px"><button data-up="${i}" ${i ? '' : 'disabled'} style="border:1px solid #ccc;background:#fff;border-radius:6px">▲</button><button data-dn="${i}" ${i < r.paradas.length - 1 ? '' : 'disabled'} style="border:1px solid #ccc;background:#fff;border-radius:6px">▼</button></div></div>
        <div style="display:flex;gap:6px;margin-top:8px">${g ? `<a href="${UB().navUrl(g, p.cliente)}" target="_blank" rel="noopener" style="flex:1;text-align:center;background:#1C2733;color:#fff;padding:9px;border-radius:8px;text-decoration:none;font-weight:700">🧭 Cómo llegar</a>`
          : '<span style="flex:1;font-size:12px;color:#B9770E">Sin ubicación: guárdela al llegar.</span>'}
          <button data-ub="${p.id}" style="flex:1;padding:9px;border-radius:8px;border:1px solid #ccc;background:#fff">📍 Guardar ubicación aquí</button></div>
        <div style="display:flex;gap:6px;margin-top:6px">${[['EN_CAMINO', '🚗 En camino'], ['LLEGUE', '📍 Llegué'], ['TERMINE', '✅ Terminé']].map(([k, t]) =>
          `<button data-ev="${k}|${p.id}" style="flex:1;padding:8px 4px;border-radius:8px;border:1px solid #ccc;background:${a.ultimo === k ? '#E9F7EF' : '#fff'};font-size:13px">${t}</button>`).join('')}</div></div>`; }).join('')}`;
    C.querySelector('#mrNav').onchange = (e) => { UB().navFijar(e.target.value); pintar(); };
    C.querySelector('#mrPart').onchange = (e) => partida(e.target.value);
    C.querySelector('#mrSug').onclick = () => { const o = lista().origen; st.orden = R().ordenar(st.ps, o, false).lista.map((p) => p.id); st.sucio = true; pintar(); };
    C.querySelector('#mrMar').onclick = () => {
      if (st.marcar) { const l = lista().paradas.map((p) => p.id); if (st.marcar.length) { st.orden = st.marcar.concat(l.filter((id) => !st.marcar.includes(id))); st.sucio = true; } st.marcar = null; }
      else st.marcar = [];
      pintar();
    };
    C.querySelector('#mrGuar').onclick = guardar;
    C.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => mover(+b.dataset.up, -1));
    C.querySelectorAll('[data-dn]').forEach((b) => b.onclick = () => mover(+b.dataset.dn, 1));
    C.querySelectorAll('[data-ev]').forEach((b) => b.onclick = () => { const [k, id] = b.dataset.ev.split('|'); evento(k, id); });
    C.querySelectorAll('[data-ub]').forEach((b) => b.onclick = () => ubicacionAqui(b.dataset.ub));
    mapa(r);
  }
  function mover(i, d) { const l = lista().paradas.map((p) => p.id), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; st.orden = l; st.sucio = true; pintar(); }
  async function partida(v) {
    if (!v) return;
    if (v === 'YO') { const g = await gpsAhora(); if (!g) { toast('No se pudo obtener su ubicación'); return; } st.partida = Object.assign(g, { nombre: 'Mi ubicación' }); }
    else { const p = (st.partidas || []).find((x) => 'P:' + x.id === v); if (p) st.partida = { nombre: p.nombre, lat: p.lat, lng: p.lng }; }
    st.sucio = true; pintar();
  }
  async function guardar() {
    if (!enLinea()) { toast('Sin señal: guarde la ruta cuando vuelva la conexión.'); return; }
    const r = lista();
    try {
      for (const [i, p] of r.paradas.entries()) if (+p.orden_ruta !== i + 1) await API.update('visitas_programadas', p.id, { orden_ruta: i + 1, actualizado: new Date().toISOString() });
      const o = r.origen;
      st.rutero = await API.upsert('ruteros', { fecha: st.fecha, tecnico: st.tec, partida: o ? { nombre: o.nombre, lat: o.lat, lng: o.lng } : null, estado: 'PUBLICADA',
        por: st.tec, publicado_en: new Date().toISOString(), actualizado: new Date().toISOString() }, 'fecha,tecnico');
      r.paradas.forEach((p, i) => { const q = st.ps.find((x) => x.id === p.id); if (q) q.orden_ruta = i + 1; });
      st.orden = null; st.sucio = false;
      LS('prosol_mi_ruta_' + st.fecha + '_' + norm(st.tec), { ps: st.ps, partida: st.partida, partidas: st.partidas, rutero: st.rutero });
      toast('📤 Ruta guardada y publicada'); pintar();
    } catch (e) { toast('❌ ' + e.message); }
  }
  async function evento(k, id) {
    const g = await gpsAhora();
    const row = { id_visita: id, fecha_ruta: st.fecha, tecnico: st.tec, evento: k, lat: g ? g.lat : null, lng: g ? g.lng : null,
      momento: new Date().toISOString(), por: st.tec, cliente_id: 'EV-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) };
    const p = st.ps.find((x) => x.id === id); if (p) (p.eventos = p.eventos || []).push({ evento: k, momento: row.momento });
    encolar({ k: 'EV', row });
    const n = await vaciarCola().catch(() => 0);
    LS('prosol_mi_ruta_' + st.fecha + '_' + norm(st.tec), { ps: st.ps, partida: st.partida, partidas: st.partidas, rutero: st.rutero });
    toast(n ? '✔ ' + R().EVT[k] + ' enviado' : '✔ ' + R().EVT[k] + ' guardado: se envía al volver la señal'); pintar();
  }
  async function ubicacionAqui(id) {
    const p = st.ps.find((x) => x.id === id); if (!p) return;
    const tipos = [...(p.id_equipo ? [{ k: 'EQUIPO', t: 'Equipo ' + p.serie }] : []), ...(p.id_cliente ? [{ k: 'CLIENTE', t: 'Cliente ' + p.cliente }] : [])];
    if (!tipos.length) { toast('Esta visita no tiene cliente ni equipo vinculados'); return; }
    const d = await UB().dialogo({ titulo: 'Ubicación de ' + p.cliente, tipos, conMapa: navigator.onLine !== false, actual: R().gps(p) ? { lat: +p.lat, lng: +p.lng, origen: p.origen_gps || '' } : null });
    if (!d) return;
    const ref = d.tipo === 'EQUIPO' ? p.id_equipo : p.id_cliente;
    encolar({ k: 'UB', tipo: d.tipo, ref, d: { lat: d.lat, lng: d.lng, fuente: d.fuente === 'CLIC' ? 'CLIC' : 'CELULAR' } });
    p.lat = d.lat; p.lng = d.lng; p.origen_gps = 'Guardada en el celular';
    const n = await vaciarCola().catch(() => 0);
    toast(n ? '📍 Ubicación guardada' : '📍 Ubicación guardada en el celular: se envía al volver la señal'); pintar();
  }
  async function mapa(r) {
    const div = document.querySelector('#mrMapa'); if (!div) return;
    if (navigator.onLine === false && !window.L) { div.innerHTML = '<p style="padding:8px;font-size:13px;color:#566573">Sin señal: el mapa se muestra con conexión. La lista y «Cómo llegar» funcionan sin internet.</p>'; return; }
    const ok = await PROSOL_MAPA.cargar(); if (!ok || !document.body.contains(div)) { div.innerHTML = '<p style="padding:8px">Mapa no disponible.</p>'; return; }
    const m = L.map(div, { zoomControl: false }); PROSOL_MAPA.capa(m);
    const pts = [];
    if (r.origen) { L.marker([r.origen.lat, r.origen.lng]).addTo(m); pts.push([r.origen.lat, r.origen.lng]); }
    const lin = r.origen ? [[r.origen.lat, r.origen.lng]] : [];
    r.paradas.forEach((p) => {
      const g = R().gps(p); if (!g) return;
      lin.push([g.lat, g.lng]); pts.push([g.lat, g.lng]);
      const k = st.marcar ? st.marcar.indexOf(p.id) : -1;
      const mk = L.marker([g.lat, g.lng], { icon: L.divIcon({ className: 'ru-pin', html: `<span style="background:#E67E22">${st.marcar ? (k >= 0 ? k + 1 : '·') : p.n}</span>`, iconSize: [26, 26] }) }).addTo(m);
      if (st.marcar) mk.on('click', () => { const s = st.marcar, j = s.indexOf(p.id); if (j >= 0) s.splice(j, 1); else s.push(p.id); pintar(); });
    });
    if (lin.length > 1) L.polyline(lin, { color: '#E67E22', weight: 3, opacity: st.marcar ? .35 : .8 }).addTo(m);
    if (pts.length > 1) m.fitBounds(pts, { padding: [20, 20] }); else if (pts.length) m.setView(pts[0], 14); else m.setView([-2.17, -79.92], 11);
    setTimeout(() => m.invalidateSize(), 100);
  }
  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#btn-mi-ruta')) abrir(); });
  window.PROSOL_MI_RUTA = { abrir, datos, vaciarCola, estado: () => st };
})();
