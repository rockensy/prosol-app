/* PROSOL Campo · lib/movil_ruta.js (v4.16) — «🧭 Mi ruta» en el celular del técnico.
   v4.14 R4: visitas de hoy en orden, «Cómo llegar» y ruta completa.
   v4.15 (U1–U6): partida elegible · el técnico arma, reordena y publica su rutero · 🚗 En camino / 📍 Llegué / ✅ Terminé
   con hora y GPS · «📍 Guardar ubicación aquí» · selector de navegación · sin conexión: cola de envíos.
   v4.16 (T1–T4, M1–M3, aprobado 29/11 17:19 y 17:22):
   · M1 mapa grande con mi ubicación real en vivo (punto azul, precisión y «◎» para centrar), aunque no haya visitas.
   · M2 cualquier fecha (◀ ▶ y calendario): el rutero de ese día o, si no hay, las visitas asignadas numeradas en el orden
     guardado o sugerido. Con señal se guardan los próximos 7 días para verlos sin internet.
   · M3 se ven las rutas de todos los técnicos, cada una con su color fijo; solo se edita la propia.
   · T1 trayectoria por calles desde la partida · T2 pines numerados, siguiente resaltada, terminadas en verde
   · T3 partida «📡 Mi ubicación» con el GPS real del momento y su precisión · T4 «🧭 Navegar ruta completa» en Google Maps
     (tramos de 10) y «➡ Siguiente» en la app elegida (Waze y Organic Maps van de una parada a la vez).
   v4.17 (S2–S4, S7, D3): en cada visita sus 5 pasos (📅 🚚 📍 🔧 ✅) con hora, número y pin con el color del estado
   (azul pendiente, amarillo en atención, verde finalizada, rojo no realizada / novedad), la visita en atención sombreada
   en amarillo, realizadas y no realizadas del día incluidas, ubicación aproximada marcada «≈ aprox.».
   v4.18 (C1–C6, aprobado 29/11 19:23 y 19:28): pines de la ruta propia arrastrables y «📍» siempre para corregir la
   ubicación · número de orden editable · «⚡ Orden sugerido» por calles (tiempos reales) y por defecto · «Fin» de la
   ruta (última visita o regreso a un punto) · supervisor y administrador reasignan el técnico de una visita.
   v4.19 (Luis 29/11 20:01–20:08): «✏️ Editar ruta» (pines que se arrastran y números editables con intercambio; no
   confirma con repetidos ni faltantes; fuera de la edición los pines quedan fijos) y «🔄 Reiniciar» ubicaciones, orden
   y/o estados de avance marcados por error.
   Módulo fuera del IIFE base. */
(() => {
  const E = () => window._prosolEstado;
  const R = () => window.PROSOL_RUTA;
  const UB = () => window.PROSOL_UBIC;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (x) => String(x).padStart(2, '0');
  const ISO = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const HOY = () => ISO(new Date());
  const masDias = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return ISO(d); };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
  const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  const enLinea = () => typeof API !== 'undefined' && API.hayNube() && navigator.onLine !== false && API.sesionNube && API.sesionNube();
  const toast = (m) => { try { const t = document.createElement('div'); t.textContent = m; t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1C2733;color:#fff;padding:10px 14px;border-radius:10px;z-index:10100;font-size:14px;max-width:90%'; document.body.appendChild(t); setTimeout(() => t.remove(), 3000); window._mrUltimoAviso = m; } catch (e) {} };
  const BTN = 'padding:9px;border-radius:8px;border:1px solid #ccc;background:#fff';
  // v4.18 · C5: supervisor (especialidad SUPERVISOR en el catálogo) o administrador / operador reasignan técnicos
  const esSup = () => { try { const s = API.sesionNube && API.sesionNube(); if (s && String(s.rol || '').toUpperCase() === 'ADMIN') return true;   /* v4.21 · M2: OPERADOR solo consulta */ } catch (e) {}
    const c = (E() && E().catalogo) || {}, t = (E() && E().tecnico) || '';
    return /SUPERVISOR/i.test(((c.tecnicos || []).find((x) => norm([x.NOMBRES, x.APELLIDOS].filter(Boolean).join(' ')) === norm(t)) || {}).ESPECIALIDAD || ''); };
  const tecnicosCat = () => [...new Set((((E() && E().catalogo) || {}).tecnicos || []).filter((x) => !/INACTIV/i.test(x.ESTADO || '')).map((x) => [x.NOMBRES, x.APELLIDOS].filter(Boolean).join(' ').trim()).filter(Boolean))].sort();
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
    const fx = window._prosolFix; if (fx && Date.now() - fx.t <= 60000) return ok({ lat: fx.lat, lng: fx.lng });
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: +p.coords.latitude.toFixed(7), lng: +p.coords.longitude.toFixed(7) }), () => ok(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });

  // ── datos de un día (todas las rutas; la propia se edita) ─────────
  function rosterCatalogo() {
    const c = (E() && E().catalogo) || {};
    const act = (c.tecnicos || []).filter((t) => !/INACTIV/i.test(t.ESTADO || '')).map((t) => [t.NOMBRES, t.APELLIDOS].filter(Boolean).join(' ').trim() || t.NOMBRE || '');
    if (act.length) R().fijarRoster(act);
  }
  function delCatalogo(fecha) {
    const c = (E() && E().catalogo) || {};
    const EQ = {}, CL = {};
    (c.equipos || []).forEach((e) => { EQ[e.SERIE] = e; });
    (c.clientes || []).forEach((x) => { CL[x.ID_SB] = x; CL[x.ID_CLIENTE] = x; });
    return (c.programaciones || []).filter((p) => p.FECHA_PROGRAMADA === fecha && String(p.ESTADO || 'PROGRAMADA').toUpperCase() === 'PROGRAMADA').map((p) => {
      const e = EQ[p.SERIE] || {}, cl = CL[p.ID_CLIENTE] || {};
      return { id: p.ID_SB, hora: p.HORA || '', orden_ruta: null, tecnico: String(p.TECNICO_ASIGNADO || '').trim() || R().SIN, cliente: cl.RAZON_SOCIAL || '', serie: p.SERIE || '',
        tipo: p.TIPO_MANTENIMIENTO || '', ciudad: cl.CIUDAD || '', zona: cl.ZONA || '', ciudadela: '', direccion: R().dirValida(e.UBICACION) || R().dirValida(cl.DIRECCION),   // v4.18 · C2
        contacto: p.CONTACTO_CITA || e.CONTACTO || cl.CONTACTO || '', telefono: p.TELEFONO_CITA || e.CONTACTO_TEL || cl.TELEFONO || '',
        id_cliente: cl.ID_SB || null, id_equipo: e.ID_SB || null, lat: e.GPS_LAT, lng: e.GPS_LNG, eventos: [] };
    });
  }
  const claveDia = (fecha, tec) => 'prosol_mi_ruta_' + fecha + '_' + norm(tec);
  async function datos(fecha, tec, opc) {
    opc = opc || {};
    const clave = claveDia(fecha, tec);
    let x = { todas: delCatalogo(fecha), partida: null, partidas: [], rutero: null, ruteros: [], base: LS('prosol_ruta_base'), fuente: 'catálogo del celular' };
    const g = LS(clave);
    if (g && ((g.todas && g.todas.length) || (g.ps && g.ps.length))) x = Object.assign(x, g, { todas: g.todas || g.ps, fuente: 'guardado en el celular' });
    if (!x.partida && x.base) x.partida = x.base;
    if (enLinea()) {
      try {
        if (!opc.cache) await vaciarCola();
        const [d, b] = await Promise.all([R().datosDia(fecha, { cache: !!opc.cache }), R().base()]);
        const GC = {}; (((E() && E().catalogo) || {}).equipos || []).forEach((e) => { const q = R().gps({ lat: e.GPS_LAT, lng: e.GPS_LNG }); if (q && e.SERIE) GC[e.SERIE] = q; });
        const todas = d.paradas.map((p) => (R().gps(p) || !GC[p.serie]) ? p : Object.assign(p, { lat: GC[p.serie].lat, lng: GC[p.serie].lng, origen_gps: 'GPS del catálogo' }));
        const rut = (d.ruteros || []).find((r) => norm(r.tecnico) === norm(tec)) || null;
        if (b) LS('prosol_ruta_base', b);
        x = { todas, partida: (rut && rut.partida && R().gps(rut.partida)) ? rut.partida : b, partidas: d.partidas || [], rutero: rut, ruteros: d.ruteros || [], base: b, fuente: 'nube' };
        LS(clave, x);
      } catch (e) { /* queda lo guardado */ }
    }
    return x;
  }
  // M2 · con señal, deja guardados los próximos 7 días (una vez por día y técnico)
  async function guardarSemana(tec) {
    const k = 'prosol_mi_ruta_semana_' + norm(tec);
    if (!enLinea() || LS(k) === HOY()) return 0;
    let n = 0;
    for (let i = 1; i <= 7; i++) { try { await datos(masDias(HOY(), i), tec, { cache: true }); n++; } catch (e) {} }
    LS(k, HOY()); return n;
  }

  // ── pantalla ─────────────────────────────────────────────────────
  async function abrir(fechaIni) {
    const tec = (E() && E().tecnico) || '';
    const fondo = document.createElement('div');
    fondo.id = 'mrFondo';
    fondo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:flex-end;justify-content:center';
    fondo.innerHTML = `<div style="background:#fff;width:100%;max-width:640px;height:96vh;overflow:auto;border-radius:16px 16px 0 0;padding:10px 12px">
      <div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px">🧭 Mi ruta</b><span style="font-size:12px;color:#566573">${esc(tec)}</span>
      <button id="mrX" style="margin-left:auto;border:0;background:#eee;border-radius:8px;padding:6px 10px">✕</button></div>
      <div style="display:flex;gap:6px;align-items:center;margin:8px 0 6px">
        <button id="mrAnt" style="${BTN}" aria-label="Día anterior">◀</button>
        <input id="mrF" type="date" style="flex:1;padding:8px;border-radius:8px;border:1px solid #ccc;font-size:15px">
        <button id="mrSig" style="${BTN}" aria-label="Día siguiente">▶</button>
        <button id="mrHoy" style="${BTN}">Hoy</button></div>
      <div style="position:relative"><div id="mrMapa" style="height:58vh;border:1px solid #ddd;border-radius:12px"></div>
        <button id="mrYo" aria-label="Centrar en mi ubicación" style="position:absolute;right:10px;bottom:10px;z-index:500;width:42px;height:42px;border-radius:50%;border:0;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);font-size:20px">◎</button></div>
      <div id="mrYoTxt" style="font-size:11px;color:#566573;margin:3px 2px">📡 Buscando su ubicación…</div>
      <div id="mrLey" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 6px"></div>
      <div id="mrC">Cargando…</div></div>`;
    document.body.appendChild(fondo);
    const cerrar = () => { if (st && st.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(st.watch); if (st) { st.mapa = null; st.watch = null; } fondo.remove(); };
    fondo.querySelector('#mrX').onclick = cerrar;
    fondo.onclick = (e) => { if (e.target === fondo) cerrar(); };
    if (!tec) { fondo.querySelector('#mrC').textContent = 'Ingrese con su usuario de técnico.'; return; }
    rosterCatalogo();
    st = { tec, fecha: fechaIni || HOY(), ver: tec, orden: null, marcar: null, sucio: false, yo: null, watch: null, mapa: null, capa: null, yoCapa: null, ajuste: '' };
    const F = fondo.querySelector('#mrF');
    F.value = st.fecha;
    F.onchange = () => irFecha(F.value || HOY());
    fondo.querySelector('#mrAnt').onclick = () => irFecha(masDias(st.fecha, -1));
    fondo.querySelector('#mrSig').onclick = () => irFecha(masDias(st.fecha, 1));
    fondo.querySelector('#mrHoy').onclick = () => irFecha(HOY());
    fondo.querySelector('#mrYo').onclick = centrarYo;
    vigilarYo();
    await cargarDia();
    guardarSemana(tec).catch(() => {});
  }
  async function irFecha(f) {
    if (st.sucio && !confirm('Hay cambios sin publicar en la ruta del ' + st.fecha + '. ¿Cambiar de fecha y descartarlos?')) { const F = document.querySelector('#mrF'); if (F) F.value = st.fecha; return; }
    st.fecha = f; const F = document.querySelector('#mrF'); if (F) F.value = f;
    await cargarDia();
  }
  async function cargarDia() {
    const C = document.querySelector('#mrC'); if (C) C.innerHTML = 'Cargando…';
    const d = await datos(st.fecha, st.tec);
    Object.assign(st, d, { orden: null, marcar: null, sucio: false, ver: st.tec, fin: (d.rutero && d.rutero.fin && R().gps(d.rutero.fin)) ? d.rutero.fin : null, oc: st.oc || {}, editM: null });
    st.ps = st.todas.filter((p) => norm(p.tecnico) === norm(st.tec));
    pintar();
  }
  const propia = () => norm(st.ver) === norm(st.tec);
  function guardarLocal() { LS(claveDia(st.fecha, st.tec), { todas: st.todas, partida: st.partida, partidas: st.partidas, rutero: st.rutero, ruteros: st.ruteros, base: st.base }); }

  // ── M1 · mi ubicación en vivo ─────────────────────────────────────
  function vigilarYo() {
    const t = document.querySelector('#mrYoTxt');
    if (!navigator.geolocation) { if (t) t.textContent = '📡 Este teléfono no da la ubicación.'; return; }
    st.watch = navigator.geolocation.watchPosition((p) => {
      st.yo = { lat: +p.coords.latitude.toFixed(7), lng: +p.coords.longitude.toFixed(7), acc: Math.round(p.coords.accuracy || 0) };
      window._prosolFix = Object.assign({ t: Date.now() }, st.yo);
      const x = document.querySelector('#mrYoTxt'); if (x) x.textContent = '🔵 Usted está aquí · precisión ± ' + st.yo.acc + ' m · ' + new Date().toTimeString().slice(0, 5);
      pintarYo();
    }, () => { const x = document.querySelector('#mrYoTxt'); if (x) x.textContent = '📡 Sin permiso de ubicación: actívelo para verse en el mapa.'; },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  function pintarYo() {
    if (!st.mapa || !window.L) return;
    if (st.yoCapa) st.yoCapa.remove();
    if (!st.yo) return;
    st.yoCapa = L.layerGroup([L.circle([st.yo.lat, st.yo.lng], { radius: st.yo.acc || 10, color: '#1A73E8', weight: 1, fillOpacity: .12 }),
      L.marker([st.yo.lat, st.yo.lng], { zIndexOffset: 1000, icon: L.divIcon({ className: '', html: '<div class="mr-yo"></div>', iconSize: [16, 16] }) })]).addTo(st.mapa);
  }
  function centrarYo() { if (!st.yo) { toast('Aún no hay ubicación: active el GPS.'); return; } if (st.mapa) st.mapa.setView([st.yo.lat, st.yo.lng], 16); }

  // ── rutas del día: la propia (editable) y las demás (solo consulta) ─
  const origenDe = (t) => {
    if (norm(t) === norm(st.tec)) return R().gps(st.partida || {}) ? { lat: +st.partida.lat, lng: +st.partida.lng, nombre: st.partida.nombre, acc: st.partida.acc, hora: st.partida.hora } : null;
    const r = (st.ruteros || []).find((x) => norm(x.tecnico) === norm(t)), p = (r && r.partida && R().gps(r.partida)) ? r.partida : st.base;
    return p && R().gps(p) ? { lat: +p.lat, lng: +p.lng, nombre: p.nombre } : null;
  };
  function lista() {
    const o = origenDe(st.tec);
    let ps = st.ps.slice();
    if (st.orden) ps = st.orden.map((id) => ps.find((p) => p.id === id)).filter(Boolean).concat(ps.filter((p) => !st.orden.includes(p.id)));
    let ord = st.orden ? { lista: ps, sugerido: false } : R().ordenar(ps, o), calles = false;
    const fin = st.fin && R().gps(st.fin) ? { lat: +st.fin.lat, lng: +st.fin.lng, nombre: st.fin.nombre } : null;
    if (ord.sugerido && ps.length > 1) {   // v4.18 · C3: sugerido por calles (una vez; se recuerda)
      const k = ps.map((p) => p.id + ':' + p.lat + ',' + p.lng + ':' + R().estado(p).clase).join(';') + '|' + JSON.stringify(o) + '|' + JSON.stringify(fin);
      st.oc = st.oc || {};
      if (st.oc[k]) { ord = { lista: st.oc[k].map((id) => ps.find((p) => p.id === id)).filter(Boolean), sugerido: true }; calles = true; }
      else if (st.oc[k] === undefined) { st.oc[k] = null; R().ordenCalles(ps, o, fin).then((l) => { st.oc[k] = l ? l.map((p) => p.id) : false; if (l) repintar(); }); }
    }
    return R().conTraza(Object.assign(R().tramos(ord.lista, o), { sugerido: ord.sugerido, calles, origen: o, fin }), repintar);
  }
  function rutasDia() {
    const out = {};
    const tecs = [...new Set(st.todas.map((p) => p.tecnico))].filter((t) => norm(t) !== norm(st.tec));
    tecs.forEach((t) => { const o = origenDe(t), ord = R().ordenar(st.todas.filter((p) => p.tecnico === t), o);
      const rr = (st.ruteros || []).find((x) => norm(x.tecnico) === norm(t)), fin = rr && rr.fin && R().gps(rr.fin) ? { lat: +rr.fin.lat, lng: +rr.fin.lng, nombre: rr.fin.nombre } : null;
      out[t] = R().conTraza(Object.assign(R().tramos(ord.lista, o), { sugerido: ord.sugerido, origen: o, fin }), repintar); });
    if (st.ps.length || !tecs.length) out[st.tec] = lista();
    return out;
  }
  let _rep = null;
  function repintar() { clearTimeout(_rep); _rep = setTimeout(() => { if (st && document.querySelector('#mrC') && !st.marcar) pintar(); }, 150); }
  const nomPartida = (o) => (o && o.nombre === 'Mi ubicación') ? R().textoMiUbic(o) : '📍 ' + ((o && o.nombre) || 'Partida');

  function pintar() {
    const C = document.querySelector('#mrC'); if (!C) return;
    const rutas = rutasDia(), tecs = Object.keys(rutas).sort((a, b) => (norm(a) === norm(st.tec) ? -1 : norm(b) === norm(st.tec) ? 1 : a.localeCompare(b)));
    if (!rutas[st.ver]) st.ver = st.tec;
    st._rutas = rutas;
    const ley = document.querySelector('#mrLey');
    if (ley) {
      ley.innerHTML = tecs.filter((t) => rutas[t].paradas.length).map((t) => `<span class="mr-leg ${norm(t) === norm(st.ver) ? 'on' : ''}" data-ver="${esc(t)}"><i style="background:${R().colorDe(t)}"></i>${esc(t)}${norm(t) === norm(st.tec) ? ' (yo)' : ''} · ${rutas[t].paradas.length}</span>`).join('');
      ley.querySelectorAll('[data-ver]').forEach((b) => b.onclick = () => { st.ver = b.dataset.ver; pintar(); });
    }
    const hoy = st.fecha === HOY(), cola = (LS(COLA) || []).length;
    if (!st.todas.length) { C.innerHTML = `<p>Sin visitas programadas para el ${esc(st.fecha)}.</p><p style="font-size:12px;color:#566573">Datos: ${esc(st.fuente)}. Use ◀ ▶ o el calendario para ver otros días.</p>`; mapa(rutas); return; }
    if (propia() && !st.ps.length) {
      C.innerHTML = `<p>No tiene visitas asignadas para el ${esc(st.fecha)}.</p><p style="font-size:13px;color:#566573">En el mapa se ven las rutas de los demás técnicos con su color; toque un nombre de arriba para ver su lista.</p>`;
      mapa(rutas); return;
    }
    const r = rutas[st.ver], ed = propia(), nav = UB().navActual(), col = R().colorDe(st.ver);
    const pub = ed ? (st.rutero && st.rutero.estado === 'PUBLICADA') : ((st.ruteros || []).find((x) => norm(x.tecnico) === norm(st.ver)) || {}).estado === 'PUBLICADA';
    const sigId = R().siguiente(r.paradas), sig = r.paradas.find((p) => p.id === sigId && R().gps(p)), tr = R().enlacesRuta(r.paradas, r.origen, r.fin), sup = esSup() && enLinea(), tecsC = sup ? tecnicosCat() : [];
    C.innerHTML = `<p style="font-size:13px;color:#566573;margin:0 0 6px">${ed ? '' : '<b style="color:' + col + '">👁 Ruta de ' + esc(st.ver) + ' (solo consulta)</b> · '}${r.paradas.length} visita(s) · ≈ ${r.km} km · ≈ ${r.min} min ${r.real ? '<b class="ru-calles">por calles</b>' : '(línea recta)'}
        · ${r.sugerido ? 'orden sugerido' : (ed && st.sucio ? 'orden cambiado (sin guardar)' : 'orden de la ruta')} · ${pub ? '📤 publicado' : '📝 borrador'}${ed && st.rutero && st.rutero.por ? ' por ' + esc(st.rutero.por) : ''} · datos: ${esc(st.fuente)}${cola ? ' · <b style="color:#B9770E">' + cola + ' por enviar</b>' : ''}</p>
      ${ed ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
        <select id="mrPart" style="flex:1;min-width:160px;padding:8px;border-radius:8px">
          <option value="">${r.origen ? esc(nomPartida(r.origen)) : '— desde la 1.ª visita —'}</option>${(st.partidas || []).map((p) => `<option value="P:${p.id}">${esc(p.nombre)}</option>`).join('')}<option value="YO">📡 Mi ubicación (GPS ahora)</option></select>
        ${r.origen && r.origen.nombre === 'Mi ubicación' ? `<button id="mrReYo" style="${BTN}" title="Tomar de nuevo el GPS">🔄</button>` : ''}
        <select id="mrFin" style="flex:1;min-width:160px;padding:8px;border-radius:8px"><option value="">${r.fin ? '↩ Regresa a ' + esc(r.fin.nombre) : '🏁 Termina en la última visita'}</option>${r.fin ? '<option value="ULT">🏁 Termina en la última visita</option>' : ''}${(st.partidas || []).map((p) => `<option value="P:${p.id}">↩ Regresa a ${esc(p.nombre)}</option>`).join('')}${r.origen ? '<option value="PART">↩ Regresa al punto de partida</option>' : ''}</select>
        <select id="mrNav" style="flex:1;min-width:160px;padding:8px;border-radius:8px">${Object.entries(UB().NAVS).map(([k, t]) => `<option value="${k}" ${k === nav ? 'selected' : ''}>🧭 ${esc(t)}</option>`).join('')}</select></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
        <button id="mrMar" style="flex:1;${BTN};background:${st.marcar ? '#F5A623' : '#fff'};font-weight:700">${st.marcar ? '✔ Listo (' + st.marcar.length + ')' : '🖱 Tocar pines en orden'}</button>
        <button id="mrSug" style="flex:1;${BTN}">⚡ Orden sugerido</button>
        <button id="mrGuar" style="flex:1;padding:9px;border-radius:8px;border:0;background:#1C2733;color:#fff;font-weight:700" ${enLinea() ? '' : 'disabled title="Sin señal"'}>📤 Guardar y publicar</button></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${st.editM
        ? `<button id="mrEdOk" style="flex:1;padding:9px;border-radius:8px;border:0;background:#1E8449;color:#fff;font-weight:700">✔ Confirmar cambios</button><button id="mrEdNo" style="flex:1;${BTN}">✖ Cancelar</button>`
        : `<button id="mrEd" style="flex:1;${BTN};font-weight:700">✏️ Editar ruta</button><button id="mrRein" style="flex:1;${BTN}" ${enLinea() ? '' : 'disabled title="Sin señal"'}>🔄 Reiniciar</button>`}</div>
      ${st.editM ? `<p class="ru-edayuda">✏️ Editando: arrastre los pines en el mapa y escriba el número de cada visita. Puede repetir un número mientras intercambia; «✔ Confirmar cambios» graba todo junto.</p><p class="ru-edmsg" id="mrEdMsg">${(() => { const c = R().revisarNumeros(st.editM.num, r.paradas.length); return c.ok ? '' : '⚠ ' + esc(c.msg); })()}</p>` : ''}` : ''}
      ${tr.map((x, i) => `<a href="${x.url}" target="_blank" rel="noopener" class="mr-todo" style="display:block;text-align:center;background:#F5A623;color:#1C2733;font-weight:700;padding:11px;border-radius:10px;text-decoration:none;margin-bottom:6px">🧭 ${tr.length > 1 ? 'Navegar tramo ' + (i + 1) + ' (paradas ' + x.desde + '–' + x.hasta + ')' : 'Navegar ruta completa'} · Google Maps</a>`).join('')}
      ${sig ? `<a href="${UB().navUrl(R().gps(sig), sig.cliente)}" target="_blank" rel="noopener" id="mrSigNav" style="display:block;text-align:center;background:#1C2733;color:#fff;font-weight:700;padding:11px;border-radius:10px;text-decoration:none;margin-bottom:10px">➡ Siguiente: ${sig.n}. ${esc(sig.cliente)} · ${esc(UB().NAVS[nav] || '')}</a>` : ''}
      ${r.paradas.map((p, i) => { const g = R().gps(p), a = R().avance(p, hoy), esSig = p.id === sigId, es = R().estado(p);
        const fondo = es.clase === 'aten' ? '#FFF9DB' : (es.clase === 'nov' ? '#FDEDEC' : '#fff'); return `<div class="mr-p mr-c-${es.clase}" style="border:1px solid ${esSig ? '#F5A623' : '#E5E8EB'};border-left:5px solid ${col};border-radius:0;padding:10px;margin-bottom:8px;background:${fondo}">
        <div style="display:flex;gap:8px;align-items:flex-start">${ed && st.editM ? `<input type="number" class="ru-pos ${R().revisarNumeros(st.editM.num, r.paradas.length).rep.includes(st.editM.num[p.id]) ? 'rep' : ''}" data-enum="${p.id}" min="1" max="${r.paradas.length}" value="${st.editM.num[p.id]}" title="Número de orden">` : `<span style="background:${es.color};color:#fff;font-weight:700;border-radius:50%;min-width:26px;height:26px;display:flex;align-items:center;justify-content:center">${p.n}</span>`}
        <div style="flex:1"><b>${esc(p.hora ? p.hora + ' · ' : '')}${esc(p.cliente)}</b>${esSig ? ' <b style="color:#B9770E;font-size:12px">· siguiente</b>' : ''} <span style="background:${es.color};color:#fff;border-radius:8px;padding:1px 6px;font-size:11px">${esc(es.texto)}</span>
        <br><span style="font-size:13px;color:#566573">${esc(p.serie)} · ${esc(p.tipo)}</span>
        ${[p.direccion, p.ciudadela, p.ciudad].filter(Boolean).length ? `<br><span style="font-size:13px">📍 ${esc([p.direccion, p.ciudadela, p.ciudad].filter(Boolean).join(', '))}</span>` : ''}
        ${p.contacto || p.telefono ? `<br><span style="font-size:13px">👤 ${esc(p.contacto)} ${p.telefono ? `<a href="tel:${esc(p.telefono)}">${esc(p.telefono)}</a>` : ''}</span>` : ''}
        ${p.km != null ? `<br><span style="font-size:12px;color:#566573">≈ ${p.km} km · ≈ ${p.min} min desde la anterior</span>` : ''}
        ${p.aprox ? '<br><span style="font-size:12px;color:#B9770E">≈ aprox.: ubicación por dirección, guárdela al llegar</span>' : ''}
        <div style="margin-top:4px">${R().pasosHtml(p)}</div>
        ${sup ? `<div style="margin-top:6px;font-size:12px">👷 <select data-rea="${p.id}" style="padding:5px;border-radius:6px;max-width:220px">${[st.ver, ...tecsC.filter((x) => norm(x) !== norm(st.ver)), R().SIN].map((x) => `<option ${norm(x) === norm(st.ver) ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>` : ''}</div>
        ${ed ? `<div style="display:flex;flex-direction:column;gap:2px"><button data-up="${i}" ${i ? '' : 'disabled'} style="border:1px solid #ccc;background:#fff;border-radius:6px">▲</button><button data-dn="${i}" ${i < r.paradas.length - 1 ? '' : 'disabled'} style="border:1px solid #ccc;background:#fff;border-radius:6px">▼</button></div>` : ''}</div>
        <div style="display:flex;gap:6px;margin-top:8px">${g ? `<a href="${UB().navUrl(g, p.cliente)}" target="_blank" rel="noopener" style="flex:1;text-align:center;background:#1C2733;color:#fff;padding:9px;border-radius:8px;text-decoration:none;font-weight:700">🧭 Cómo llegar</a>`
          : '<span style="flex:1;font-size:12px;color:#B9770E">Sin ubicación' + (ed ? ': guárdela al llegar.' : '') + '</span>'}
          ${ed ? `<button data-ub="${p.id}" style="flex:1;${BTN}">📍 ${g ? 'Corregir ubicación' : 'Guardar ubicación aquí'}</button>` : ''}</div>
        ${ed && hoy ? `<div style="display:flex;gap:6px;margin-top:6px">${[['EN_CAMINO', '🚗 En camino'], ['LLEGUE', '📍 Llegué'], ['TERMINE', '✅ Terminé']].map(([k, t]) =>
          `<button data-ev="${k}|${p.id}" style="flex:1;padding:8px 4px;border-radius:8px;border:1px solid #ccc;background:${a.ultimo === k ? '#E9F7EF' : '#fff'};font-size:13px">${t}</button>`).join('')}</div>` : ''}</div>`; }).join('')}`;
    if (ed) {
      C.querySelector('#mrNav').onchange = (e) => { UB().navFijar(e.target.value); pintar(); };
      C.querySelector('#mrPart').onchange = (e) => partida(e.target.value);
      const ry = C.querySelector('#mrReYo'); if (ry) ry.onclick = () => partida('YO');
      C.querySelector('#mrSug').onclick = async () => {   // v4.18 · C3: por calles; sin servicio, por cercanía
        const o = origenDe(st.tec), f = st.fin && R().gps(st.fin) ? st.fin : null; toast('⚡ Calculando el mejor orden por calles…');
        const l = await R().ordenCalles(st.ps, o, f);
        st.orden = (l || R().ordenar(st.ps, o, false).lista).map((p) => p.id); st.sucio = true; pintar();
        toast(l ? '⚡ Orden por calles' + (f ? ', regresando a ' + f.nombre : '') : '⚡ Sin servicio de calles: orden por cercanía'); };
      C.querySelector('#mrFin').onchange = (e) => { const v = e.target.value; if (!v) return;
        if (v === 'ULT') st.fin = null; else if (v === 'PART') { const o = origenDe(st.tec); st.fin = o ? { nombre: o.nombre || 'Partida', lat: o.lat, lng: o.lng } : null; }
        else { const p = (st.partidas || []).find((x) => 'P:' + x.id === v); if (p) st.fin = { nombre: p.nombre, lat: p.lat, lng: p.lng }; }
        st.sucio = true; pintar(); };
      C.querySelectorAll('[data-enum]').forEach((inp) => inp.onchange = () => { if (!st.editM) return; st.editM.num[inp.dataset.enum] = Math.round(+inp.value); pintar(); });
      const be = C.querySelector('#mrEd'); if (be) be.onclick = () => { const num = {}; lista().paradas.forEach((p) => { num[p.id] = p.n; }); st.editM = { num, pos: {} }; st.marcar = null; pintar(); };
      const bn = C.querySelector('#mrEdNo'); if (bn) bn.onclick = () => { st.editM = null; pintar(); };
      const bk = C.querySelector('#mrEdOk'); if (bk) bk.onclick = confirmarEdicion;
      const br = C.querySelector('#mrRein'); if (br) br.onclick = reiniciarMiRuta;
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
    }
    C.querySelectorAll('[data-rea]').forEach((s) => s.onchange = () => reasignar(s.dataset.rea, s.value, s));
    mapa(rutas);
  }
  // v4.18 · C5: el supervisor / administrador cambia el técnico de una visita (queda igual en todos los módulos)
  async function reasignar(id, nuevo, sel) {
    const p = st.todas.find((x) => x.id === id); if (!p || norm(nuevo) === norm(p.tecnico)) return;
    if (!confirm('¿Asignar la visita de ' + p.cliente + ' a ' + nuevo + '?')) { sel.value = p.tecnico; return; }
    try {
      await API.update('visitas_programadas', id, { tecnico_asignado: nuevo === R().SIN ? '' : nuevo, orden_ruta: null, actualizado: new Date().toISOString() });
      toast('👷 Visita asignada a ' + nuevo); await cargarDia();
    } catch (e) { toast('❌ ' + e.message); sel.value = p.tecnico; }
  }
  function mover(i, d) { const l = lista().paradas.map((p) => p.id), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; st.orden = l; st.sucio = true; pintar(); }
  async function partida(v) {
    if (!v) return;
    if (v === 'YO') { toast('📡 Tomando su ubicación…'); const g = await R().gpsReal(); if (!g) { toast('No se pudo obtener su ubicación'); return; } st.partida = Object.assign(g, { nombre: 'Mi ubicación' }); }
    else { const p = (st.partidas || []).find((x) => 'P:' + x.id === v); if (p) st.partida = { nombre: p.nombre, lat: p.lat, lng: p.lng }; }
    st.sucio = true; pintar();
  }
  async function guardar() {
    if (!enLinea()) { toast('Sin señal: guarde la ruta cuando vuelva la conexión.'); return; }
    const r = lista();
    try {
      for (const [i, p] of r.paradas.entries()) if (+p.orden_ruta !== i + 1) await API.update('visitas_programadas', p.id, { orden_ruta: i + 1, actualizado: new Date().toISOString() });
      const o = r.origen;
      const fi = r.fin;
      st.rutero = await API.upsert('ruteros', { fecha: st.fecha, tecnico: st.tec, partida: o ? { nombre: o.nombre, lat: o.lat, lng: o.lng } : null, fin: fi ? { nombre: fi.nombre, lat: fi.lat, lng: fi.lng } : null, estado: 'PUBLICADA',
        por: st.tec, publicado_en: new Date().toISOString(), actualizado: new Date().toISOString() }, 'fecha,tecnico');
      r.paradas.forEach((p, i) => { const q = st.ps.find((x) => x.id === p.id); if (q) q.orden_ruta = i + 1; });
      st.orden = null; st.sucio = false;
      guardarLocal();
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
    guardarLocal();
    toast(n ? '✔ ' + R().EVT[k] + ' enviado' : '✔ ' + R().EVT[k] + ' guardado: se envía al volver la señal'); pintar();
  }
  // ── v4.19 · edición de la ruta propia y reinicio ──
  async function confirmarEdicion() {
    const r = lista(), chk = R().revisarNumeros(st.editM.num, r.paradas.length);
    if (!chk.ok) { toast('⚠ No se puede guardar: ' + chk.msg); const m = document.querySelector('#mrEdMsg'); if (m) m.textContent = '⚠ ' + chk.msg; return; }
    for (const [id, g] of Object.entries(st.editM.pos)) {
      const p = st.ps.find((x) => x.id === id), ref = p && (p.id_equipo || p.id_cliente); if (!ref) continue;
      encolar({ k: 'UB', tipo: p.id_equipo ? 'EQUIPO' : 'CLIENTE', ref, d: { lat: +g.lat.toFixed(7), lng: +g.lng.toFixed(7), fuente: 'CLIC' } });
      p.lat = +g.lat.toFixed(7); p.lng = +g.lng.toFixed(7); p.origen_gps = 'Corregida en el celular'; p.aprox = false;
    }
    st.orden = r.paradas.slice().sort((a, b) => st.editM.num[a.id] - st.editM.num[b.id]).map((p) => p.id);
    st.editM = null; st.sucio = true;
    await vaciarCola().catch(() => 0); guardarLocal();
    if (enLinea()) await guardar(); else { toast('✔ Cambios guardados en el celular: publique la ruta cuando haya señal'); pintar(); }
  }
  async function reiniciarMiRuta() {
    if (!enLinea()) { toast('Sin señal: reinicie cuando vuelva la conexión.'); return; }
    const o = await R().dialogoReinicio('Mi ruta · ' + st.fecha, st.ps); if (!o) return;
    try { const n = await R().reiniciar(st.ps, o, st.tec, st.fecha); toast('🔄 Reiniciado' + (o.ubic ? ' · ' + n + ' ubicación(es) archivada(s)' : '') + (o.orden ? ' · orden' : '') + (o.estados ? ' · estados' : '')); await cargarDia(); }
    catch (e) { toast('❌ ' + e.message); }
  }
  async function ubicacionAqui(id) {
    const p = st.ps.find((x) => x.id === id); if (!p) return;
    const tipos = [...(p.id_equipo ? [{ k: 'EQUIPO', t: 'Equipo ' + p.serie }] : []), ...(p.id_cliente ? [{ k: 'CLIENTE', t: 'Cliente ' + p.cliente }] : [])];
    if (!tipos.length) { toast('Esta visita no tiene cliente ni equipo vinculados'); return; }
    const d = await UB().dialogo({ titulo: 'Ubicación de ' + p.cliente, dirTxt: p.direccion || '', tipos, conMapa: navigator.onLine !== false, actual: R().gps(p) ? { lat: +p.lat, lng: +p.lng, origen: p.origen_gps || '' } : null });
    if (!d) return;
    const ref = d.tipo === 'EQUIPO' ? p.id_equipo : p.id_cliente;
    encolar({ k: 'UB', tipo: d.tipo, ref, d: { lat: d.lat, lng: d.lng, fuente: d.fuente === 'CLIC' ? 'CLIC' : 'CELULAR' } });
    p.lat = d.lat; p.lng = d.lng; p.origen_gps = 'Guardada en el celular';
    const n = await vaciarCola().catch(() => 0);
    guardarLocal();
    toast(n ? '📍 Ubicación guardada' : '📍 Ubicación guardada en el celular: se envía al volver la señal'); pintar();
  }
  async function mapa(rutas) {
    const div = document.querySelector('#mrMapa'); if (!div) return;
    if (navigator.onLine === false && !window.L) { div.innerHTML = '<p style="padding:8px;font-size:13px;color:#566573">Sin señal: el mapa se muestra con conexión (las zonas ya vistas quedan guardadas). La lista y «Cómo llegar» funcionan sin internet.</p>'; return; }
    const ok = await PROSOL_MAPA.cargar(); if (!ok || !document.body.contains(div)) { if (document.body.contains(div)) div.innerHTML = '<p style="padding:8px">Mapa no disponible.</p>'; return; }
    if (!st.mapa) { if (div._leaflet_id) return; st.mapa = L.map(div, { zoomControl: false }).setView([-2.17, -79.92], 11); PROSOL_MAPA.capa(st.mapa); pintarYo(); }
    if (st.capa) st.capa.remove();
    st.capa = L.layerGroup().addTo(st.mapa);
    const pts = [], puestas = {}, verN = norm(st.ver);
    const orden = Object.keys(rutas).sort((a, b) => (norm(a) === verN) - (norm(b) === verN));   // la ruta que se ve, encima
    orden.forEach((t) => {
      const r = rutas[t], sel = norm(t) === verN, col = R().colorDe(t), ed = sel && propia(), sigId = R().siguiente(r.paradas);
      const o = r.origen;
      if (o && !puestas[o.lat + ',' + o.lng]) { puestas[o.lat + ',' + o.lng] = 1; L.marker([o.lat, o.lng], { title: o.nombre }).addTo(st.capa).bindPopup(esc(nomPartida(o))); if (sel) pts.push([o.lat, o.lng]); }
      if ((r.linea || []).length > 1) L.polyline(r.linea, { color: col, weight: sel ? 5 : 3, opacity: st.marcar ? .35 : (sel ? .9 : .55), dashArray: r.real ? null : '6 6' }).addTo(st.capa);
      const edm = ed && st.editM, ocup = {};
      r.paradas.forEach((p) => {
        let g = R().gps(p); if (edm && st.editM.pos[p.id]) g = st.editM.pos[p.id]; if (!g) return;
        if (sel) pts.push([g.lat, g.lng]);
        const kk = g.lat.toFixed(4) + ',' + g.lng.toFixed(4), enc = ocup[kk] = (ocup[kk] || 0) + 1, off = (enc - 1) * 18;   // pines encimados: se separan
        const mk = ed && st.marcar, k = mk ? st.marcar.indexOf(p.id) : -1;
        const m = L.marker([g.lat, g.lng], { zIndexOffset: edm ? 900 : (sel ? (p.id === sigId ? 800 : 400) : 0), opacity: sel ? 1 : .8,
          icon: L.divIcon({ className: 'ru-pin' + (edm ? ' ru-pin-ed' : ''), html: R().pinHtml(mk ? (k >= 0 ? k + 1 : '·') : (edm ? st.editM.num[p.id] : p.n), col, mk ? {} : p, mk || edm ? null : sigId), iconSize: [26, 26], iconAnchor: [13 - off, 13 + off] }) }).addTo(st.capa);
        if (mk) m.on('click', () => { const s = st.marcar, j = s.indexOf(p.id); if (j >= 0) s.splice(j, 1); else s.push(p.id); pintar(); });
        else if (edm && m.dragging) { m.dragging.enable(); m.on('dragend', () => { const q = m.getLatLng(); st.editM.pos[p.id] = { lat: q.lat, lng: q.lng }; pintar(); }); }   // v4.19: solo en edición
        else m.bindPopup(`<b>${p.n}. ${esc(p.cliente)}</b>${p.id === sigId ? ' · siguiente' : ''}<br>${esc(t)} · ${esc(p.hora)}<br>${esc(R().avance(p, st.fecha === HOY()).texto)}`);
      });
    });
    const clave = st.fecha + '|' + st.ver;
    if (st.ajuste !== clave) {
      st.ajuste = clave;
      if (pts.length > 1) st.mapa.fitBounds(pts, { padding: [24, 24] }); else if (pts.length) st.mapa.setView(pts[0], 14); else if (st.yo) st.mapa.setView([st.yo.lat, st.yo.lng], 15);
    }
    setTimeout(() => st.mapa && st.mapa.invalidateSize(), 100);
  }
  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#btn-mi-ruta')) abrir(); });
  window.PROSOL_MI_RUTA = { abrir, datos, vaciarCola, guardarSemana, estado: () => st };
})();
