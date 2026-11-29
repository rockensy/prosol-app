/* PROSOL web PC · lib/web_ruteo.js (v4.14) — «🗺 Ruteo» (F2, aprobado por Luis 29/11 15:12).
   R1 mapa OpenStreetMap (Leaflet) del día con un color por técnico; los equipos sin GPS van en lista aparte por
      ciudad / zona / ciudadela. R2 orden sugerido desde el punto de partida (lo fija el ADMIN: clic en el mapa o «usar mi
      ubicación»), km en línea recta y minutos estimados. R3 ADMIN y OPERADOR reasignan técnico, hora y orden (no toca la
      aprobación); se sincroniza con el escritorio y el celular. R5 WhatsApp de la ruta a cada técnico.
   Lógica común en lib/ruteo_core.js. Módulo fuera del IIFE base. */
(() => {
  const V = window.PROSOL_WEB_VISTAS = window.PROSOL_WEB_VISTAS || {};
  const U = () => PROSOL_WEB.util;
  const R = () => window.PROSOL_RUTA;
  const esc = (s) => U().ESC(s);
  const COL = ['#E67E22', '#2471A3', '#1E8449', '#8E44AD', '#C0392B', '#117A65', '#B7950B', '#34495E'];
  const pad = (x) => String(x).padStart(2, '0');
  const HOY = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const rol = () => { try { const s = API.sesionNube && API.sesionNube(); return String((s && s.rol) || (window._prosolSesion || {}).perfil || '').toUpperCase(); } catch (e) { return ''; } };
  const edita = () => ['ADMIN', 'OPERADOR'].includes(rol()) && !(API.esBodega && API.esBodega());
  let st = { fecha: HOY(), tec: 'TODOS', datos: null, base: null, cambios: {}, fijar: false, mapa: null, capa: null };

  function cargarLeaflet() {
    if (window.L && window.L.map) return Promise.resolve(true);
    return new Promise((ok) => {
      if (!document.getElementById('leafletCss')) {
        const l = document.createElement('link'); l.id = 'leafletCss'; l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l);
      }
      const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      s.onload = () => ok(true); s.onerror = () => ok(false); document.head.appendChild(s);
    });
  }

  V.ruteo = async () => {
    const main = U().$id('main');
    if (!API.hayNube()) { main.innerHTML = '<div class="card"><h2>🗺 Ruteo</h2><p>☁ Sin conexión a la nube.</p></div>'; return; }
    main.innerHTML = `<div class="card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b>🗺 Ruteo de técnicos</b>
        <input class="inp-web" id="ruF" type="date" value="${st.fecha}" style="width:auto">
        <select class="inp-web" id="ruT" style="width:auto"><option>TODOS</option></select>
        <button class="btn-web sec" id="ruAct">⟳ Actualizar</button>
        ${rol() === 'ADMIN' ? '<button class="btn-web sec" id="ruBase">📍 Punto de partida</button>' : ''}
        <span id="ruBaseTxt" style="font-size:12px;color:#566573;margin-left:auto"></span></div>
      <div class="ru-wrap"><div id="ruMapa" class="ru-mapa"></div><div id="ruLista" class="ru-lista">Cargando…</div></div>
      <p style="font-size:11px;color:#888;margin:4px 2px">Km en línea recta desde la parada anterior; minutos ≈ km × 1,3 a 30 km/h. Mapa © colaboradores de OpenStreetMap.
        Los equipos sin GPS se ubican solos cuando el técnico registra la OT en el celular.</p>`;
    U().$id('ruF').onchange = (e) => { st.fecha = e.target.value || HOY(); st.cambios = {}; cargar(); };
    U().$id('ruT').onchange = (e) => { st.tec = e.target.value; pintar(); };
    U().$id('ruAct').onclick = () => { st.cambios = {}; cargar(); };
    if (U().$id('ruBase')) U().$id('ruBase').onclick = dlgBase;
    st.mapa = null;
    cargar();
  };

  async function cargar() {
    try {
      const [d, b] = await Promise.all([R().datosDia(st.fecha), R().base()]);
      st.datos = d; st.base = b;
    } catch (e) { const l = U().$id('ruLista'); if (l) l.innerHTML = '❌ ' + esc(e.message); return; }
    const tecs = [...new Set(st.datos.paradas.map((p) => p.tecnico))].sort();
    const sel = U().$id('ruT'); if (!sel) return;
    if (!['TODOS', ...tecs].includes(st.tec)) st.tec = 'TODOS';
    sel.innerHTML = ['TODOS', ...tecs].map((t) => `<option ${t === st.tec ? 'selected' : ''}>${esc(t)}</option>`).join('');
    U().$id('ruBaseTxt').textContent = st.base ? '📍 Partida: ' + st.base.nombre : '📍 Sin punto de partida' + (rol() === 'ADMIN' ? ' (fíjelo con «📍 Punto de partida»)' : ' (lo fija el administrador)');
    pintar();
  }

  function paradasVivas() {
    // aplica cambios no guardados (técnico / hora) antes de calcular
    return st.datos.paradas.map((p) => Object.assign({}, p, st.cambios[p.id] || {}));
  }
  function rutasActuales() { return R().rutas(paradasVivas(), st.base, st.tec === 'TODOS' ? null : st.tec); }

  function pintar() {
    const rutas = rutasActuales(), tecs = Object.keys(rutas);
    const col = {}; [...new Set(st.datos.paradas.map((p) => p.tecnico))].sort().forEach((t, i) => { col[t] = COL[i % COL.length]; });
    st._rutas = rutas; st._col = col;
    const L = U().$id('ruLista'); if (!L) return;
    if (!tecs.length) { L.innerHTML = '<div class="card">Sin visitas programadas para ' + esc(st.fecha) + '.</div>'; pintarMapa(rutas, col); return; }
    const tecOpts = (sel) => [R().SIN, ...st.datos.tecnicos.map(R().nombreTec)].map((n) => `<option ${n === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
    L.innerHTML = tecs.map((t) => {
      const r = rutas[t], conG = r.paradas.filter((p) => R().gps(p)), sinG = r.paradas.filter((p) => !R().gps(p));
      const fila = (p, i) => `<tr data-pid="${p.id}"><td><b style="color:${col[t]}">${p.n}</b></td>
          <td>${edita() ? `<input class="inp-web ru-h" data-h="${p.id}" value="${esc(p.hora)}" placeholder="hh:mm" style="width:68px">` : esc(p.hora)}</td>
          <td>${esc(p.cliente)}<br><small style="color:#566573">${esc(p.serie)} · ${esc(p.tipo)}</small></td>
          <td>${esc([p.ciudad, p.zona, p.ciudadela].filter(Boolean).join(' · '))}</td>
          <td>${p.km == null ? '' : p.km + ' km'}${p.min == null ? '' : '<br><small>≈ ' + p.min + ' min</small>'}</td>
          <td>${edita() ? `<select class="inp-web" data-t="${p.id}" style="width:150px">${tecOpts(p.tecnico)}</select>` : esc(p.tecnico)}</td>
          ${edita() ? `<td style="white-space:nowrap"><button class="btn-web mini sec" data-up="${t}|${i}" ${i ? '' : 'disabled'}>▲</button><button class="btn-web mini sec" data-dn="${t}|${i}" ${i < r.paradas.length - 1 ? '' : 'disabled'}>▼</button></td>` : ''}</tr>`;
      return `<div class="card ru-tec" style="border-left:5px solid ${col[t]};border-radius:0">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><b>${esc(t)}</b>
          <span style="font-size:12px;color:#566573">${r.paradas.length} visita(s) · ≈ ${r.km} km · ≈ ${r.min} min · ${r.sugerido ? 'orden sugerido' : 'orden guardado'}</span>
          <span style="margin-left:auto;display:flex;gap:4px;flex-wrap:wrap">
          ${edita() ? `<button class="btn-web mini sec" data-sug="${esc(t)}">⚡ Ordenar sugerido</button>` : ''}
          ${t !== R().SIN ? `<button class="btn-web mini sec" data-wa="${esc(t)}">📲 WhatsApp</button>` : ''}
          ${R().enlaceMapa(r.paradas, st.base) ? `<a class="btn-web mini sec" target="_blank" rel="noopener" href="${R().enlaceMapa(r.paradas, st.base)}">🧭 Google Maps</a>` : ''}</span></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Hora</th><th>Cliente · serie</th><th>Ciudad · zona · ciudadela</th><th>Tramo</th><th>Técnico</th>${edita() ? '<th></th>' : ''}</tr></thead>
        <tbody>${conG.map((p) => fila(p, r.paradas.indexOf(p))).join('')}
        ${sinG.length ? `<tr><td colspan="7" style="background:#FEF5E7;font-size:12px;font-weight:700">Sin GPS (${sinG.length}) — por ciudad / zona / ciudadela</td></tr>` + sinG.map((p) => fila(p, r.paradas.indexOf(p))).join('') : ''}</tbody></table></div></div>`;
    }).join('') + (edita() ? `<div style="display:flex;gap:8px;justify-content:flex-end;align-items:center"><span id="ruPend" style="font-size:12px;color:#B9770E"></span>
        <button class="btn-web prim" id="ruGuardar">💾 Guardar cambios</button></div>` : '');
    L.querySelectorAll('[data-t]').forEach((s) => s.onchange = () => { marcar(s.dataset.t, { tecnico: s.value }); pintar(); });
    L.querySelectorAll('[data-h]').forEach((s) => s.onchange = () => {
      const v = s.value.trim();
      if (v && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(v)) { U().toast('Hora no válida (hh:mm)'); s.value = (paradasVivas().find((p) => p.id === s.dataset.h) || {}).hora || ''; return; }
      marcar(s.dataset.h, { hora: v }); actualizarPend(); });
    L.querySelectorAll('[data-sug]').forEach((b) => b.onclick = () => sugerir(b.dataset.sug));
    L.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => mover(b.dataset.up, -1));
    L.querySelectorAll('[data-dn]').forEach((b) => b.onclick = () => mover(b.dataset.dn, 1));
    L.querySelectorAll('[data-wa]').forEach((b) => b.onclick = () => whatsapp(b.dataset.wa));
    if (U().$id('ruGuardar')) U().$id('ruGuardar').onclick = guardar;
    actualizarPend();
    pintarMapa(rutas, col);
  }
  function marcar(id, cambio) { st.cambios[id] = Object.assign(st.cambios[id] || {}, cambio); }
  function actualizarPend() { const n = Object.keys(st.cambios).length, e = U().$id('ruPend'); if (e) e.textContent = n ? n + ' visita(s) con cambios sin guardar' : ''; }
  function fijarOrden(t, lista) { lista.forEach((p, i) => marcar(p.id, { orden_ruta: i + 1 })); }
  function sugerir(t) {
    const ps = paradasVivas().filter((p) => p.tecnico === t);
    fijarOrden(t, R().ordenar(ps, st.base, false).lista); pintar();
  }
  function mover(k, d) {
    const [t, i0] = k.split('|'), i = +i0, l = st._rutas[t].paradas.slice();
    const j = i + d; if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]]; fijarOrden(t, l); pintar();
  }
  async function guardar() {
    const ids = Object.keys(st.cambios); if (!ids.length) { U().toast('Sin cambios'); return; }
    const btn = U().$id('ruGuardar'); btn.disabled = true;
    try {
      for (const id of ids) {
        const c = st.cambios[id], row = { actualizado: new Date().toISOString() };
        if ('tecnico' in c) row.tecnico_asignado = c.tecnico === R().SIN ? '' : c.tecnico;
        if ('hora' in c) row.hora = c.hora;
        if ('orden_ruta' in c) row.orden_ruta = c.orden_ruta;
        await API.update('visitas_programadas', id, row);
      }
      U().toast('✅ ' + ids.length + ' visita(s) actualizadas'); st.cambios = {}; cargar();
    } catch (e) { btn.disabled = false; U().toast('❌ ' + e.message); }
  }
  async function whatsapp(t) {
    const r = st._rutas[t]; if (!r) return;
    const tec = st.datos.tecnicos.find((x) => R().nombreTec(x) === t);
    const num = R().numWA(tec && tec.telefono);
    window.open('https://wa.me/' + num + '?text=' + encodeURIComponent(R().mensaje(t, st.fecha, r, st.base)), '_blank');
  }

  async function pintarMapa(rutas, col) {
    const div = U().$id('ruMapa'); if (!div) return;
    const ok = await cargarLeaflet();
    if (!ok || !window.L) { div.innerHTML = '<p style="padding:10px">No se pudo cargar el mapa (sin internet).</p>'; return; }
    if (!st.mapa || !document.body.contains(st.mapa.getContainer())) {
      st.mapa = L.map(div).setView(st.base ? [st.base.lat, st.base.lng] : [-2.17, -79.92], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(st.mapa);
      st.mapa.on('click', (e) => { if (st.fijar) guardarBase(e.latlng.lat, e.latlng.lng); });
    }
    if (st.capa) st.capa.remove();
    st.capa = L.layerGroup().addTo(st.mapa);
    const pts = [];
    if (st.base) { L.marker([st.base.lat, st.base.lng], { title: st.base.nombre }).addTo(st.capa).bindPopup('📍 ' + esc(st.base.nombre)); pts.push([st.base.lat, st.base.lng]); }
    Object.keys(rutas).forEach((t) => {
      const lin = st.base ? [[st.base.lat, st.base.lng]] : [];
      rutas[t].paradas.forEach((p) => {
        const g = R().gps(p); if (!g) return;
        lin.push([g.lat, g.lng]); pts.push([g.lat, g.lng]);
        L.marker([g.lat, g.lng], { icon: L.divIcon({ className: 'ru-pin', html: `<span style="background:${col[t]}">${p.n}</span>`, iconSize: [26, 26] }) })
          .addTo(st.capa).bindPopup(`<b>${p.n}. ${esc(p.cliente)}</b><br>${esc(p.serie)} · ${esc(p.hora)}<br>${esc(t)}<br><a target="_blank" rel="noopener" href="${R().comoLlegar(g)}">🧭 Cómo llegar</a>`);
      });
      if (lin.length > 1) L.polyline(lin, { color: col[t], weight: 3, opacity: .8 }).addTo(st.capa);
    });
    if (pts.length > 1) st.mapa.fitBounds(pts, { padding: [30, 30] }); else if (pts.length) st.mapa.setView(pts[0], 13);
    setTimeout(() => st.mapa && st.mapa.invalidateSize(), 100);
  }

  function dlgBase() {
    U().modal(`<h3>📍 Punto de partida de las rutas</h3>
      <p style="font-size:13px">Oficina PROSOL u otro punto. Elija una forma:</p>
      <label style="font-size:12px;font-weight:700">Nombre</label><input class="inp-web" id="pbN" value="${esc((st.base && st.base.nombre) || 'Oficina PROSOL')}">
      <div class="grid2"><div><label style="font-size:12px;font-weight:700">Latitud</label><input class="inp-web" id="pbLa" value="${st.base ? st.base.lat : ''}"></div>
      <div><label style="font-size:12px;font-weight:700">Longitud</label><input class="inp-web" id="pbLo" value="${st.base ? st.base.lng : ''}"></div></div>
      <div id="pbE" style="color:#C0392B;font-size:13px;min-height:18px"></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;margin-top:6px">
        <button class="btn-web sec" id="pbMapa">🖱 Marcar con clic en el mapa</button><button class="btn-web sec" id="pbYo">📡 Usar mi ubicación</button>
        <button class="btn-web sec" id="pbX">Cerrar</button><button class="btn-web prim" id="pbOk">💾 Guardar</button></div>`);
    U().$id('pbX').onclick = U().cerrarModal;
    U().$id('pbMapa').onclick = () => { st.fijar = true; st._nomBase = U().$id('pbN').value.trim(); U().cerrarModal(); U().toast('Haga clic en el mapa sobre el punto de partida'); };
    U().$id('pbYo').onclick = () => {
      if (!navigator.geolocation) { U().$id('pbE').textContent = 'Este navegador no da la ubicación.'; return; }
      navigator.geolocation.getCurrentPosition((p) => { U().$id('pbLa').value = p.coords.latitude.toFixed(6); U().$id('pbLo').value = p.coords.longitude.toFixed(6); },
        () => { U().$id('pbE').textContent = 'No se pudo obtener la ubicación (permiso denegado).'; }, { enableHighAccuracy: true, timeout: 15000 });
    };
    U().$id('pbOk').onclick = async () => {
      const la = parseFloat(U().$id('pbLa').value.replace(',', '.')), lo = parseFloat(U().$id('pbLo').value.replace(',', '.'));
      if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) { U().$id('pbE').textContent = 'Coordenadas no válidas.'; return; }
      st._nomBase = U().$id('pbN').value.trim();
      if (await guardarBase(la, lo)) U().cerrarModal();
    };
  }
  async function guardarBase(la, lo) {
    st.fijar = false;
    try { await API.rpc('config_ruta_base_guardar', { p_lat: la, p_lng: lo, p_nombre: st._nomBase || 'Oficina PROSOL' }); U().toast('✅ Punto de partida guardado'); cargar(); return true; }
    catch (e) { U().toast('❌ ' + e.message); return false; }
  }
  window.PROSOL_RUTEO_WEB = { estado: () => st };
})();
