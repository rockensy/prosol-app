/* PROSOL · lib/ruteo_core.js (v4.14) — F2 Ruteo de técnicos: lógica común de la web (🗺 Ruteo) y el celular (🧭 Mi ruta).
   Igual que data/ruteo.py del escritorio: punto de partida (RUTA_BASE), orden guardado (orden_ruta) o sugerido (siempre a la
   visita más cercana), km en línea recta, minutos estimados (km × 1,3 a 30 km/h), sin GPS al final por ciudad/zona/ciudadela,
   enlace de Google Maps y texto de WhatsApp. Módulo fuera del IIFE base. */
(() => {
  const FACTOR_VIA = 1.3, VEL_KMH = 30, SIN = '— sin asignar —';
  const PIE = 'Potenciado por ROCKENSY S.A. & MIG — Tec. Master Luis Martínez Ibáñez';
  const rad = (x) => x * Math.PI / 180;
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
    const pend = con.slice().sort((a, b) => String(a.hora || '99').localeCompare(String(b.hora || '99'))), res = [];
    let pos = origen || (pend[0] && gps(pend[0]));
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
  async function datosDia(fecha) {
    const [vis, cls, eqs, tecs, ubs, ruts] = await Promise.all([API.select('visitas_programadas', { fecha_programada: fecha }).catch(() => []),
      API.select('clientes').catch(() => []), API.select('equipos').catch(() => []), API.select('tecnicos').catch(() => []),
      window.PROSOL_UBIC ? PROSOL_UBIC.traer() : Promise.resolve([]), API.select('ruteros', { fecha }).catch(() => [])]);
    const C = {}, E = {}, ES = {}; cls.forEach((c) => { C[c.id] = c; }); eqs.forEach((e) => { E[e.id] = e; if (e.serie) ES[e.serie] = e; });
    const IX = window.PROSOL_UBIC ? PROSOL_UBIC.indices(ubs) : { E: {}, C: {}, P: [] };
    const ids = vis.map((v) => v.id);
    const evs = ids.length ? await API.select('ruta_eventos', { id_visita: 'in.(' + ids.join(',') + ')' }).catch(() => []) : [];
    const EV = {}; evs.sort((a, b) => String(a.momento).localeCompare(String(b.momento))).forEach((x) => { (EV[x.id_visita] = EV[x.id_visita] || []).push(x); });
    const ps = vis.filter((v) => String(v.estado || 'PROGRAMADA').toUpperCase() === 'PROGRAMADA').map((v) => {
      const c = C[v.id_cliente] || {}, e = E[v.id_equipo] || ES[v.serie] || {};
      return { id: v.id, id_escritorio: v.id_escritorio, hora: v.hora || '', orden_ruta: v.orden_ruta, tecnico: (v.tecnico_asignado || '').trim() || SIN,
        cliente: c.razon_social || '', serie: v.serie || '', tipo: v.tipo_mantenimiento || '', aprobacion: v.aprobacion || '',
        ciudad: c.ciudad || '', zona: c.zona || '', ciudadela: c.ciudadela_urb || '', direccion: e.ubicacion || c.direccion || '',
        contacto: v.contacto_cita || e.contacto || c.contacto || '', telefono: v.telefono_cita || e.contacto_tel || c.telefono || '',
        id_cliente: v.id_cliente || e.id_cliente || null, id_equipo: e.id || v.id_equipo || null,
        ...(() => { const m = window.PROSOL_UBIC ? PROSOL_UBIC.mejor(e.id ? e : null, IX, v.id_cliente || e.id_cliente) : (e.gps_lat != null ? { lat: e.gps_lat, lng: e.gps_lng, origen: 'GPS del equipo' } : null);
          return m ? { lat: m.lat, lng: m.lng, origen_gps: m.origen } : { lat: null, lng: null, origen_gps: '' }; })(),
        eventos: EV[v.id] || [] };
    });
    return { paradas: ps, tecnicos: tecs.filter((t) => String(t.estado || 'ACTIVO').toUpperCase() === 'ACTIVO'), partidas: IX.P, ruteros: ruts };
  }
  // origen: un punto para todos, o {técnico: punto} (cada rutero con su punto de partida)
  function rutas(paradas, origen, soloTec) {
    const por = {};
    paradas.forEach((p) => { if (!soloTec || p.tecnico === soloTec) (por[p.tecnico] = por[p.tecnico] || []).push(p); });
    const R = {};
    Object.keys(por).sort().forEach((t) => {
      const o0 = origen && !('lat' in origen) ? (origen[t] || origen._def || null) : origen;
      const o = ordenar(por[t], o0); R[t] = Object.assign(tramos(o.lista, o0), { sugerido: o.sugerido, origen: o0 });
    });
    return R;
  }
  // último toque de seguimiento de una parada y si va atrasada (sin «Llegué» pasada su hora, solo hoy)
  const EVT = { EN_CAMINO: '🚗 En camino', LLEGUE: '📍 Llegó', TERMINE: '✅ Terminó' };
  function avance(p, hoy) {
    const u = (p.eventos || []).slice(-1)[0];
    const llego = (p.eventos || []).some((x) => x.evento === 'LLEGUE' || x.evento === 'TERMINE');
    const ahora = new Date(), hh = String(ahora.getHours()).padStart(2, '0') + ':' + String(ahora.getMinutes()).padStart(2, '0');
    const atrasada = !!hoy && !llego && /^\d{1,2}:\d{2}$/.test(p.hora || '') && (p.hora.padStart(5, '0') < hh);
    return { ultimo: u ? u.evento : '', texto: u ? EVT[u.evento] + ' ' + String(u.momento || '').slice(11, 16) : 'Pendiente', atrasada,
      color: u ? ({ EN_CAMINO: '#2471A3', LLEGUE: '#E67E22', TERMINE: '#1E8449' })[u.evento] : '#95A5A6' };
  }
  const nombreTec = (t) => ((t.nombres || '') + ' ' + (t.apellidos || '')).trim();
  window.PROSOL_RUTA = { km, minutos, gps, ordenar, tramos, enlaceMapa, comoLlegar, waze, mensaje, numWA, base, datosDia, rutas, nombreTec, avance, EVT, SIN, FACTOR_VIA, VEL_KMH };
})();
