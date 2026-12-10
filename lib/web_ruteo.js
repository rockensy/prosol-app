/* PROSOL web PC y celular-admin · lib/web_ruteo.js (v4.15) — «🗺 Ruteo».
   v4.14 (F2 R1–R6): mapa OpenStreetMap del día, un color por técnico; orden sugerido; reasignar técnico/hora/orden;
   WhatsApp de la ruta.
   v4.15 (U1–U7, aprobado 29/11 15:45 y 15:57):
   · U1a cada rutero con su punto de partida (puntos guardados, «📍 Otro punto…» con enlace, clic o mi ubicación).
   · U1b rutero por técnico y fecha: borrador o publicado, quién lo armó, enlace de solo lectura (ruta.html) y WhatsApp.
   · U1d seguimiento: estado de cada parada (En camino / Llegó / Terminó) y atrasos, con colores en lista y mapa.
   · U3 reorganizar en la misma pantalla: arrastrar filas o «🖱 Marcar ruta en el mapa» (clic en los pines en orden).
   · U4/U5 visitas sin ubicación: «📍» para ubicar al cliente o al equipo (base adicional de ubicaciones).
   v4.16 (T1–T4, aprobado 29/11 17:19): trayectoria por calles desde la partida con km y minutos reales · pines numerados
   con la siguiente resaltada y las terminadas en verde · partida «📡 Mi ubicación» con el GPS real del momento y su
   precisión («🔄» para tomarla de nuevo) · «🧭 Navegar ruta completa» en Google Maps (por tramos de 10) y «➡ Siguiente».
   v4.17 (S1–S7, D1–D3, aprobado 29/11 18:24 y 18:29): pantalla que se ajusta al ancho (mapa ≈ 38 %, lista el resto,
   columnas compactas) · bajo cada visita sus 5 pasos (📅 🚚 📍 🔧 ✅) con hora · colores de estado (azul pendiente, verde
   finalizada, rojo no realizada / novedad) en fila y pin · la visita en atención sombreada en amarillo · panel
   «✅ Atendidas del día» · las dos ventanas se recorren con barras, rueda y arrastrando con el mouse · columna
   «Dirección · ciudad · zona» · «🔎 Ubicar por dirección» (OpenStreetMap, por confirmar) · aproximadas en la ruta.
   v4.18 (C1–C6, aprobado 29/11 19:23): «📍» en todas las visitas y pines que se arrastran en el mapa para corregir la
   ubicación · número de orden editable · «⚡ Ordenar sugerido» por calles (tiempos reales) y orden por calles por
   defecto · «Fin» de la ruta (última visita o regreso a un punto) · el orden y los cambios sin guardar se conservan al
   ubicar o corregir una visita.
   v4.19 (Luis 29/11 20:01–20:08): «✏️ Editar ruta» por técnico: los pines se arrastran (o «🎯 Colocar» y clic en el mapa)
   y su número se edita en la lista; se pueden repetir números mientras se intercambian (en rojo) y «✔ Confirmar
   cambios» graba juntas posiciones y números solo si no hay repetidos ni faltantes; «✖ Cancelar» deshace. Fuera de la
   edición los pines quedan fijos · pines encimados se separan para poder tomarlos · «🔄 Reiniciar» ubicaciones, orden
   y/o estados de avance marcados por error.
   Lógica común en lib/ruteo_core.js y lib/ubic_core.js. Módulo fuera del IIFE base. */
(() => {
  const V = window.PROSOL_WEB_VISTAS = window.PROSOL_WEB_VISTAS || {};
  const U = () => PROSOL_WEB.util;
  const R = () => window.PROSOL_RUTA;
  const UB = () => window.PROSOL_UBIC;
  const esc = (s) => U().ESC(s);
  const pad = (x) => String(x).padStart(2, '0');
  const HOY = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const rol = () => { try { const s = API.sesionNube && API.sesionNube(); return String((s && s.rol) || (window._prosolSesion || {}).perfil || '').toUpperCase(); } catch (e) { return ''; } };
  const usuario = () => { try { const s = API.sesionNube && API.sesionNube(); if (s && s.usuario) return s.usuario; } catch (e) {} return (window._prosolSesion || {}).usuario || 'web'; };
  const edita = () => ['ADMIN', 'OPERADOR'].includes(rol()) && !(API.esBodega && API.esBodega()) && !(window.PROSOL_PERFIL && PROSOL_PERFIL.esOperador());   // v4.21: OPERADOR (oficina) solo consulta
  const ubica = () => ['ADMIN', 'OPERADOR', 'VENDEDOR', 'TECNICO'].includes(rol()) && !(window.PROSOL_PERFIL && PROSOL_PERFIL.esOperador());
  const BASE_URL = () => location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  let st = { fecha: HOY(), tec: 'TODOS', datos: null, def: null, cambios: {}, partidas: {}, fines: {}, oc: {}, edit: null, estadoRut: {}, marcar: null, mapa: null, capa: null };

  V.ruteo = async () => {
    const main = U().$id('main');
    if (!API.hayNube()) { main.innerHTML = '<div class="card"><h2>🗺 Ruteo</h2><p>☁ Sin conexión a la nube.</p></div>'; return; }
    main.innerHTML = `<div class="card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b>🗺 Ruteo de técnicos</b>
        <input class="inp-web" id="ruF" type="date" value="${st.fecha}" style="width:auto">
        <select class="inp-web" id="ruT" style="width:auto"><option>TODOS</option></select>
        <button class="btn-web sec" id="ruAct">⟳ Actualizar</button>
        <button class="btn-web sec" id="ruUbic">📍 Ubicaciones</button>
        <span id="ruBaseTxt" style="font-size:12px;color:#566573;margin-left:auto"></span></div>
      <div class="ru-wrap"><div id="ruMapa" class="ru-mapa"></div>
        <div class="ru-der"><div id="ruLista" class="ru-lista ru-panel">Cargando…</div>
          <div class="ru-hist-tit">✅ Atendidas del día <span id="ruHistN"></span><small>Arrastre con el mouse o use la rueda (Mayús + rueda: horizontal)</small></div>
          <div id="ruHist" class="ru-hist ru-panel"></div></div></div>
      <p style="font-size:11px;color:#888;margin:4px 2px">Km y minutos por calles desde la parada anterior (OSRM · OpenStreetMap, gratis); si el servicio no responde: línea recta y minutos ≈ km × 1,3 a 30 km/h. Mapa © colaboradores de OpenStreetMap.
        Ubicación de cada parada: GPS del equipo → ubicación del equipo → ubicación del cliente → aproximada por dirección (≈, por confirmar).
        Colores de estado: <b style="color:#3498DB">azul</b> pendiente · <b style="color:#D4AC0D">amarillo</b> en atención · <b style="color:#1E8449">verde</b> finalizada · <b style="color:#C0392B">rojo</b> no realizada o con novedad.</p>`;
    panear(U().$id('ruLista')); panear(U().$id('ruHist'));
    U().$id('ruF').onchange = (e) => { st.fecha = e.target.value || HOY(); st.cambios = {}; st.partidas = {}; st.fines = {}; cargar(); };
    U().$id('ruT').onchange = (e) => { st.tec = e.target.value; pintar(); };
    U().$id('ruAct').onclick = () => { st.cambios = {}; st.partidas = {}; st.fines = {}; cargar(); };
    U().$id('ruUbic').onclick = () => PROSOL_WEB.ir('ubicaciones');
    st.mapa = null; st.marcar = null;
    cargar();
  };

  async function cargar() {
    try {
      const [d, b] = await Promise.all([R().datosDia(st.fecha), R().base()]);
      st.datos = d; st.def = b;
      st.ruteros = {}; (d.ruteros || []).forEach((r) => { st.ruteros[r.tecnico] = r; });
    } catch (e) { const l = U().$id('ruLista'); if (l) l.innerHTML = '❌ ' + esc(e.message); return; }
    const tecs = [...new Set(st.datos.paradas.map((p) => p.tecnico))].sort();
    const sel = U().$id('ruT'); if (!sel) return;
    if (!['TODOS', ...tecs].includes(st.tec)) st.tec = 'TODOS';
    sel.innerHTML = ['TODOS', ...tecs].map((t) => `<option ${t === st.tec ? 'selected' : ''}>${esc(t)}</option>`).join('');
    U().$id('ruBaseTxt').textContent = st.def ? '📍 Partida por defecto: ' + st.def.nombre : '📍 Sin partida por defecto';
    pintar();
    autoUbicar();
  }
  // v4.44 · las visitas liberadas que llegan al ruteo sin coordenadas se ubican solas por dirección (OpenStreetMap,
  // «por confirmar»), una vez por visita en esta sesión; antes había que pulsar «🔎 Ubicar por dirección».
  st.osmIntentado = st.osmIntentado || {};
  async function autoUbicar() {
    if (!ubica() || st.autoUbicando) return;
    const tecs = [...new Set(st.datos.paradas.filter((p) => !R().gps(p) && (p.direccion || p.ciudad) && (p.id_equipo || p.id_cliente)
      && !st.osmIntentado[p.id]).map((p) => p.tecnico))];
    if (!tecs.length) return;
    st.autoUbicando = true;
    try { for (const t of tecs) await ubicarPorDireccion(t, null, true); } finally { st.autoUbicando = false; }
    cargar();
  }

  const paradasVivas = () => st.datos.paradas.map((p) => Object.assign({}, p, st.cambios[p.id] || {}));
  function origenes() {
    const o = { _def: st.def };
    [...new Set(st.datos.paradas.map((p) => p.tecnico))].forEach((t) => {
      const pt = st.partidas[t] || (st.ruteros[t] && st.ruteros[t].partida);
      if (pt && R().gps(pt)) o[t] = { lat: +pt.lat, lng: +pt.lng, nombre: pt.nombre || 'Partida', acc: pt.acc, hora: pt.hora };
    });
    return o;
  }
  // v4.18 · C3: fin de cada ruta: lo elegido aquí (sin guardar) o lo guardado en el rutero; {} = termina en la última visita
  function finesActuales() {
    const f = {};
    [...new Set(st.datos.paradas.map((p) => p.tecnico))].forEach((t) => {
      const v = (t in st.fines) ? st.fines[t] : (st.ruteros[t] && st.ruteros[t].fin);
      if (v && R().gps(v)) f[t] = v;
    });
    return f;
  }
  function rutasActuales() {   // v4.16 · T1: cada ruta con su trayectoria por calles (o línea recta mientras llega)
    const r = R().rutas(paradasVivas(), origenes(), st.tec === 'TODOS' ? null : st.tec, finesActuales());
    Object.keys(r).forEach((t) => {
      // v4.18 · C3: sin orden guardado, el sugerido es por calles (se calcula una vez y se recuerda)
      if (r[t].sugerido && t !== R().SIN) {
        const k = t + '|' + r[t].paradas.map((p) => p.id + ':' + p.lat + ',' + p.lng + ':' + R().estado(p).clase).join(';') + '|' + JSON.stringify(r[t].origen) + '|' + JSON.stringify(r[t].fin);
        const ids = st.oc[k];
        if (ids) { const l = ids.map((id) => r[t].paradas.find((p) => p.id === id)).filter(Boolean); r[t] = Object.assign(R().tramos(l, r[t].origen), { sugerido: true, calles: true, origen: r[t].origen, fin: r[t].fin }); }
        else if (ids === undefined) { st.oc[k] = null; R().ordenCalles(r[t].paradas, r[t].origen, r[t].fin).then((l) => { st.oc[k] = l ? l.map((p) => p.id) : false; if (l) repintar(); }); }
      }
      r[t] = R().conTraza(r[t], repintar);
    });
    return r;
  }
  let _rep = null;
  function repintar() { clearTimeout(_rep); _rep = setTimeout(() => { if (st.datos && U().$id('ruLista') && !st.marcar) pintar(); }, 150); }
  const nomPartida = (o) => (o && o.nombre === 'Mi ubicación') ? R().textoMiUbic(o) : '📍 ' + ((o && o.nombre) || 'Partida');
  const sucio = (t) => !!st.partidas[t] || st.datos.paradas.some((p) => p.tecnico === t && st.cambios[p.id]) || Object.keys(st.cambios).some((id) => (st.cambios[id].tecnico === t));

  function pintar() {
    const rutas = rutasActuales(), tecs = Object.keys(rutas), hoy = st.fecha === HOY();
    const col = {}; [...new Set(st.datos.paradas.map((p) => p.tecnico))].forEach((t) => { col[t] = R().colorDe(t); });   // v4.16: color fijo por técnico
    st._rutas = rutas; st._col = col;
    const L = U().$id('ruLista'); if (!L) return;
    pintarHist(col);
    if (!tecs.length) { L.innerHTML = '<div class="card">Sin visitas programadas para ' + esc(st.fecha) + '.</div>'; pintarMapa(rutas, col); return; }
    const tecOpts = (sel) => [R().SIN, ...st.datos.tecnicos.map(R().nombreTec)].map((n) => `<option ${n === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
    const partOpts = (t) => { const o = rutas[t].origen; const P = st.datos.partidas || [];
      return `<option value="">${o ? esc(nomPartida(o)) : '— desde la 1.ª visita —'}</option>` + P.map((p) => `<option value="P:${p.id}">${esc(p.nombre)}</option>`).join('')
        + '<option value="OTRO">📍 Otro punto…</option><option value="TEC">📡 Mi ubicación (GPS de este equipo, ahora)</option>'; };
    const finOpts = (t) => { const f = rutas[t].fin; const P = st.datos.partidas || [];
      return `<option value="">${f ? '↩ Regresa a ' + esc(f.nombre) : '🏁 Termina en la última visita'}</option>${f ? '<option value="ULT">🏁 Termina en la última visita</option>' : ''}`
        + P.map((p) => `<option value="P:${p.id}">↩ Regresa a ${esc(p.nombre)}</option>`).join('') + (rutas[t].origen ? '<option value="PART">↩ Regresa al punto de partida</option>' : ''); };
    L.innerHTML = tecs.map((t) => {
      const r = rutas[t], rut = st.ruteros[t] || {}, pub = rut.estado === 'PUBLICADA';
      const marcando = st.marcar && st.marcar.tec === t;
      const ed = st.edit && st.edit.tec === t, chk = ed ? R().revisarNumeros(st.edit.num, r.paradas.length) : null, rep = chk ? chk.rep : [];
      const fila = (p, i) => { const a = R().avance(p, hoy), e = R().estado(p), aten = e.clase === 'aten';
        const cls = ['ru-c-' + e.clase, aten ? 'ru-aten' : '', a.atrasada ? 'ru-atr' : ''].join(' ');
        const dir = [p.direccion, [p.ciudad, p.zona, p.ciudadela].filter(Boolean).join(' · ')].filter(Boolean);
        const cambio = ed && (st.edit.pos[p.id] || st.edit.num[p.id] !== p.n);
        return `<tr data-pid="${p.id}" data-tec="${esc(t)}" ${edita() && !ed ? 'data-drag="1"' : ''} class="${cls}${cambio ? ' ru-edcambio' : ''}">
          <td class="ru-n">${ed ? `<input class="ru-pos ${rep.includes(st.edit.num[p.id]) ? 'rep' : ''}" type="number" min="1" max="${r.paradas.length}" data-enum="${p.id}" value="${st.edit.num[p.id]}" title="Número de orden (puede repetirlo mientras intercambia)">`
            : `${edita() ? '<span class="ru-asa" title="Arrastre desde aquí para mover la visita">⠿</span> ' : ''}<b style="color:${e.color}">${p.n}</b>`}
            <br>${edita() ? `<input class="inp-web ru-h" data-h="${p.id}" value="${esc(p.hora)}" placeholder="hh:mm">` : '<small>' + esc(p.hora || '—') + '</small>'}</td>
          <td>${esc(p.cliente)}<br><small style="color:#566573">${esc(p.serie)} · ${esc(p.tipo)}</small></td>
          <td>${dir.length ? esc(dir.join(' · ')) : '<small style="color:#B9770E">sin dirección</small>'}${R().gps(p) ? `<br><small style="color:${p.aprox ? '#B9770E' : '#888'}">${p.aprox ? '≈ aprox. · ' : ''}${esc(p.origen_gps || '')}</small>` : ''}</td>
          <td>${p.km == null ? '' : p.km + ' km'}${p.min == null ? '' : '<br><small>≈ ' + p.min + ' min</small>'}</td>
          <td>${edita() ? `<select class="inp-web ru-tsel" data-t="${p.id}">${tecOpts(p.tecnico)}</select>` : esc(p.tecnico)}</td>
          <td class="ru-acc">${edita() ? `<button class="btn-web mini sec" data-up="${esc(t)}|${i}" ${i ? '' : 'disabled'}>▲</button><button class="btn-web mini sec" data-dn="${esc(t)}|${i}" ${i < r.paradas.length - 1 ? '' : 'disabled'}>▼</button>` : ''}${ed ? `<button class="btn-web mini ${st.edit.colocar === p.id ? 'prim' : 'sec'}" data-col="${p.id}" title="Luego haga clic en el mapa donde va esta visita">🎯 Colocar</button>` : ''}${ubica() && !ed ? `<button class="btn-web mini sec" data-ub="${p.id}" title="${R().gps(p) ? 'Corregir la ubicación' : 'Ubicar cliente o equipo'}">📍</button>` : ''}</td></tr>
        <tr class="ru-pas ${aten ? 'ru-aten' : ''}" data-ppid="${p.id}"><td colspan="6">${R().pasosHtml(p)}${a.atrasada ? ' <small style="color:#C0392B;font-weight:700">⏰ atrasada</small>' : ''}</td></tr>`; };
      const conG = r.paradas.filter((p) => R().gps(p)), sinG = r.paradas.filter((p) => !R().gps(p));
      const porDir = sinG.filter((p) => (p.direccion || p.ciudad) && (p.id_equipo || p.id_cliente)).length;
      return `<div class="card ru-tec" data-bloque="${esc(t)}" style="border-left:5px solid ${col[t]};border-radius:0">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><b>${esc(t)}</b>
          <span class="ru-est ${pub ? 'pub' : ''}">${pub ? '📤 Publicado' : '📝 Borrador'}${rut.por ? ' · ' + esc(rut.por) : ''}</span>
          <span style="font-size:12px;color:#566573">${r.paradas.length} visita(s) · ≈ ${r.km} km · ≈ ${r.min} min ${r.real ? '<b class="ru-calles">por calles</b>' : '(línea recta)'}${r.fin ? ' · ↩ regresa a ' + esc(r.fin.nombre) + (r.regreso ? ' (≈ ' + r.regreso.min + ' min)' : '') : ''} · ${r.sugerido ? (r.calles ? 'orden sugerido por calles' : 'orden sugerido') : 'orden guardado'}</span></div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin:6px 0">
          <label style="font-size:12px">Partida</label>${edita() ? `<select class="inp-web" data-part="${esc(t)}" style="width:auto;max-width:260px">${partOpts(t)}</select>` : `<span style="font-size:12px">${r.origen ? esc(nomPartida(r.origen)) : '—'}</span>`}
          ${edita() && r.origen && r.origen.nombre === 'Mi ubicación' ? `<button class="btn-web mini sec" data-reyo="${esc(t)}" title="Tomar de nuevo el GPS">🔄</button>` : ''}
          <label style="font-size:12px;margin-left:6px">Fin</label>${edita() ? `<select class="inp-web" data-fin="${esc(t)}" style="width:auto;max-width:240px">${finOpts(t)}</select>` : `<span style="font-size:12px">${r.fin ? '↩ ' + esc(r.fin.nombre) : '🏁 última visita'}</span>`}
          ${edita() ? (ed ? `<button class="btn-web mini prim" data-econf="${esc(t)}">✔ Confirmar cambios</button><button class="btn-web mini sec" data-ecan="${esc(t)}">✖ Cancelar</button>` : `<button class="btn-web mini sec" data-edit="${esc(t)}" ${st.edit ? 'disabled' : ''}>✏️ Editar ruta</button>`) + `<button class="btn-web mini sec" data-rein="${esc(t)}" ${ed ? 'disabled' : ''}>🔄 Reiniciar</button>` : ''}
          ${edita() && !ed ? `<button class="btn-web mini sec" data-sug="${esc(t)}">⚡ Ordenar sugerido</button>
            <button class="btn-web mini ${marcando ? 'prim' : 'sec'}" data-mar="${esc(t)}">${marcando ? '✔ Listo (' + st.marcar.sel.length + ')' : '🖱 Marcar ruta en el mapa'}</button>
            <button class="btn-web mini sec" data-pub="${esc(t)}" ${t === R().SIN ? 'disabled' : ''}>${pub ? '💾 Guardar y republicar' : '📤 Publicar'}</button>` : ''}
          ${rut.token ? `<button class="btn-web mini sec" data-lnk="${esc(t)}">🔗 Enlace</button>` : ''}
          ${t !== R().SIN ? `<button class="btn-web mini sec" data-wa="${esc(t)}">📲 WhatsApp</button>` : ''}
          ${porDir && ubica() ? `<button class="btn-web mini sec" data-osm="${esc(t)}" title="Busca en OpenStreetMap las visitas sin coordenadas (quedan por confirmar)">🔎 Ubicar por dirección (${porDir})</button>` : ''}
          ${navRuta(r)}</div>
        ${marcando ? '<p style="font-size:12px;color:#B9770E;margin:0 0 4px">Haga clic en los pines del mapa en el orden de la ruta; las visitas sin GPS quedan al final. Pulse «✔ Listo».</p>' : ''}
        ${ed ? `<p class="ru-edayuda">✏️ Editando: arrastre los pines en el mapa (o «🎯 Colocar» y clic en el mapa) y escriba el número de cada visita. Puede repetir un número mientras intercambia; «✔ Confirmar cambios» graba todo junto.</p>
          <p class="ru-edmsg" id="ruEdMsg">${chk && !chk.ok ? '⚠ ' + esc(chk.msg) : ''}</p>` : ''}
        <table class="tbl ru-tabla"><thead><tr><th># · hora</th><th>Cliente · serie</th><th>Dirección · ciudad · zona</th><th>Tramo</th><th>Técnico</th><th></th></tr></thead>
        <tbody>${conG.map((p) => fila(p, r.paradas.indexOf(p))).join('')}
        ${sinG.length ? `<tr class="ru-sep"><td colspan="6">Sin ubicación (${sinG.length}) — use 📍 o «🔎 Ubicar por dirección»</td></tr>` + sinG.map((p) => fila(p, r.paradas.indexOf(p))).join('') : ''}</tbody></table></div>`;
    }).join('') + (edita() ? `<div class="ru-barra"><span id="ruPend" style="font-size:12px;color:#B9770E"></span>
        <button class="btn-web prim" id="ruGuardar">💾 Guardar cambios</button></div>` : '');
    L.querySelectorAll('[data-t]').forEach((s) => s.onchange = () => { marcar(s.dataset.t, { tecnico: s.value }); pintar(); });
    L.querySelectorAll('[data-h]').forEach((s) => s.onchange = () => {
      const v = s.value.trim();
      if (v && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(v)) { U().toast('Hora no válida (hh:mm)'); s.value = (paradasVivas().find((p) => p.id === s.dataset.h) || {}).hora || ''; return; }
      marcar(s.dataset.h, { hora: v }); actualizarPend(); });
    L.querySelectorAll('[data-sug]').forEach((b) => b.onclick = () => sugerir(b.dataset.sug));
    L.querySelectorAll('[data-mar]').forEach((b) => b.onclick = () => alternarMarcar(b.dataset.mar));
    L.querySelectorAll('[data-wa]').forEach((b) => b.onclick = () => whatsapp(b.dataset.wa));
    L.querySelectorAll('[data-lnk]').forEach((b) => b.onclick = () => copiarEnlace(b.dataset.lnk));
    L.querySelectorAll('[data-pub]').forEach((b) => b.onclick = () => guardar(b.dataset.pub));
    L.querySelectorAll('[data-part]').forEach((s) => s.onchange = () => cambiarPartida(s.dataset.part, s.value, s));
    L.querySelectorAll('[data-ub]').forEach((b) => b.onclick = () => ubicarParada(b.dataset.ub));
    L.querySelectorAll('[data-osm]').forEach((b) => b.onclick = () => ubicarPorDireccion(b.dataset.osm, b));
    L.querySelectorAll('[data-fin]').forEach((s) => s.onchange = () => cambiarFin(s.dataset.fin, s.value));
    L.querySelectorAll('[data-enum]').forEach((inp) => inp.onchange = () => { if (!st.edit) return; st.edit.num[inp.dataset.enum] = Math.round(+inp.value); pintar(); });
    L.querySelectorAll('[data-col]').forEach((b) => b.onclick = () => { if (!st.edit) return; st.edit.colocar = st.edit.colocar === b.dataset.col ? null : b.dataset.col; pintar(); if (st.edit.colocar) U().toast('🎯 Haga clic en el mapa donde va esta visita'); });
    L.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => editarRuta(b.dataset.edit));
    L.querySelectorAll('[data-ecan]').forEach((b) => b.onclick = () => { st.edit = null; pintar(); });
    L.querySelectorAll('[data-econf]').forEach((b) => b.onclick = () => confirmarEdicion(b.dataset.econf, b));
    L.querySelectorAll('[data-rein]').forEach((b) => b.onclick = () => reiniciarRuta(b.dataset.rein));
    L.querySelectorAll('[data-reyo]').forEach((b) => b.onclick = () => cambiarPartida(b.dataset.reyo, 'TEC', b));
    L.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => mover(b.dataset.up, -1));
    L.querySelectorAll('[data-dn]').forEach((b) => b.onclick = () => mover(b.dataset.dn, 1));
    arrastre(L);
    if (U().$id('ruGuardar')) U().$id('ruGuardar').onclick = () => guardar(null);
    actualizarPend();
    pintarMapa(rutas, col);
  }
  // v4.16 · T4: ruta completa en Google Maps (por tramos de 10 paradas) y la siguiente por atender en la app elegida
  function navRuta(r) {
    const tr = R().enlacesRuta(r.paradas, r.origen, r.fin), sig = r.paradas.find((p) => p.id === R().siguiente(r.paradas) && R().gps(p));
    return tr.map((x, i) => `<a class="btn-web mini sec" data-navr="${i}" target="_blank" rel="noopener" href="${x.url}">🧭 ${tr.length > 1 ? 'Tramo ' + (i + 1) + ' (' + x.desde + '–' + x.hasta + ')' : 'Navegar ruta completa'}</a>`).join('')
      + (sig ? `<a class="btn-web mini sec" data-navs="1" target="_blank" rel="noopener" href="${UB().navUrl(R().gps(sig), sig.cliente)}">➡ Siguiente: ${sig.n}</a>` : '');
  }
  function marcar(id, cambio) { st.cambios[id] = Object.assign(st.cambios[id] || {}, cambio); }
  function actualizarPend() { const n = Object.keys(st.cambios).length + Object.keys(st.partidas).length + Object.keys(st.fines).length, e = U().$id('ruPend'); if (e) e.textContent = n ? n + ' cambio(s) sin guardar' : ''; }
  function fijarOrden(lista) { lista.forEach((p, i) => marcar(p.id, { orden_ruta: i + 1 })); }
  async function sugerir(t) {   // v4.18 · C3: por calles (tiempos reales de manejo); si no hay servicio, el más cercano en línea recta
    const ps = paradasVivas().filter((p) => p.tecnico === t), o = origenes()[t] || st.def, f = finesActuales()[t] || null;
    U().toast('⚡ Calculando el mejor orden por calles…');
    const l = await R().ordenCalles(ps, o, f);
    fijarOrden(l || R().ordenar(ps, o, false).lista); pintar();
    U().toast(l ? '⚡ Orden sugerido por calles (sentidos de vía y retornos)' + (f ? ', regresando a ' + f.nombre : '') : '⚡ Sin servicio de calles: orden por cercanía en línea recta');
  }

  // U3 · arrastrar filas dentro del bloque del técnico
  function arrastre(L) {
    let arr = null;
    // v4.17: se arrastra desde la manija ⠿ (el resto de la fila sirve para desplazar la ventana con el mouse)
    L.querySelectorAll('tr[data-drag]').forEach((tr) => {
      // la fila es arrastrable, pero el arrastre solo arranca si se tomó desde la manija; si no, se cancela y el
      // movimiento del mouse desplaza la ventana
      tr.draggable = true;
      tr.addEventListener('mousedown', (e) => { tr._asa = !!e.target.closest('.ru-asa'); });
      tr.addEventListener('touchstart', (e) => { tr._asa = !!e.target.closest('.ru-asa'); }, { passive: true });
      tr.addEventListener('dragstart', (e) => {
        if (!tr._asa) { e.preventDefault(); return; }
        arr = tr; tr.classList.add('ru-arr'); try { e.dataTransfer.setData('text/plain', tr.dataset.pid); e.dataTransfer.effectAllowed = 'move'; } catch (er) {}
      });
      tr.addEventListener('dragend', () => { tr.classList.remove('ru-arr'); tr._asa = false; });
      const destino = (el) => {
        el.addEventListener('dragover', (e) => { if (arr && arr !== tr && arr.dataset.tec === tr.dataset.tec) { e.preventDefault(); tr.classList.add('ru-sobre'); } });
        el.addEventListener('dragleave', () => tr.classList.remove('ru-sobre'));
        el.addEventListener('drop', (e) => { e.preventDefault(); tr.classList.remove('ru-sobre'); if (!arr || arr === tr) return; soltar(arr.dataset.pid, tr.dataset.pid, tr.dataset.tec); arr = null; });
      };
      destino(tr);
      const pas = L.querySelector('tr[data-ppid="' + tr.dataset.pid + '"]'); if (pas) destino(pas);
    });
  }
  function cambiarFin(t, v) {
    if (!v) return;
    if (v === 'ULT') st.fines[t] = null;
    else if (v === 'PART') { const o = st._rutas[t] && st._rutas[t].origen; st.fines[t] = o ? { nombre: o.nombre || 'Partida', lat: o.lat, lng: o.lng } : null; }
    else { const p = (st.datos.partidas || []).find((x) => 'P:' + x.id === v); if (p) st.fines[t] = { nombre: p.nombre, lat: p.lat, lng: p.lng }; }
    actualizarPend(); pintar();
  }
  function mover(k, d) {
    const x = k.lastIndexOf('|'), t = k.slice(0, x), i = +k.slice(x + 1), l = st._rutas[t].paradas.slice(), j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]]; fijarOrden(l); pintar();
  }
  // v4.17 · S5: las ventanas se recorren arrastrando con el mouse (además de barras y rueda; Mayús + rueda = horizontal)
  function panear(el) {
    if (!el || el._paneo) return; el._paneo = true;
    let x0 = 0, y0 = 0, l0 = 0, t0 = 0, activo = false, movio = false;
    el.addEventListener('mousedown', (e) => {
      movio = false;
      if (e.button !== 0 || e.target.closest('input,select,button,a,textarea,.ru-asa,label')) return;
      activo = true; x0 = e.clientX; y0 = e.clientY; l0 = el.scrollLeft; t0 = el.scrollTop;
    });
    window.addEventListener('mousemove', (e) => {
      if (!activo) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!movio && Math.abs(dx) + Math.abs(dy) < 4) return;
      movio = true; el.classList.add('ru-paneo'); el.scrollLeft = l0 - dx; el.scrollTop = t0 - dy; e.preventDefault();
    });
    window.addEventListener('mouseup', () => { if (!activo) return; activo = false; el.classList.remove('ru-paneo'); setTimeout(() => { movio = false; }, 0); });
    el.addEventListener('click', (e) => { if (movio) { e.stopPropagation(); e.preventDefault(); movio = false; } }, true);
  }
  // v4.17 · S5: atendidas del día (finalizadas, no realizadas o con novedad), la más reciente arriba
  function pintarHist(col) {
    const H = U().$id('ruHist'); if (!H) return;
    const ps = paradasVivas().filter((p) => (st.tec === 'TODOS' || p.tecnico === st.tec) && ['fin', 'nov'].includes(R().estado(p).clase));
    const fin = (p) => { const e = R().estado(p); return R().hhmm(e.horas.FINALIZADA || e.horas.EN_PROCESO || e.horas.EN_SITIO) || String(p.hora || '').padStart(5, '0'); };
    ps.sort((a, b) => String(fin(b)).localeCompare(String(fin(a))));
    const n = U().$id('ruHistN'); if (n) n.textContent = '(' + ps.length + ')';
    if (!ps.length) { H.innerHTML = '<p style="padding:8px;font-size:13px;color:#566573">Aún no hay visitas atendidas en ' + esc(st.fecha) + '.</p>'; return; }
    const dur = (e) => { const a = e.horas.EN_SITIO, b = e.horas.FINALIZADA; if (!a || !b) return ''; const m = Math.round((new Date(b) - new Date(a)) / 60000); return isFinite(m) && m >= 0 ? (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min') : ''; };
    H.innerHTML = `<table class="tbl ru-tabla ru-th"><thead><tr><th>Técnico</th><th>Hora</th><th>Cliente · serie</th><th>Dirección</th><th>Estado</th><th>Pasos</th><th>En sitio</th><th>Novedad</th></tr></thead><tbody>
      ${ps.map((p) => { const e = R().estado(p); return `<tr data-hid="${p.id}" class="ru-c-${e.clase}"><td><i class="ru-dot" style="background:${(col || {})[p.tecnico] || R().colorDe(p.tecnico)}"></i>${esc(p.tecnico)}</td>
        <td>${esc(p.hora || '—')}</td><td>${esc(p.cliente)}<br><small>${esc(p.serie)} · ${esc(p.tipo)}</small></td><td>${esc(p.direccion || [p.ciudad, p.zona].filter(Boolean).join(' · '))}</td>
        <td><span class="ru-ev" style="background:${e.color}">${esc(e.texto)}</span></td><td>${R().pasosHtml(p)}</td><td>${dur(e)}</td><td>${esc(p.novedad || '')}</td></tr>`; }).join('')}</tbody></table>`;
  }
  // v4.17 · D2: ubica por dirección (OpenStreetMap) las visitas del técnico sin coordenadas; quedan «por confirmar»
  async function ubicarPorDireccion(t, btn, auto) {
    const ps = (st._rutas[t] ? st._rutas[t].paradas : []).filter((p) => !R().gps(p) && (p.direccion || p.ciudad) && (p.id_equipo || p.id_cliente)
      && !(auto && st.osmIntentado[p.id]));
    ps.forEach((p) => { st.osmIntentado[p.id] = true; });
    if (!ps.length) return;
    if (btn) btn.disabled = true;
    let ok = 0, no = [];
    for (const p of ps) {
      // de la dirección completa a la más simple (sin manzana, villa, solar ni número), hasta que OpenStreetMap la encuentre
      const base = String(p.direccion || '').trim();
      const limpio = base.replace(/\b(mz|manzana|villa|vla|solar|lote|km|casa|piso|ofic(ina)?)\.?\s*#?\s*[\w-]*/gi, ' ').replace(/[#,;-]+/g, ' ').replace(/\s+/g, ' ').trim();
      const primero = base.split(/\s[-–]\s|,/)[0].trim();
      const cands = [...new Set([base, limpio, primero].filter((x) => x && x.length >= 4))].map((x) => [x, p.ciudadela, p.ciudad, 'Ecuador'].filter(Boolean).join(', '));
      if (!cands.length && p.ciudad) cands.push(p.ciudad + ', Ecuador');
      U().toast('🔎 Buscando ' + p.cliente + '…');
      try {
        let d = null;
        for (const txt of cands) { d = await UB().buscarDireccion(txt); if (d) break; }
        if (d) { await UB().guardar(p.id_equipo ? 'EQUIPO' : 'CLIENTE', p.id_equipo || p.id_cliente, Object.assign({}, d, { fuente: 'OSM' })); ok++; } else no.push(p.cliente);
      } catch (e) { no.push(p.cliente); }   // buscarDireccion ya respeta una consulta por segundo (OpenStreetMap)
    }
    U().toast('🔎 ' + ok + ' ubicada(s) aproximadas (por confirmar)' + (no.length ? ' · sin resultado: ' + no.join(', ') + ' (use 📍)' : ''));
    if (!auto) cargar();
  }
  function soltar(idMov, idDest, t) {
    const l = st._rutas[t].paradas.slice(), i = l.findIndex((p) => p.id === idMov), j = l.findIndex((p) => p.id === idDest);
    if (i < 0 || j < 0) return;
    const [m] = l.splice(i, 1); l.splice(j, 0, m); fijarOrden(l); pintar();
  }
  // U3 · marcar la ruta con clics en los pines
  function alternarMarcar(t) {
    if (st.marcar && st.marcar.tec === t) {
      const r = st._rutas[t], sel = st.marcar.sel;
      if (sel.length) { const resto = r.paradas.filter((p) => !sel.includes(p.id)); fijarOrden(sel.map((id) => r.paradas.find((p) => p.id === id)).concat(resto)); }
      st.marcar = null; pintar(); return;
    }
    st.marcar = { tec: t, sel: [] }; pintar();
  }
  async function cambiarPartida(t, v, selEl) {
    if (!v) { delete st.partidas[t]; pintar(); return; }
    if (v.startsWith('P:')) { const p = (st.datos.partidas || []).find((x) => 'P:' + x.id === v); st.partidas[t] = { nombre: p.nombre, lat: p.lat, lng: p.lng }; pintar(); return; }
    if (v === 'TEC') {
      if (!navigator.geolocation) { U().toast('Este equipo no da la ubicación'); selEl.value = ''; return; }
      U().toast('📡 Tomando su ubicación…');
      const g = await R().gpsReal();
      if (!g) { U().toast('No se pudo obtener la ubicación'); if (selEl.tagName === 'SELECT') selEl.value = ''; return; }
      st.partidas[t] = Object.assign(g, { nombre: 'Mi ubicación' }); pintar(); return;
    }
    const d = await UB().dialogo({ titulo: 'Punto de partida de ' + t, tipos: [{ k: 'SOLO', t: 'Solo para esta ruta' }, { k: 'GUARDAR', t: 'Guardar como punto de partida (para reutilizar)' }] });
    if (!d) { selEl.value = ''; return; }
    let nombre = 'Punto de partida';
    if (d.tipo === 'GUARDAR') {
      nombre = (prompt('Nombre del punto de partida (ej. Bodega, Casa del técnico):', '') || '').trim() || 'Punto ' + new Date().toISOString().slice(0, 10);
      try { await UB().guardar('PARTIDA', null, d, { nombre, ref_esc: nombre }); st.datos.partidas = UB().indices(await UB().traer({ tipo: 'PARTIDA' })).P; } catch (e) { U().toast('❌ ' + e.message); }
    }
    st.partidas[t] = { nombre, lat: d.lat, lng: d.lng }; pintar();
  }
  // ── v4.19 · modo edición de la ruta ───────────────────────────────
  function editarRuta(t) {
    const r = st._rutas[t]; if (!r) return;
    const num = {}; r.paradas.forEach((p) => { num[p.id] = p.n; });
    st.edit = { tec: t, num, pos: {}, colocar: null }; st.marcar = null; pintar();
  }
  async function confirmarEdicion(t, btn) {
    const r = st._rutas[t]; if (!r || !st.edit) return;
    const chk = R().revisarNumeros(st.edit.num, r.paradas.length);
    if (!chk.ok) { U().toast('⚠ No se puede guardar: ' + chk.msg); const m = U().$id('ruEdMsg'); if (m) m.textContent = '⚠ ' + chk.msg; return; }
    if (btn) btn.disabled = true;
    try {
      for (const [id, g] of Object.entries(st.edit.pos)) {
        const p = r.paradas.find((x) => x.id === id); if (!p) continue;
        await UB().guardar(p.id_equipo ? 'EQUIPO' : 'CLIENTE', p.id_equipo || p.id_cliente, { lat: +g.lat.toFixed(7), lng: +g.lng.toFixed(7), fuente: 'CLIC' });
      }
      const orden = r.paradas.slice().sort((a, b) => st.edit.num[a.id] - st.edit.num[b.id]);
      for (const [i, p] of orden.entries()) { await API.update('visitas_programadas', p.id, { orden_ruta: i + 1, actualizado: new Date().toISOString() }); if (st.cambios[p.id]) delete st.cambios[p.id].orden_ruta; }
      const n = Object.keys(st.edit.pos).length;
      st.edit = null; U().toast('✔ Ruta de ' + t + ' guardada: orden' + (n ? ' y ' + n + ' ubicación(es)' : '')); cargar();
    } catch (e) { if (btn) btn.disabled = false; U().toast('❌ ' + e.message); }
  }
  async function reiniciarRuta(t) {
    const r = st._rutas[t]; if (!r) return;
    const o = await R().dialogoReinicio(t + ' · ' + st.fecha, r.paradas); if (!o) return;
    try { const n = await R().reiniciar(r.paradas, o, usuario(), st.fecha); r.paradas.forEach((p) => { if (st.cambios[p.id]) delete st.cambios[p.id].orden_ruta; });
      U().toast('🔄 Reiniciado' + (o.ubic ? ' · ' + n + ' ubicación(es) archivada(s)' : '') + (o.orden ? ' · orden' : '') + (o.estados ? ' · estados' : '')); cargar(); }
    catch (e) { U().toast('❌ ' + e.message); }
  }
  async function ubicarParada(id) {
    const p = paradasVivas().find((x) => x.id === id); if (!p) return;
    const d = await UB().dialogo({ titulo: p.cliente + ' · ' + p.serie, dirTxt: p.direccion || '', direccion: [p.direccion, p.ciudadela, p.ciudad, 'Ecuador'].filter(Boolean).join(', '),
      actual: R().gps(p) ? { lat: +p.lat, lng: +p.lng, origen: p.origen_gps || '' } : null,
      tipos: [...(p.id_equipo ? [{ k: 'EQUIPO', t: 'Equipo ' + p.serie + ' (sitio de la máquina)' }] : []), ...(p.id_cliente ? [{ k: 'CLIENTE', t: 'Cliente ' + p.cliente + ' (dirección)' }] : [])] });
    if (!d) return;
    try { await UB().guardar(d.tipo, d.tipo === 'EQUIPO' ? p.id_equipo : p.id_cliente, d); U().toast(d.fuente === 'OSM' ? '📍 Guardada como «por confirmar»' : '✅ Ubicación guardada'); cargar(); }
    catch (e) { U().toast('❌ ' + e.message); }
  }

  async function guardar(publicarTec) {
    if (st.edit) { U().toast('✏️ Confirme o cancele la edición de la ruta primero'); return; }
    const ids = Object.keys(st.cambios);
    const tecsRut = new Set(Object.keys(st.partidas).concat(Object.keys(st.fines)));
    ids.forEach((id) => { const p = paradasVivas().find((x) => x.id === id); if (p) tecsRut.add(p.tecnico); });
    if (publicarTec) tecsRut.add(publicarTec);
    if (!ids.length && !tecsRut.size) { U().toast('Sin cambios'); return; }
    const btn = U().$id('ruGuardar'); if (btn) btn.disabled = true;
    try {
      for (const id of ids) {
        const c = st.cambios[id], row = { actualizado: new Date().toISOString() };
        if ('tecnico' in c) row.tecnico_asignado = c.tecnico === R().SIN ? '' : c.tecnico;
        if ('hora' in c) row.hora = c.hora;
        if ('orden_ruta' in c) row.orden_ruta = c.orden_ruta;
        await API.update('visitas_programadas', id, row);
      }
      // U1b · rutero del técnico: partida, estado, quién lo armó (el orden queda en cada visita)
      if (publicarTec) {   // al publicar se fija el orden que se ve en pantalla
        const r = st._rutas[publicarTec];
        if (r) for (const [i, p] of r.paradas.entries()) if (+p.orden_ruta !== i + 1 && !(st.cambios[p.id] && 'orden_ruta' in st.cambios[p.id]))
          await API.update('visitas_programadas', p.id, { orden_ruta: i + 1, actualizado: new Date().toISOString() });
      }
      for (const t of tecsRut) {
        if (t === R().SIN) continue;
        const prev = st.ruteros[t] || {}, o = origenes()[t];
        const fi = finesActuales()[t] || null;
        const row = { fecha: st.fecha, tecnico: t, partida: o ? { nombre: o.nombre, lat: o.lat, lng: o.lng } : null, fin: fi ? { nombre: fi.nombre, lat: fi.lat, lng: fi.lng } : null, por: usuario(), actualizado: new Date().toISOString(),
          estado: t === publicarTec ? 'PUBLICADA' : (prev.estado || 'BORRADOR') };
        if (t === publicarTec) row.publicado_en = new Date().toISOString();
        await API.upsert('ruteros', row, 'fecha,tecnico');
      }
      U().toast(publicarTec ? '📤 Rutero de ' + publicarTec + ' publicado' : '✅ Cambios guardados'); st.cambios = {}; st.partidas = {}; st.fines = {}; cargar();
    } catch (e) { if (btn) btn.disabled = false; U().toast('❌ ' + e.message); }
  }
  const enlaceRutero = (t) => (st.ruteros[t] && st.ruteros[t].token) ? BASE_URL() + 'ruta.html?r=' + st.ruteros[t].token : '';
  async function copiarEnlace(t) {
    const u = enlaceRutero(t); if (!u) return;
    try { await navigator.clipboard.writeText(u); U().toast('🔗 Enlace copiado'); } catch (e) { prompt('Enlace del rutero (solo lectura):', u); }
  }
  async function whatsapp(t) {
    const r = Object.assign({}, st._rutas[t], { enlace: enlaceRutero(t) }); if (!st._rutas[t]) return;
    const tec = st.datos.tecnicos.find((x) => R().nombreTec(x) === t);
    window.open('https://wa.me/' + R().numWA(tec && tec.telefono) + '?text=' + encodeURIComponent(R().mensaje(t, st.fecha, r, r.origen)), '_blank');
  }

  async function pintarMapa(rutas, col) {
    const div = U().$id('ruMapa'); if (!div) return;
    const ok = await PROSOL_MAPA.cargar();
    if (!ok || !window.L) { div.innerHTML = '<p style="padding:10px">No se pudo cargar el mapa (sin internet).</p>'; return; }
    if (!st.mapa || !document.body.contains(st.mapa.getContainer())) {
      st.mapa = L.map(div).setView(st.def ? [st.def.lat, st.def.lng] : [-2.17, -79.92], 11); PROSOL_MAPA.capa(st.mapa);
    }
    if (st.capa) st.capa.remove();
    st.capa = L.layerGroup().addTo(st.mapa);
    const pts = [], puestas = {}, ocupado = {};
    // v4.19: en edición, clic en el mapa coloca la visita elegida con «🎯 Colocar»
    if (!st._clicMapa) { st._clicMapa = true; st.mapa.on('click', (ev) => { if (st.edit && st.edit.colocar) { st.edit.pos[st.edit.colocar] = { lat: ev.latlng.lat, lng: ev.latlng.lng }; st.edit.colocar = null; pintar(); } }); }
    Object.keys(rutas).forEach((t) => {
      const o = rutas[t].origen, sigId = R().siguiente(rutas[t].paradas);
      if (o && !puestas[o.lat + ',' + o.lng]) { puestas[o.lat + ',' + o.lng] = 1; L.marker([o.lat, o.lng], { title: o.nombre }).addTo(st.capa).bindPopup(esc(nomPartida(o))); pts.push([o.lat, o.lng]);
        if (o.acc) L.circle([o.lat, o.lng], { radius: o.acc, color: '#2471A3', weight: 1, fillOpacity: .1 }).addTo(st.capa); }
      const ed = st.edit && st.edit.tec === t;
      rutas[t].paradas.forEach((p) => {
        let g = R().gps(p); if (ed && st.edit.pos[p.id]) g = st.edit.pos[p.id]; if (!g) return;
        pts.push([g.lat, g.lng]);
        const kk = g.lat.toFixed(4) + ',' + g.lng.toFixed(4), enc = ocupado[kk] = (ocupado[kk] || 0) + 1;   // pines encimados: se separan
        const a = R().avance(p, st.fecha === HOY()), mk = st.marcar && st.marcar.tec === t, ord = mk ? st.marcar.sel.indexOf(p.id) : -1;
        const txt = mk ? (ord >= 0 ? ord + 1 : '·') : (ed ? st.edit.num[p.id] : p.n);
        const off = (enc - 1) * 18;
        const m = L.marker([g.lat, g.lng], { zIndexOffset: ed ? 900 : (p.id === sigId ? 500 : 0), title: p.cliente, icon: L.divIcon({ className: 'ru-pin' + (ed ? ' ru-pin-ed' : ''), html: R().pinHtml(txt, col[t], mk ? {} : p, mk || ed ? null : sigId), iconSize: [26, 26], iconAnchor: [13 - off, 13 + off] }) }).addTo(st.capa);
        if (mk) m.on('click', () => { const s = st.marcar.sel, k = s.indexOf(p.id); if (k >= 0) s.splice(k, 1); else s.push(p.id); pintar(); });
        else if (ed && m.dragging) { m.dragging.enable(); m.on('dragend', () => { const q = m.getLatLng(); st.edit.pos[p.id] = { lat: q.lat, lng: q.lng }; pintar(); }); m.bindTooltip(st.edit.num[p.id] + '. ' + esc(p.cliente)); }   // v4.19: solo en edición
        else m.bindPopup(`<b>${p.n}. ${esc(p.cliente)}</b>${p.id === sigId ? ' <b style="color:#B9770E">· siguiente</b>' : ''}<br>${esc(p.serie)} · ${esc(p.hora)}<br>${esc(t)} · ${esc(a.texto)}<br><a target="_blank" rel="noopener" href="${UB().navUrl(g, p.cliente)}">🧭 Cómo llegar</a>`);
      });
      let lin = rutas[t].linea || [];
      if (ed) {   // en edición: línea recta en el orden de los números que se están escribiendo
        const o = rutas[t].origen, ps = rutas[t].paradas.slice().sort((a, b) => st.edit.num[a.id] - st.edit.num[b.id]);
        lin = (o ? [[o.lat, o.lng]] : []).concat(ps.map((p) => st.edit.pos[p.id] || R().gps(p)).filter(Boolean).map((g) => [g.lat, g.lng]));
      }
      if (lin.length > 1) L.polyline(lin, { color: col[t], weight: rutas[t].real ? 4 : 3, opacity: st.marcar ? .35 : .85, dashArray: rutas[t].real && !ed ? null : '6 6' }).addTo(st.capa);
    });
    if (!st._ajustado || st._fechaAjuste !== st.fecha) { if (pts.length > 1) st.mapa.fitBounds(pts, { padding: [30, 30] }); else if (pts.length) st.mapa.setView(pts[0], 13); st._ajustado = true; st._fechaAjuste = st.fecha; }
    setTimeout(() => st.mapa && st.mapa.invalidateSize(), 100);
  }
  window.PROSOL_RUTEO_WEB = { estado: () => st, soltar };
})();
