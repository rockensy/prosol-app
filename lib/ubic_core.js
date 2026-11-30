/* PROSOL · lib/ubic_core.js (v4.15) — U2/U4/U6a: ubicaciones (aprobado por Luis 29/11 15:45 y 15:57).
   · leer(texto): coordenadas desde un enlace de Google Maps (largo o corto), Waze u OpenStreetMap, «geo:», coordenadas
     sueltas o un Plus Code (R4M4+W9J). Los enlaces cortos los resuelve la función de la nube «resolver_mapa».
   · Plus Codes: se convierten en el propio equipo (sin internet), cerca de Guayaquil si el código es corto.
   · buscarDireccion(): ubicación aproximada por dirección en OpenStreetMap (gratis; queda «por confirmar»).
   · Base adicional (tabla ubicaciones): guardar / traer; prioridad para el ruteo: GPS del equipo → ubicación del equipo →
     ubicación del cliente (solo confirmadas).
   · dialogo(): ventana común «📍 Ubicación» (pegar enlace, clic en el mapa, usar mi ubicación, buscar por dirección).
   · nav(): selector de navegación (Google Maps, Waze, Organic Maps o elegir app) que el equipo recuerda.
   Módulo fuera del IIFE base. */
(() => {
  const ALF = '23456789CFGHJMPQRVWX';
  const REF = { lat: -2.17, lng: -79.92 };          // Guayaquil: referencia para Plus Codes cortos
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ok = (la, lo) => isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0);
  const par = (la, lo) => (ok(+la, +lo) ? { lat: +(+la).toFixed(7), lng: +(+lo).toFixed(7) } : null);

  // ── Plus Codes (Open Location Code) ─────────────────────────────
  const RES = [20, 1, 0.05, 0.0025, 0.000125];
  function pcCodificar(lat, lng) {
    let la = Math.min(Math.max(lat, -90), 90 - 1e-9) + 90, lo = ((lng + 180) % 360 + 360) % 360, c = '';
    for (let i = 0; i < 5; i++) {
      const dl = Math.floor(la / RES[i]), dg = Math.floor(lo / RES[i]);
      la -= dl * RES[i]; lo -= dg * RES[i]; c += ALF[dl] + ALF[dg]; if (i === 3) c += '+';
    }
    return c;
  }
  function pcDecodificar(code) {
    const c = code.replace('+', '').replace(/0+$/, '').toUpperCase();
    let la = -90, lo = -180, r = 20;
    const pares = Math.min(Math.floor(c.length / 2), 5);
    for (let i = 0; i < pares; i++) { r = RES[i]; la += ALF.indexOf(c[2 * i]) * r; lo += ALF.indexOf(c[2 * i + 1]) * r; }
    let rl = r, rg = r;
    if (c.length > 10) { for (let i = 10; i < c.length; i++) { const d = ALF.indexOf(c[i]); rl /= 5; rg /= 4; la += Math.floor(d / 4) * rl; lo += (d % 4) * rg; } }
    return { lat: la + rl / 2, lng: lo + rg / 2 };
  }
  function pcLeer(code, ref) {
    code = String(code || '').toUpperCase().trim();
    const re = new RegExp('^([' + ALF + ']{2,8})\\+([' + ALF + ']{0,3})$');
    const m = code.match(re); if (!m) return null;
    if (m[1].length === 8) return pcDecodificar(code);
    if (m[1].length % 2) return null;
    ref = ref || REF;
    const pad = 8 - m[1].length, res = Math.pow(20, 2 - pad / 2), mitad = res / 2;
    const full = pcCodificar(ref.lat, ref.lng).slice(0, pad) + code;
    const p = pcDecodificar(full);
    if (ref.lat + mitad < p.lat && p.lat - res >= -90) p.lat -= res; else if (ref.lat - mitad > p.lat && p.lat + res <= 90) p.lat += res;
    if (ref.lng + mitad < p.lng) p.lng -= res; else if (ref.lng - mitad > p.lng) p.lng += res;
    return p;
  }

  // ── leer cualquier texto / enlace ───────────────────────────────
  const N = '(-?\\d{1,3}\\.\\d+)';
  function leerTexto(t) {
    let s = String(t || '').trim(); if (!s) return null;
    try { s = decodeURIComponent(s.replace(/\+/g, '%2B')); } catch (e) {}
    const pruebas = [
      new RegExp('!3d' + N + '!4d' + N),                                    // Google: lugar exacto
      new RegExp('[?&](?:q|query|ll|destination|daddr|center|sll)=(?:loc:)?' + N + '\\s*,\\s*' + N),
      new RegExp('[?&]to=ll\\.' + N + '\\s*(?:,|%2C)\\s*' + N),             // Waze
      new RegExp('mlat=' + N + '&mlon=' + N),                               // OpenStreetMap
      new RegExp('#map=\\d+/' + N + '/' + N),                               // OpenStreetMap
      new RegExp('@' + N + ',' + N),                                        // Google: centro del mapa
      new RegExp('^geo:' + N + ',' + N),
      new RegExp('^' + N + '\\s*[,; ]\\s*' + N + '$')];                      // coordenadas sueltas
    for (const re of pruebas) { const m = s.match(re); if (m && par(m[1], m[2])) return Object.assign(par(m[1], m[2]), { fuente: /^-?\d/.test(s) ? 'MANUAL' : 'ENLACE' }); }
    const pc = s.match(new RegExp('([' + ALF + ']{4,8}\\+[' + ALF + ']{0,3})', 'i'));
    if (pc) { const p = pcLeer(pc[1]); if (p) return Object.assign(par(p.lat, p.lng), { fuente: 'PLUSCODE' }); }
    return null;
  }
  const esCorto = (s) => /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|waze\.com\/ul\/|www\.waze\.com\/ul\/)/i.test(String(s || '').trim());
  async function leer(texto) {
    const d = leerTexto(texto); if (d) return d;
    if (/^https?:\/\//i.test(String(texto || '').trim())) {
      const r = await API.fn('resolver_mapa', { url: String(texto).trim() });
      const d2 = leerTexto(r.url || ''); if (d2) return Object.assign(d2, { fuente: 'ENLACE' });
      throw new Error('El enlace no trae coordenadas. En Google Maps use «Compartir» › «Copiar enlace» sobre el punto marcado.');
    }
    throw new Error('No se reconoce la ubicación. Pegue un enlace de Google Maps, Waze u OpenStreetMap, coordenadas o un Plus Code.');
  }

  // ── OpenStreetMap: ubicación aproximada por dirección (gratis, 1 consulta por segundo) ──
  let ultOSM = 0;
  async function buscarDireccion(texto) {
    const q = String(texto || '').trim(); if (q.length < 4) return null;
    const espera = 1100 - (Date.now() - ultOSM); if (espera > 0) await new Promise((r) => setTimeout(r, espera));
    ultOSM = Date.now();
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ec&limit=1&accept-language=es&q=' + encodeURIComponent(q));
    if (!r.ok) throw new Error('OpenStreetMap no respondió (' + r.status + ')');
    const j = await r.json(); if (!j || !j[0]) return null;
    return { lat: +(+j[0].lat).toFixed(7), lng: +(+j[0].lon).toFixed(7), fuente: 'OSM', direccion: j[0].display_name || q };
  }

  // ── base adicional ──────────────────────────────────────────────
  async function traer(filtro) { return (await API.select('ubicaciones', filtro || {}).catch(() => [])).filter((u) => u.estado !== 'ARCHIVADA'); }
  async function guardar(tipo, refId, d, extra) {
    const row = Object.assign({ tipo, lat: d.lat, lng: d.lng, fuente: d.fuente || 'MANUAL', estado: d.estado || (d.fuente === 'OSM' ? 'POR_CONFIRMAR' : 'CONFIRMADA'),
      direccion: d.direccion || null }, extra || {});
    if (tipo === 'PARTIDA') {
      const ya = (await API.select('ubicaciones', { tipo: 'PARTIDA' }).catch(() => [])).find((u) => String(u.nombre || '').toUpperCase() === String(row.nombre || '').toUpperCase());
      return ya ? API.update('ubicaciones', ya.id, row) : API.insert('ubicaciones', row);
    }
    row.ref_id = refId;
    const ya = (await API.select('ubicaciones', { tipo, ref_id: refId }).catch(() => []))[0];
    return ya ? API.update('ubicaciones', ya.id, row) : API.insert('ubicaciones', row);
  }
  // mapa de prioridad para el ruteo: {equipoId: {lat,lng,fuente}}, {clienteId: …}
  function indices(ubs) {
    const E = {}, C = {}, P = [], EA = {}, CA = {};
    (ubs || []).forEach((u) => {
      if (u.estado === 'POR_CONFIRMAR' && u.ref_id) { if (u.tipo === 'EQUIPO') EA[u.ref_id] = u; else if (u.tipo === 'CLIENTE') CA[u.ref_id] = u; return; }   // v4.17 · D3
      if (u.estado !== 'CONFIRMADA') return;
      if (u.tipo === 'EQUIPO' && u.ref_id) E[u.ref_id] = u; else if (u.tipo === 'CLIENTE' && u.ref_id) C[u.ref_id] = u; else if (u.tipo === 'PARTIDA') P.push(u);
    });
    return { E, C, EA, CA, P: P.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre))) };
  }
  function mejor(equipo, idx, idCliente) {
    // v4.18 · C1: la ubicación del equipo puesta o corregida por una persona manda sobre el GPS guardado del equipo
    const ue = equipo && idx.E[equipo.id]; if (ue) return { lat: ue.lat, lng: ue.lng, origen: 'Ubicación del equipo (' + ue.fuente + ')' };
    const g = equipo && ok(+equipo.gps_lat, +equipo.gps_lng) ? { lat: +equipo.gps_lat, lng: +equipo.gps_lng, origen: 'GPS del equipo' } : null;
    if (g) return g;
    const uc = idCliente && idx.C[idCliente]; if (uc) return { lat: uc.lat, lng: uc.lng, origen: 'Ubicación del cliente (' + uc.fuente + ')' };
    // v4.17 · D3: sin ubicación confirmada, la aproximada (por confirmar) entra a la ruta marcada «aprox.»
    const ae = equipo && idx.EA && idx.EA[equipo.id], ac = idCliente && idx.CA && idx.CA[idCliente], a = ae || ac;
    if (a) return { lat: a.lat, lng: a.lng, origen: 'Aproximada, por confirmar (' + (ae ? 'equipo' : 'cliente') + ')', aprox: true };
    return null;
  }

  // ── navegación ──────────────────────────────────────────────────
  const NAVS = { GOOGLE: 'Google Maps', WAZE: 'Waze', ORGANIC: 'Organic Maps (sin internet)', GEO: 'Elegir app al tocar' };
  const navActual = () => { try { return localStorage.getItem('prosol_nav') || 'GOOGLE'; } catch (e) { return 'GOOGLE'; } };
  const navFijar = (k) => { try { localStorage.setItem('prosol_nav', k); } catch (e) {} };
  function navUrl(g, nombre, k) {
    const la = g.lat.toFixed(6), lo = g.lng.toFixed(6), n = encodeURIComponent(nombre || 'Destino');
    switch (k || navActual()) {
      case 'WAZE': return 'https://waze.com/ul?ll=' + la + ',' + lo + '&navigate=yes';
      case 'ORGANIC': return 'om://map?ll=' + la + ',' + lo + '&n=' + n + '&v=1';
      case 'GEO': return 'geo:' + la + ',' + lo + '?q=' + la + ',' + lo + '(' + n + ')';
      default: return 'https://www.google.com/maps/dir/?api=1&destination=' + la + ',' + lo;
    }
  }

  // ── ventana «📍 Ubicación» (web PC, celular-admin y celular de campo) ──────────
  // opc: {titulo, actual:{lat,lng,origen}, direccion, conMapa:true, tipos:[{k,t}]}  → Promise<{lat,lng,fuente,direccion,tipo}|null>
  function dialogo(opc) {
    opc = opc || {};
    return new Promise((fin) => {
      const f = document.createElement('div'); f.className = 'ub-fondo';
      f.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10050;display:flex;align-items:center;justify-content:center;padding:10px';
      const tipos = opc.tipos || [];
      f.innerHTML = `<div style="background:#fff;border-radius:14px;max-width:560px;width:100%;max-height:94vh;overflow:auto;padding:14px;font-size:14px;color:#1C2733">
        <b style="font-size:16px">📍 ${esc(opc.titulo || 'Ubicación')}</b>
        ${opc.dirTxt ? `<p style="margin:6px 0 2px;font-size:15px;font-weight:700;color:#1C2733">🏠 ${esc(opc.dirTxt)}</p><p style="margin:0;font-size:11px;color:#566573">Dirección de la visita (programación)</p>` : ''}
        ${opc.actual ? `<p style="margin:6px 0;font-size:13px;color:#566573">Actual: ${opc.actual.lat.toFixed(6)}, ${opc.actual.lng.toFixed(6)} · ${esc(opc.actual.origen || '')}</p>` : '<p style="margin:6px 0;font-size:13px;color:#B9770E">Sin ubicación registrada.</p>'}
        ${tipos.length > 1 ? `<label style="font-size:12px;font-weight:700">Guardar como ubicación de</label><select id="ubTipo" style="width:100%;padding:8px;margin-bottom:6px">${tipos.map((x) => `<option value="${x.k}">${esc(x.t)}</option>`).join('')}</select>` : ''}
        <label style="font-size:12px;font-weight:700">Enlace de Google Maps, Waze u OpenStreetMap, coordenadas o Plus Code</label>
        <div style="display:flex;gap:6px"><input id="ubTxt" style="flex:1;padding:9px;border:1px solid #ccc;border-radius:8px" placeholder="https://maps.app.goo.gl/…  ·  -2.16, -79.89  ·  R4M4+W9J">
        <button id="ubLeer" style="padding:8px 12px;border:0;border-radius:8px;background:#1C2733;color:#fff">Leer</button></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
          <button id="ubYo" style="padding:8px 10px;border:1px solid #ccc;border-radius:8px;background:#fff">📡 Usar mi ubicación</button>
          ${opc.direccion ? `<button id="ubOsm" style="padding:8px 10px;border:1px solid #ccc;border-radius:8px;background:#fff">🔎 Buscar la dirección (aprox.)</button>` : ''}
          ${opc.actual ? `<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${opc.actual.lat},${opc.actual.lng}" style="padding:8px 10px;border:1px solid #ccc;border-radius:8px;text-decoration:none;color:#1C2733">🗺 Ver en Google Maps</a>` : ''}</div>
        ${opc.conMapa !== false ? '<div id="ubMapa" style="height:240px;border:1px solid #ddd;border-radius:10px;margin-top:8px"></div><p style="font-size:11px;color:#888;margin:2px 0">Clic en el mapa o arrastre el pin para ajustar. © OpenStreetMap</p>' : ''}
        <p id="ubRes" style="font-size:13px;margin:6px 0;min-height:18px"></p><p id="ubErr" style="color:#C0392B;font-size:13px;margin:0;min-height:16px"></p>
        <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px"><button id="ubX" style="padding:9px 14px;border:0;border-radius:8px;background:#eee">Cancelar</button>
        <button id="ubOk" style="padding:9px 14px;border:0;border-radius:8px;background:#F5A623;color:#1C2733;font-weight:700">💾 Guardar ubicación</button></div></div>`;
      document.body.appendChild(f);
      const $ = (id) => f.querySelector('#' + id);
      let sel = null, mapa = null, pin = null;
      const mostrar = (d) => {
        sel = d; $('ubErr').textContent = '';
        $('ubRes').innerHTML = `✔ ${d.lat.toFixed(6)}, ${d.lng.toFixed(6)} · ${esc(d.fuente)}${d.fuente === 'OSM' ? ' · <b style="color:#B9770E">aproximada: quedará «por confirmar» hasta que la ajuste en el mapa</b>' : ''}${d.direccion ? '<br><small>' + esc(d.direccion) + '</small>' : ''}`;
        if (mapa && window.L) { if (!pin) { pin = L.marker([d.lat, d.lng], { draggable: true }).addTo(mapa); pin.on('dragend', (e) => mostrar({ lat: +e.target.getLatLng().lat.toFixed(7), lng: +e.target.getLatLng().lng.toFixed(7), fuente: 'CLIC' })); } else pin.setLatLng([d.lat, d.lng]); mapa.setView([d.lat, d.lng], 16); }
      };
      const err = (m) => { $('ubErr').textContent = m; };
      $('ubLeer').onclick = async () => { $('ubLeer').disabled = true; try { mostrar(await leer($('ubTxt').value)); } catch (e) { err(e.message); } $('ubLeer').disabled = false; };
      $('ubTxt').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('ubLeer').click(); });
      $('ubYo').onclick = () => {
        if (!navigator.geolocation) { err('Este equipo no da la ubicación.'); return; }
        $('ubRes').textContent = 'Obteniendo ubicación…';
        navigator.geolocation.getCurrentPosition((p) => mostrar({ lat: +p.coords.latitude.toFixed(7), lng: +p.coords.longitude.toFixed(7), fuente: 'CELULAR' }),
          () => { $('ubRes').textContent = ''; err('No se pudo obtener la ubicación (permiso o señal).'); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });   // v4.16: acepta una posición de hasta 10 s (con el mapa de Mi ruta siguiendo el GPS)
      };
      if ($('ubOsm')) $('ubOsm').onclick = async () => { $('ubRes').textContent = 'Buscando en OpenStreetMap…';
        try { const d = await buscarDireccion(opc.direccion); if (d) mostrar(d); else { $('ubRes').textContent = ''; err('OpenStreetMap no encontró esa dirección.'); } } catch (e) { $('ubRes').textContent = ''; err(e.message); } };
      const cerrar = (v) => { f.remove(); fin(v); };
      $('ubX').onclick = () => cerrar(null);
      $('ubOk').onclick = () => { if (!sel) { err('Primero lea un enlace, use su ubicación o marque en el mapa.'); return; } cerrar(Object.assign({}, sel, { tipo: $('ubTipo') ? $('ubTipo').value : (tipos[0] && tipos[0].k) })); };
      if (opc.conMapa !== false && window.PROSOL_MAPA) PROSOL_MAPA.cargar().then((okL) => {
        if (!okL || !$('ubMapa')) return;
        const c = opc.actual || REF;
        mapa = L.map($('ubMapa')).setView([c.lat, c.lng], opc.actual ? 16 : 12); PROSOL_MAPA.capa(mapa);
        if (opc.actual) L.circleMarker([opc.actual.lat, opc.actual.lng], { radius: 6, color: '#888' }).addTo(mapa);
        mapa.on('click', (e) => mostrar({ lat: +e.latlng.lat.toFixed(7), lng: +e.latlng.lng.toFixed(7), fuente: 'CLIC' }));
        setTimeout(() => mapa.invalidateSize(), 120);
      });
    });
  }

  window.PROSOL_UBIC = { leer, leerTexto, esCorto, pcLeer, pcCodificar, pcDecodificar, buscarDireccion, traer, guardar, indices, mejor, NAVS, navActual, navFijar, navUrl, dialogo, ok };
  // carga perezosa de Leaflet + capa OpenStreetMap (compartido por ruteo, ubicaciones y celular)
  window.PROSOL_MAPA = {
    cargar() {
      if (window.L && window.L.map) return Promise.resolve(true);
      return new Promise((r) => {
        if (!document.getElementById('leafletCss')) { const l = document.createElement('link'); l.id = 'leafletCss'; l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l); }
        const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = () => r(true); s.onerror = () => r(false); document.head.appendChild(s);
      });
    },
    capa(m) { return L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m); }
  };
})();
