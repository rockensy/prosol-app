/* PROSOL web PC y celular-admin · lib/web_ubicaciones.js (v4.15) — U4/U5/U6a: «📍 Ubicaciones».
   · Pendientes: visitas de los próximos 15 días sin ubicación (ni GPS del equipo, ni del equipo, ni del cliente).
   · Por confirmar: sugeridas por dirección (OpenStreetMap) que alguien debe revisar en el mapa.
   · Clientes y equipos sin ubicación (todos), con búsqueda.
   · Puntos de partida (U1a).
   Acciones: 📍 Ubicar (enlace, clic, mi ubicación, dirección), 🔎 Sugerir por dirección (1 por segundo, gratis), ✅ Confirmar,
   🗑 Archivar. Además «📍 Ubicación» en las fichas de clientes y equipos (lib/web_maestros.js). Módulo fuera del IIFE base. */
(() => {
  const V = window.PROSOL_WEB_VISTAS = window.PROSOL_WEB_VISTAS || {};
  const U = () => PROSOL_WEB.util;
  const UB = () => window.PROSOL_UBIC;
  const esc = (s) => U().ESC(s);
  const pad = (x) => String(x).padStart(2, '0');
  const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const rol = () => { try { const s = API.sesionNube && API.sesionNube(); return String((s && s.rol) || (window._prosolSesion || {}).perfil || '').toUpperCase(); } catch (e) { return ''; } };
  const puede = () => ['ADMIN', 'OPERADOR', 'VENDEDOR', 'TECNICO'].includes(rol()) && !(window.PROSOL_PERFIL && PROSOL_PERFIL.esOperador());   // v4.21: OPERADOR (oficina) solo consulta
  let st = { tab: 'pend', q: '' };

  async function datos() {
    const [cls, eqs, ubs, vis] = await Promise.all([API.select('clientes').catch(() => []), API.select('equipos').catch(() => []),
      API.select('ubicaciones').catch(() => []), API.select('visitas_programadas', { fecha_programada: 'gte.' + dia(0) }).catch(() => [])]);
    const IX = UB().indices(ubs), PC = {};
    ubs.filter((u) => u.estado === 'POR_CONFIRMAR').forEach((u) => { PC[u.tipo + ':' + u.ref_id] = u; });
    const C = {}, E = {}, ES = {}; cls.forEach((c) => { C[c.id] = c; }); eqs.forEach((e) => { E[e.id] = e; if (e.serie) ES[e.serie] = e; });
    const tiene = (e, idc) => !!UB().mejor(e, IX, idc);
    const pend = vis.filter((v) => String(v.estado || 'PROGRAMADA').toUpperCase() === 'PROGRAMADA' && v.fecha_programada <= dia(15)).map((v) => ({ v, e: E[v.id_equipo] || ES[v.serie] || null, c: C[v.id_cliente] || null }))
      .filter((x) => !tiene(x.e, (x.c || {}).id || (x.e || {}).id_cliente)).sort((a, b) => String(a.v.fecha_programada + a.v.hora).localeCompare(String(b.v.fecha_programada + b.v.hora)));
    return { cls, eqs, ubs, IX, PC, C, E, pend, tiene };
  }

  V.ubicaciones = async () => {
    const main = U().$id('main');
    if (!API.hayNube()) { main.innerHTML = '<div class="card"><h2>📍 Ubicaciones</h2><p>☁ Sin conexión a la nube.</p></div>'; return; }
    main.innerHTML = `<div class="card" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><b>📍 Ubicaciones</b>
      ${[['pend', '⏳ Visitas sin ubicación'], ['conf', '❓ Por confirmar'], ['cli', '👥 Clientes sin ubicación'], ['eq', '⚙ Equipos sin ubicación'], ['part', '🏁 Puntos de partida']]
        .map(([k, t]) => `<button class="btn-web ${st.tab === k ? 'prim' : 'sec'}" data-ut="${k}">${t}</button>`).join('')}
      <button class="btn-web sec" id="ubRut" style="margin-left:auto">🗺 Ir a Ruteo</button></div><div class="card" id="ubC">Cargando…</div>`;
    main.querySelectorAll('[data-ut]').forEach((b) => b.onclick = () => { st.tab = b.dataset.ut; st.q = ''; V.ubicaciones(); });
    U().$id('ubRut').onclick = () => PROSOL_WEB.ir('ruteo');
    let d; try { d = await datos(); } catch (e) { U().$id('ubC').innerHTML = '❌ ' + esc(e.message); return; }
    st.d = d; pintar();
  };

  const dirCli = (c) => [c && c.direccion, c && c.ciudadela_urb, c && c.ciudad, 'Ecuador'].filter(Boolean).join(', ');
  function pintar() {
    const d = st.d, C = U().$id('ubC'); if (!C) return;
    const btnU = (tipo, id, extra) => puede() ? `<button class="btn-web mini sec" data-u="${tipo}|${id}" ${extra || ''}>📍 Ubicar</button>` : '';
    if (st.tab === 'pend') {
      C.innerHTML = `<p style="font-size:13px;margin:0 0 6px">${d.pend.length} visita(s) de los próximos 15 días sin ubicación. Al registrar la OT en el celular se ubican solas; aquí se pueden adelantar.</p>
        ${puede() && d.pend.length ? '<button class="btn-web sec" id="ubSug">🔎 Sugerir todas por dirección (OpenStreetMap, aprox.)</button> <span id="ubProg" style="font-size:12px;color:#566573"></span>' : ''}
        ${U().tabla(['Fecha', 'Hora', 'Cliente', 'Serie', 'Dirección', 'Técnico', ''], d.pend.map((x) => [esc(x.v.fecha_programada), esc(x.v.hora || ''), esc((x.c || {}).razon_social || ''),
          esc(x.v.serie || ''), esc(dirCli(x.c)), esc(x.v.tecnico_asignado || ''),
          (x.e ? btnU('EQUIPO', x.e.id) : '') + ' ' + (x.c ? btnU('CLIENTE', x.c.id) : '') + (d.PC['CLIENTE:' + (x.c || {}).id] ? ' <small style="color:#B9770E">sugerida</small>' : '')]))}`;
      if (U().$id('ubSug')) U().$id('ubSug').onclick = () => sugerirTodas(d.pend.filter((x) => x.c && !d.PC['CLIENTE:' + x.c.id]).map((x) => x.c));
    } else if (st.tab === 'conf') {
      const L = d.ubs.filter((u) => u.estado === 'POR_CONFIRMAR');
      C.innerHTML = L.length ? U().tabla(['Tipo', 'Nombre', 'Dirección buscada', 'Coordenadas', 'Fuente', ''], L.map((u) => [esc(u.tipo), esc(u.nombre || ''), esc(u.direccion || ''),
        `<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${u.lat},${u.lng}">${u.lat.toFixed(5)}, ${u.lng.toFixed(5)}</a>`, esc(u.fuente),
        puede() ? `<button class="btn-web mini sec" data-u="${u.tipo}|${u.ref_id}">📍 Ajustar</button> <button class="btn-web mini prim" data-ok="${u.id}">✅ Confirmar</button> <button class="btn-web mini sec" data-ar="${u.id}">🗑</button>` : ''])) : '<p>Nada por confirmar.</p>';
    } else if (st.tab === 'cli' || st.tab === 'eq') {
      const esC = st.tab === 'cli';
      const base = esC ? d.cls.filter((c) => (c.estado || 'ACTIVO') !== 'ARCHIVADO' && !d.IX.C[c.id]) : d.eqs.filter((e) => (e.estado || 'ACTIVO') !== 'ARCHIVADO' && !d.tiene(e, null));
      const q = st.q.toUpperCase(), L = base.filter((x) => !q || JSON.stringify(x).toUpperCase().includes(q)).slice(0, 300);
      C.innerHTML = `<input class="inp-web" id="ubQ" placeholder="Buscar…" value="${esc(st.q)}" style="max-width:320px"> <span style="font-size:12px;color:#566573">${base.length} sin ubicación (se muestran hasta 300)</span>
        ${U().tabla(esC ? ['Código', 'Cliente', 'Dirección', 'Zona', ''] : ['Serie', 'Cliente', 'Ubicación (texto)', ''],
          L.map((x) => esC ? [esc(x.id_escritorio || ''), esc(x.razon_social || ''), esc(dirCli(x)), esc(x.zona || ''), btnU('CLIENTE', x.id)]
            : [esc(x.serie || ''), esc((d.C[x.id_cliente] || {}).razon_social || ''), esc(x.ubicacion || ''), btnU('EQUIPO', x.id)]))}`;
      U().$id('ubQ').oninput = (e) => { st.q = e.target.value; clearTimeout(st._t); st._t = setTimeout(() => { pintar(); const i = U().$id('ubQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); };
    } else {
      const P = d.ubs.filter((u) => u.tipo === 'PARTIDA' && u.estado !== 'ARCHIVADA');
      C.innerHTML = `${puede() ? '<button class="btn-web prim" id="ubNP">➕ Nuevo punto de partida</button>' : ''}
        ${U().tabla(['Nombre', 'Coordenadas', 'Dirección', 'Cargado por', ''], P.map((u) => [esc(u.nombre), `<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${u.lat},${u.lng}">${u.lat.toFixed(6)}, ${u.lng.toFixed(6)}</a>`,
          esc(u.direccion || ''), esc(u.por || ''), puede() ? `<button class="btn-web mini sec" data-pe="${u.id}">📍 Mover</button> <button class="btn-web mini sec" data-ar="${u.id}">🗑</button>` : '']))}`;
      if (U().$id('ubNP')) U().$id('ubNP').onclick = () => partida(null);
      C.querySelectorAll('[data-pe]').forEach((b) => b.onclick = () => partida(P.find((u) => u.id === b.dataset.pe)));
    }
    C.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => { const [t, id] = b.dataset.u.split('|'); ubicar(t, id); });
    C.querySelectorAll('[data-ok]').forEach((b) => b.onclick = async () => { try { await API.update('ubicaciones', b.dataset.ok, { estado: 'CONFIRMADA' }); U().toast('✅ Confirmada'); V.ubicaciones(); } catch (e) { U().toast('❌ ' + e.message); } });
    C.querySelectorAll('[data-ar]').forEach((b) => b.onclick = async () => { if (!confirm('¿Archivar esta ubicación?')) return; try { await API.update('ubicaciones', b.dataset.ar, { estado: 'ARCHIVADA' }); V.ubicaciones(); } catch (e) { U().toast('❌ ' + e.message); } });
  }

  async function ubicar(tipo, id) {
    const d = st.d || await datos();
    const e = tipo === 'EQUIPO' ? d.E[id] : null, c = tipo === 'CLIENTE' ? d.C[id] : d.C[(e || {}).id_cliente];
    const act = tipo === 'EQUIPO' ? UB().mejor(e, d.IX, null) : (d.IX.C[id] ? { lat: d.IX.C[id].lat, lng: d.IX.C[id].lng, origen: d.IX.C[id].fuente } : (d.PC['CLIENTE:' + id] ? { lat: d.PC['CLIENTE:' + id].lat, lng: d.PC['CLIENTE:' + id].lng, origen: 'por confirmar' } : null));
    const r = await UB().dialogo({ titulo: tipo === 'EQUIPO' ? 'Equipo ' + (e || {}).serie : 'Cliente ' + (c || {}).razon_social, actual: act,
      direccion: tipo === 'EQUIPO' ? [(e || {}).ubicacion, dirCli(c)].filter(Boolean).join(', ') : dirCli(c) });
    if (!r) return;
    try { await UB().guardar(tipo, id, r); U().toast(r.fuente === 'OSM' ? '📍 Guardada «por confirmar»' : '✅ Ubicación guardada'); if (V.ubicaciones && U().$id('ubC')) V.ubicaciones(); return true; }
    catch (er) { U().toast('❌ ' + er.message); return false; }
  }
  async function partida(u) {
    const r = await UB().dialogo({ titulo: u ? 'Mover «' + u.nombre + '»' : 'Nuevo punto de partida', actual: u ? { lat: u.lat, lng: u.lng, origen: u.nombre } : null });
    if (!r) return;
    const nombre = u ? u.nombre : ((prompt('Nombre del punto de partida:', '') || '').trim());
    if (!nombre) return;
    try { await UB().guardar('PARTIDA', null, r, { nombre, ref_esc: nombre }); U().toast('✅ Punto de partida guardado'); V.ubicaciones(); } catch (e) { U().toast('❌ ' + e.message); }
  }
  async function sugerirTodas(cls) {
    const vistos = {}, L = cls.filter((c) => c && !vistos[c.id] && (vistos[c.id] = 1));
    let n = 0, h = 0; const p = U().$id('ubProg'), b = U().$id('ubSug'); if (b) b.disabled = true;
    for (const c of L) {
      n++; if (p) p.textContent = 'Buscando ' + n + ' de ' + L.length + '…';
      try { const r = await UB().buscarDireccion(dirCli(c)); if (r) { await UB().guardar('CLIENTE', c.id, Object.assign(r, { estado: 'POR_CONFIRMAR' })); h++; } } catch (e) { /* sigue */ }
    }
    U().toast('🔎 ' + h + ' de ' + L.length + ' sugeridas: revíselas en «❓ Por confirmar»'); st.tab = 'conf'; V.ubicaciones();
  }
  window.PROSOL_UBIC_WEB = { ubicar };
})();
