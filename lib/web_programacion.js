/* PROSOL web PC · lib/web_programacion.js (v3.94.1 · W1)
   Programación completa en la web, con los mismos datos y códigos que el escritorio:
   · 📅 Agenda programada (calendario de citas, igual que antes).
   · 🗓 Visitas programadas: ➕ nueva, ✎ editar, reprogramar (al cambiar la fecha vuelve a ⏳ Pendiente),
     📨 Solicitar liberación por día, 💬 WhatsApp SOLO en visitas 🔓 Liberadas, 🖨 Informe (imprimir o PDF).
     La visita creada aquí recibe su código VIS de la nube y baja sola al escritorio.
   · ⏰ Agenda preventiva: por vencer y vencidos, calculada por el motor del escritorio; «Programar» abre la visita.
   Módulo fuera del IIFE base: se registra en window.PROSOL_WEB_VISTAS. */
(() => {
  const V = window.PROSOL_WEB_VISTAS = window.PROSOL_WEB_VISTAS || {};
  // v4.25 · M1: el tipo de mantenimiento son los COMBOS del catálogo de actividades (una sola fuente) + tipos sin combo.
  // Los nombres antiguos se traducen al combo (así cargan sus tareas e insumos).
  const TIPOS_EXTRA = ['PRIMER MANTENIMIENTO', 'CORRECTIVO', 'INSPECCIÓN', 'OTRO'];
  const ALIAS = { 'PREVENTIVO': 'MANTENIMIENTO PREVENTIVO', 'MANTENIMIENTO COMPLETO': 'MANTENIMIENTO PREVENTIVO',
    'VISITA EXPRESS LITE': 'VISITA EXPRESS', 'VISITA EXPRESS PLUS': 'VISITA EXPRESS + CAMBIO DE ACEITE' };
  const normT = (t) => String(t || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const tipoReal = (t) => ALIAS[normT(t)] || normT(t);
  let TIPOS = ['MANTENIMIENTO PREVENTIVO', 'VISITA EXPRESS', 'VISITA EXPRESS + CAMBIO DE ACEITE', 'ARRANQUE INICIAL'].concat(TIPOS_EXTRA);
  const U = () => PROSOL_WEB.util;
  const esc = (s) => U().ESC(s);
  const ahora = () => new Date().toISOString();
  let sub = 'visitas';
  let D = { vis: [], eq: [], cli: [], tec: [], ord: [], eqMap: {}, cliMap: {}, puede: false, rol: '', act: [], rec: [], rep: [], vact: [], vrep: [], srv: [] };
  // v3.94.1: cada apertura tiene su turno; si el usuario cambia de pestaña o de menú mientras carga, la carga vieja
  // se descarta (antes escribía en una pantalla que ya no existía: «Cannot set properties of null»).
  let turno = 0;
  class Vencida extends Error {}
  const vigente = (t) => { if (t !== turno || !document.getElementById('progSub')) throw new Vencida(); };

  function rolActual() {
    try { const s = API.sesionNube && API.sesionNube(); if (s && s.rol) return String(s.rol).toUpperCase(); } catch (e) {}
    return String((window._prosolSesion || {}).perfil || '').toUpperCase();
  }
  function usuario() {      // v4.25 · M7: primero el usuario que ingresó a la web (antes podía salir el de una sesión vieja)
    const s0 = window._prosolSesion || {}; if (s0.usuario) return s0.usuario;
    try { const s = API.sesionNube && API.sesionNube(); if (s && s.usuario) return s.usuario; } catch (e) {}
    return s0.nombre || '';
  }
  const puedeEditar = () => ['ADMIN', 'OPERADOR', 'VENDEDOR'].includes(D.rol) || D.puede;
  const diasA = (f) => { if (!f) return null; const h = new Date(U().hoy() + 'T00:00:00'), x = new Date(f + 'T00:00:00'); return Math.round((x - h) / 86400000); };
  const badge = (a) => a === 'LIBERADA' ? '<span style="color:#1E8449;font-weight:700">🔓 Liberada</span>'
    : '<span style="color:#B9770E;font-weight:700">⏳ Pendiente</span>';

  function barra() {
    const b = (k, t) => `<button class="btn-web ${sub === k ? 'prim' : 'sec'}" data-sub="${k}">${t}</button>`;
    return `<div class="card" id="progSub" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <b style="margin-right:6px">📅 Programación</b>${b('agenda', '📅 Agenda programada')}${b('visitas', '🗓 Visitas programadas')}${b('preventiva', '⏰ Agenda preventiva')}<span style="flex:1"></span><button class="btn-web sec" id="progPC" ${['ADMIN', 'SUPERVISOR'].includes(D.rol) || D.puede ? '' : 'hidden'}>📷 Cargar programación</button><button class="btn-web" style="background:#C0392B;color:#fff" id="progVA">🚨 Visita adicional</button></div>`;
  }
  function enlazarBarra() {
    document.querySelectorAll('#progSub [data-sub]').forEach((x) => x.addEventListener('click', () => { sub = x.dataset.sub; V.programacion(); }));
    const va = document.getElementById('progVA');                  // v4.06
    if (va) va.onclick = () => window.PROSOL_VA && PROSOL_VA.abrirWeb(() => V.programacion());
    const pc = document.getElementById('progPC');                  // v4.45 · carga de programación (foto / Excel)
    if (pc) pc.onclick = () => window.PROSOL_PC && PROSOL_PC.abrir({ origen: 'web', alTerminar: () => V.programacion() });
  }

  V.programacion = async () => {
    const main = U().$id('main');
    if (!API.hayNube()) return PROSOL_WEB.vistaBase('programacion')();
    D.rol = rolActual();
    const t = ++turno;
    try {
      if (sub === 'agenda') {
        main.innerHTML = barra() + '<div class="card">Cargando…</div>'; enlazarBarra();
        try { await PROSOL_WEB.vistaBase('programacion')(); } catch (e) { if (t !== turno || !document.getElementById('agWeb')) return; throw e; }
        if (t !== turno || !document.getElementById('agWeb')) return;      // ya se abrió otra pantalla
        main.insertAdjacentHTML('afterbegin', barra()); enlazarBarra(); return;
      }
      main.innerHTML = barra() + '<div id="progCuerpo" class="card">Cargando…</div>';
      enlazarBarra();
      try { D.puede = !!(await API.rpc('puede_aprobar', {})); } catch (e) { D.puede = false; }
      vigente(t);
      { const pc = document.getElementById('progPC'); if (pc) pc.hidden = !(D.puede || D.rol === 'ADMIN'); }
      if (sub === 'preventiva') return await pintarPreventiva(t);
      return await pintarVisitas(t);
    } catch (e) {
      if (e instanceof Vencida || t !== turno || !document.getElementById('progSub')) return;   // carga vieja: se ignora
      throw e;
    }
  };

  async function cargarBase() {
    const [vis, eq, cli, tec, ord] = await Promise.all([
      API.select('visitas_programadas').catch(() => []), API.select('equipos').catch(() => []),
      API.select('clientes').catch(() => []), API.select('tecnicos').catch(() => []), API.select('ordenes').catch(() => [])]);
    D.vis = vis; D.eq = eq; D.cli = cli; D.tec = tec; D.ord = ord;
    // v4.25 · M1/M2: catálogo de actividades, insumos por actividad, inventario y lo cargado en cada visita
    const [act, rec, rp, va, vr, sv] = await Promise.all(['actividades', 'recetas_insumos', 'repuestos', 'visita_actividades', 'visita_repuestos', 'servicios']
      .map((t) => API.select(t).catch(() => [])));
    D.act = (act || []).filter((a) => !['ARCHIVADO', 'INACTIVO'].includes(String(a.estado || 'ACTIVO').toUpperCase()))
      .sort((a, b) => (String(a.tipo).toUpperCase() === 'COMBO' ? 0 : 1) - (String(b.tipo).toUpperCase() === 'COMBO' ? 0 : 1) || String(a.id_escritorio).localeCompare(String(b.id_escritorio)));
    D.rec = (rec || []).filter((r) => String(r.estado || 'ACTIVO').toUpperCase() === 'ACTIVO');
    D.rep = (rp || []).filter((r) => String(r.estado || 'ACTIVO').toUpperCase() === 'ACTIVO');
    D.vact = va || []; D.vrep = vr || []; D.srv = sv || [];
    const combos = D.act.filter((a) => String(a.tipo || '').toUpperCase() === 'COMBO').map((a) => normT(a.descripcion));
    if (combos.length) TIPOS = combos.concat(TIPOS_EXTRA.filter((t) => !combos.includes(t)));
    D.eqMap = {}; eq.forEach((e) => { D.eqMap[e.id] = e; });
    D.cliMap = {}; cli.forEach((c) => { D.cliMap[c.id] = c; });
  }
  const cliDe = (v) => D.cliMap[v.id_cliente] || D.cliMap[(D.eqMap[v.id_equipo] || {}).id_cliente] || {};
  const eqTxt = (e, v) => [e.marca, e.modelo, e.potencia_kw ? e.potencia_kw + ' kW' : ''].filter(Boolean).join(' ') || (v && v.serie) || '';

  // v3.94.1 · visita PROGRAMADA cuyo equipo ya tiene una OT con fecha igual o posterior = atendida (mismo criterio que el
  // escritorio): se muestra EJECUTADA y, si el usuario puede editar, queda así en la nube.
  const ATENDIDA = ['EJECUTADA', 'REALIZADA'];
  const NO_CUENTA = ['ANULADA', 'ANULADO', 'CANCELADA', 'CANCELADO'];
  function otDe(v) {
    if (!v.fecha_programada) return null;
    return D.ord.filter((o) => ((v.id_equipo && o.id_equipo === v.id_equipo) || (v.serie && o.serie === v.serie))
      && (o.fecha || '') >= v.fecha_programada && !NO_CUENTA.includes(String(o.estado || '').toUpperCase()))
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))[0] || null;
  }
  async function cerrarAtendidas() {
    const cerrar = [];
    D.vis.forEach((v) => {
      if ((v.estado || 'PROGRAMADA') !== 'PROGRAMADA') return;
      const o = otDe(v); if (!o) return;
      v.estado = 'EJECUTADA'; v._ot = o.numero_ot || ''; cerrar.push(v);
    });
    if (!cerrar.length || !puedeEditar()) return;
    await Promise.all(cerrar.map((v) => API.update('visitas_programadas', v.id, { estado: 'EJECUTADA', actualizado: ahora(), sync_origen: 'WEB' })
      .catch(() => null)));
  }
  const estTxt = (v) => ATENDIDA.includes(v.estado) ? 'EJECUTADA' + (v._ot ? ' · OT ' + v._ot : '') : (v.estado || 'PROGRAMADA');

  // ── 🗓 Visitas programadas ──────────────────────────────────────────
  async function pintarVisitas(t) {
    await cargarBase(); vigente(t);
    await cerrarAtendidas(); vigente(t);
    const c = U().$id('progCuerpo');
    const ed = puedeEditar();
    c.innerHTML = `<h2>🗓 Visitas programadas</h2>
      <div class="toolbar" style="flex-wrap:wrap">
        <input id="pvQ" class="inp-web" style="max-width:240px" placeholder="Buscar código, cliente, serie, tipo…">
        <select id="pvEst" class="inp-web" style="max-width:160px"><option value="">Todos los estados</option>
          <option selected>PROGRAMADA</option><option>EJECUTADA</option><option value="NO_REALIZADA">NO REALIZADA</option><option>CANCELADA</option></select>
        <select id="pvAp" class="inp-web" style="max-width:170px"><option value="">Toda aprobación</option>
          <option value="PENDIENTE">⏳ Pendiente</option><option value="LIBERADA">🔓 Liberada</option></select>
        <label style="font-size:12px">Desde <input id="pvDe" type="date" class="inp-web" style="max-width:150px"></label>
        <label style="font-size:12px">Hasta <input id="pvHa" type="date" class="inp-web" style="max-width:150px"></label>
        ${ed ? '<button class="btn-web prim" id="pvNueva">➕ Nueva visita</button><button class="btn-web sec" id="pvSol">📨 Solicitar liberación</button>' : ''}
        <button class="btn-web sec" id="pvInf">🖨 Informe</button>
        ${['ADMIN', 'OPERADOR'].includes(D.rol) || D.puede ? '<button class="btn-web sec" id="pvHoja">🧾 Hoja del día</button>' : ''}
      </div>
      <p style="font-size:12px;color:#666;margin:0 0 6px">Visita nueva o reprogramada queda ⏳ Pendiente hasta que el supervisor o administrador la libere.
        WhatsApp solo en visitas 🔓 Liberadas. Lo creado aquí baja solo al escritorio con su código VIS.</p>
      <div id="pvLista">Cargando…</div>`;
    const filtradas = () => {
      const q = (U().$id('pvQ').value || '').toLowerCase(), est = U().$id('pvEst').value, ap = U().$id('pvAp').value,
        de = U().$id('pvDe').value, ha = U().$id('pvHa').value;
      return D.vis.filter((v) => {
        const e = D.eqMap[v.id_equipo] || {}, cl = cliDe(v);
        return (!q || [v.id_escritorio, v.serie, v.tipo_mantenimiento, cl.razon_social, e.modelo, v.observacion].some((x) => String(x || '').toLowerCase().includes(q)))
          && (!est || (ATENDIDA.includes(v.estado) ? 'EJECUTADA' : (v.estado || 'PROGRAMADA')) === est) && (!ap || (v.aprobacion || 'PENDIENTE') === ap)
          && (!de || (v.fecha_programada || '') >= de) && (!ha || (v.fecha_programada || '') <= ha);
      }).sort((a, b) => ((a.fecha_programada || '') + (a.hora || '')).localeCompare((b.fecha_programada || '') + (b.hora || '')));
    };
    const pintar = () => {
      const hoy = U().hoy();
      const filas = filtradas().map((v) => {
        const e = D.eqMap[v.id_equipo] || {}, cl = cliDe(v), venc = v.fecha_programada && v.fecha_programada < hoy && (v.estado || 'PROGRAMADA') === 'PROGRAMADA';
        const lib = v.aprobacion === 'LIBERADA';
        return [`<b>${esc(v.id_escritorio || '—')}</b>`,
          `<span style="color:${venc ? '#E74C3C' : 'inherit'};font-weight:${venc ? 700 : 400}">${esc(v.fecha_programada || '—')}${v.hora ? ' ' + esc(v.hora) : ''}${venc ? ' ⚠' : ''}</span>`,
          esc(cl.razon_social || '—'), esc(eqTxt(e, v)) + '<br><small>' + esc(v.serie || '') + '</small>', esc(v.tipo_mantenimiento || '—'),
          esc(estTxt(v)), badge(v.aprobacion), esc(v.tecnico_asignado || ''),
          (ed && v.estado === 'NO_REALIZADA' ? `<button class="btn-web mini prim" data-rp="${v.id}" title="Reprogramar">📅 Reprogramar</button> ` : '')
          + (ed && v.estado !== 'NO_REALIZADA' ? `<button class="btn-web mini sec" data-ed="${v.id}" title="Editar / reprogramar">✎</button> ` : '')
          + (lib ? `<button class="btn-web mini sec" data-wa="${v.id}" title="Enviar por WhatsApp">💬</button>` : '')];
      });
      const L = U().$id('pvLista');
      L.innerHTML = U().tabla(['Código', 'Fecha', 'Cliente', 'Equipo', 'Tipo', 'Estado', 'Aprobación', 'Técnico', ''], filas);
      L.querySelectorAll('[data-ed]').forEach((b) => b.addEventListener('click', () => formVisita(D.vis.find((x) => String(x.id) === b.dataset.ed))));
      L.querySelectorAll('[data-rp]').forEach((b) => b.addEventListener('click', () => reprogramar(D.vis.find((x) => String(x.id) === b.dataset.rp))));
      L.querySelectorAll('[data-wa]').forEach((b) => b.addEventListener('click', () => whatsapp(D.vis.find((x) => String(x.id) === b.dataset.wa))));
    };
    ['pvQ', 'pvEst', 'pvAp', 'pvDe', 'pvHa'].forEach((i) => U().$id(i).addEventListener(i === 'pvQ' ? 'input' : 'change', pintar));
    if (ed) {
      U().$id('pvNueva').addEventListener('click', () => formVisita(null));
      U().$id('pvSol').addEventListener('click', solicitarLiberacion);
    }
    U().$id('pvInf').addEventListener('click', () => informe(filtradas()));
    if (U().$id('pvHoja')) U().$id('pvHoja').addEventListener('click', () => hojaDelDia(U().$id('pvDe').value || U().hoy()));
    pintar();
  }

  // ── v4.25 · M2/M3: actividades e insumos de la visita ─────────────
  const num = (x) => { const v = Number(x); return isFinite(v) ? v : 0; };
  const AHORA_LOC = () => new Date().toLocaleString('sv-SE').slice(0, 16);
  const EDITABLE_INS = ['POR_APROBAR', 'SOLICITADO'];
  const actDe = (id) => D.act.find((a) => a.id_escritorio === id) || {};
  const repDe = (id) => D.rep.find((r) => r.id_escritorio === id) || {};
  const comboDeTipo = (t) => { const n = tipoReal(t); const a = D.act.find((x) => String(x.tipo || '').toUpperCase() === 'COMBO' && normT(x.descripcion) === n); return a ? a.id_escritorio : null; };
  function insumosDeActividad(idAct, kw) {
    const L = D.rec.filter((r) => r.id_actividad === idAct);
    const ex = L.filter((r) => num(kw) && Math.abs(num(r.potencia_kw) - num(kw)) < 1e-6);
    return ex.length ? ex : L.filter((r) => !num(r.potencia_kw));
  }
  function insumosDeseados(acts, kw) {           // {id_repuesto: cantidad} sumando las tareas marcadas
    const m = {};
    acts.forEach((a) => insumosDeActividad(a, kw).forEach((r) => { m[r.id_repuesto] = (m[r.id_repuesto] || 0) + num(r.cantidad); }));
    return m;
  }
  const actsDeVisita = (idv) => D.vact.filter((a) => a.id_visita === idv && num(a.cantidad == null ? 1 : a.cantidad) > 0).map((a) => a.id_actividad);
  const insDeVisita = (idv) => D.vrep.filter((r) => r.id_visita === idv && String(r.estado_ins || '') !== 'ANULADO');
  async function guardarDetalle(idv, sel, extras, kw, liberada) {
    const ahoraIso = ahora(), quien = usuario();
    // tareas
    const cur = D.vact.filter((a) => a.id_visita === idv);
    for (const id of sel) {
      const ya = cur.find((a) => a.id_actividad === id);
      if (!ya) { const a = actDe(id); await API.insert('visita_actividades', { id_visita: idv, id_actividad: id, codigo: a.codigo || null, descripcion: a.descripcion || '', cantidad: 1, valor: num(a.valor_cliente), actualizado: ahoraIso, sync_origen: 'WEB' }); }
      else if (num(ya.cantidad == null ? 1 : ya.cantidad) <= 0) await API.update('visita_actividades', ya.id, { cantidad: 1, actualizado: ahoraIso, sync_origen: 'WEB' });
    }
    for (const a of cur) if (!sel.includes(a.id_actividad) && num(a.cantidad == null ? 1 : a.cantidad) > 0) await API.update('visita_actividades', a.id, { cantidad: 0, actualizado: ahoraIso, sync_origen: 'WEB' });
    // insumos de las tareas (RECETA) y agregados a mano (ADICIONAL)
    const est0 = liberada && D.puede ? 'SOLICITADO' : 'POR_APROBAR';
    const srv = (D.srv.find((x) => x.id_visita === idv) || {}).id_escritorio || null;
    const nuevo = (idr, cant, origen, nota) => { const r = repDe(idr); return API.insert('visita_repuestos', { id_visita: idv, id_repuesto: idr, codigo: r.codigo || '', descripcion: r.descripcion || '',
      unidad: r.unidad || '', cantidad: cant, origen, estado_ins: origen === 'ADICIONAL' ? 'POR_APROBAR' : est0, solicitado_por: quien, solicitado_en: AHORA_LOC(), nota: nota || null,
      id_servicio: srv, falta_stock: num(r.stock) < cant ? cant - num(r.stock) : null,
      aprobado_por: est0 === 'SOLICITADO' && origen !== 'ADICIONAL' ? quien : null, aprobado_en: est0 === 'SOLICITADO' && origen !== 'ADICIONAL' ? AHORA_LOC() : null,
      actualizado: ahoraIso, sync_origen: 'WEB' }); };
    const anular = (row, m) => API.update('visita_repuestos', row.id, { estado_ins: 'ANULADO', motivo: m, actualizado: ahoraIso, sync_origen: 'WEB' });
    const des = insumosDeseados(sel, kw), ins = insDeVisita(idv);
    for (const idr of Object.keys(des)) {
      const filas = ins.filter((r) => r.origen === 'RECETA' && r.id_repuesto === idr);
      const ed = filas.filter((r) => EDITABLE_INS.includes(r.estado_ins)), fijo = filas.filter((r) => !EDITABLE_INS.includes(r.estado_ins)).reduce((t, r) => t + num(r.cantidad), 0);
      const falta = des[idr] - fijo;
      if (falta <= 0) { for (const r of ed) await anular(r, 'Ya entregado'); continue; }
      if (ed.length) { if (num(ed[0].cantidad) !== falta) await API.update('visita_repuestos', ed[0].id, { cantidad: falta, actualizado: ahoraIso, sync_origen: 'WEB' }); for (const r of ed.slice(1)) await anular(r, 'Duplicado'); }
      else await nuevo(idr, falta, 'RECETA');
    }
    for (const r of ins) if (r.origen === 'RECETA' && EDITABLE_INS.includes(r.estado_ins) && !(r.id_repuesto in des)) await anular(r, 'Tarea quitada de la visita');
    for (const x of extras) {
      if (x.id && x.quitar && EDITABLE_INS.includes(x.estado_ins)) await anular({ id: x.id }, 'Quitado al editar la visita');
      else if (!x.id && !x.quitar && num(x.cantidad) > 0) await nuevo(x.id_repuesto, num(x.cantidad), 'ADICIONAL', 'Agregado al programar');
    }
  }

  // ── Formulario: nueva / editar / reprogramar ──────────────────────
  function formVisita(v, pre) {
    const nueva = !v; v = v || {};
    pre = pre || {};
    const eqSel = D.eqMap[v.id_equipo] || D.eq.find((e) => e.id_escritorio === pre.id_equipo_esc) || null;
    const opc = D.eq.filter((e) => String(e.estado || 'ACTIVO').toUpperCase() !== 'INACTIVO').map((e) => {
      const cl = D.cliMap[e.id_cliente] || {};
      return `<option value="${esc(e.serie || e.id_escritorio)} — ${esc(cl.razon_social || '')} — ${esc(eqTxt(e))}">`;
    }).join('');
    const txtEq = (e) => e ? `${e.serie || e.id_escritorio} — ${(D.cliMap[e.id_cliente] || {}).razon_social || ''} — ${eqTxt(e)}` : '';
    const tipoIni = tipoReal(v.tipo_mantenimiento || pre.tipo || 'MANTENIMIENTO PREVENTIVO');
    const tipos = [...new Set([...TIPOS, tipoIni].filter(Boolean))];
    const lbl = (t) => `<label style="display:block;font-size:12px;font-weight:700;margin:8px 0 4px">${t}</label>`;
    U().modal(`<h3>${nueva ? '➕ Nueva visita' : '✎ Editar visita ' + esc(v.id_escritorio || '')}</h3>
      ${lbl('Equipo (serie — cliente — modelo)')}<input class="inp-web" id="fvEq" list="fvEqL" value="${esc(txtEq(eqSel))}" ${nueva ? '' : 'disabled'}>
      <datalist id="fvEqL">${opc}</datalist>
      <div class="grid2"><div>${lbl('Fecha')}<input class="inp-web" id="fvFe" type="date" value="${esc(v.fecha_programada || pre.fecha || '')}"></div>
        <div>${lbl('Hora')}<input class="inp-web" id="fvHo" type="time" value="${esc(v.hora || '')}"></div>
        <div>${lbl('Tipo de mantenimiento')}<select class="inp-web" id="fvTi">${tipos.map((t) => `<option ${t === tipoIni ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
        <div>${lbl('Estado')}<select class="inp-web" id="fvEs" ${nueva ? 'disabled' : ''}>${['PROGRAMADA', 'EJECUTADA', 'CANCELADA'].map((t) => `<option ${t === (v.estado || 'PROGRAMADA') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div>${lbl('Contacto que confirma la cita')}<input class="inp-web" id="fvCo" value="${esc(v.contacto_cita || '')}"></div>
        <div>${lbl('Teléfono de la cita')}<input class="inp-web" id="fvTe" value="${esc(v.telefono_cita || '')}"></div></div>
      ${lbl('Observación / tareas')}<textarea class="inp-web" id="fvOb" rows="2">${esc(v.observacion || pre.obs || '')}</textarea>
      ${lbl('🛠 Actividades de la visita')}<div id="fvActs" style="max-height:170px;overflow:auto;border:1px solid #D5DBE1;border-radius:8px;padding:6px;font-size:13px"></div>
      ${lbl('📦 Insumos')}<div id="fvIns" style="font-size:13px"></div>
      <div id="fvInsAdd" style="display:flex;gap:6px;align-items:center;margin-top:4px"><select class="inp-web" id="fvInsRep" style="flex:1">${D.rep.map((r) => `<option value="${esc(r.id_escritorio)}">${esc(r.codigo || '')} · ${esc(r.descripcion || '')} (stock ${esc(r.stock)})</option>`).join('')}</select>
        <input class="inp-web" id="fvInsCant" type="number" min="0" step="any" value="1" style="width:80px"><button class="btn-web sec" id="fvInsMas" type="button">➕ Agregar</button></div>
      ${nueva ? '' : '<p style="font-size:12px;color:#B9770E;margin:6px 0 0">Si cambias la fecha, la visita vuelve a ⏳ Pendiente de aprobación.</p>'}
      <div style="display:flex;gap:8px;margin-top:14px;justify-content:flex-end">
        <button class="btn-web sec" id="fvX">Cancelar</button><button class="btn-web prim" id="fvOk">💾 Guardar</button></div>`);
    U().$id('fvX').addEventListener('click', U().cerrarModal);
    // v4.25 · M2: tareas e insumos (solo si la visita aún no se realiza)
    let kw = (eqSel || {}).potencia_kw;
    const cerrada = ['EJECUTADA', 'REALIZADA', 'CANCELADA'].includes(String(v.estado || '').toUpperCase());
    let sel = nueva ? [comboDeTipo(tipoIni)].filter(Boolean) : actsDeVisita(v.id_escritorio);
    if (!nueva && !sel.length && comboDeTipo(tipoIni)) sel = [comboDeTipo(tipoIni)];
    let auto = comboDeTipo(tipoIni);
    const extras = nueva ? [] : insDeVisita(v.id_escritorio).filter((r) => r.origen !== 'RECETA').map((r) => ({ id: r.id, id_repuesto: r.id_repuesto, cantidad: r.cantidad, estado_ins: r.estado_ins }));
    const fijos = nueva ? [] : insDeVisita(v.id_escritorio).filter((r) => r.origen === 'RECETA' && !EDITABLE_INS.includes(r.estado_ins));
    const pintarActs = () => {
      U().$id('fvActs').innerHTML = D.act.map((a) => `<label style="display:flex;gap:6px;align-items:center;padding:2px 0${String(a.tipo).toUpperCase() === 'COMBO' ? ';font-weight:700' : ''}">
        <input type="checkbox" data-act="${esc(a.id_escritorio)}" ${sel.includes(a.id_escritorio) ? 'checked' : ''} ${cerrada ? 'disabled' : ''}>${String(a.tipo).toUpperCase() === 'COMBO' ? '📦 ' : ''}${esc(a.descripcion || '')}</label>`).join('') || '<i>Sin actividades en el catálogo</i>';
      U().$id('fvActs').querySelectorAll('[data-act]').forEach((c) => c.onchange = () => { sel = c.checked ? sel.concat(c.dataset.act) : sel.filter((x) => x !== c.dataset.act); pintarIns(); });
    };
    const pintarIns = () => {
      const des = insumosDeseados(sel, kw);
      const filas = Object.keys(des).map((idr) => { const r = repDe(idr); return `<tr><td>${esc(r.codigo || idr)}</td><td>${esc(r.descripcion || '')}</td><td style="text-align:right">${des[idr]}</td><td>de las tareas</td><td></td></tr>`; })
        .concat(fijos.map((r) => `<tr style="color:#777"><td>${esc(r.codigo)}</td><td>${esc(r.descripcion)}</td><td style="text-align:right">${esc(r.cantidad)}</td><td>${esc(r.estado_ins)} (ya en bodega)</td><td></td></tr>`))
        .concat(extras.map((x, i) => x.quitar ? '' : `<tr><td>${esc(repDe(x.id_repuesto).codigo || x.id_repuesto)}</td><td>${esc(repDe(x.id_repuesto).descripcion || '')}</td><td style="text-align:right">${esc(x.cantidad)}</td><td>agregado${x.estado_ins ? ' · ' + esc(x.estado_ins) : ''}</td>
          <td>${!cerrada && (!x.id || EDITABLE_INS.includes(x.estado_ins)) ? `<button class="btn-web mini sec" type="button" data-qx="${i}">✖</button>` : ''}</td></tr>`));
      U().$id('fvIns').innerHTML = filas.filter(Boolean).length ? `<table style="width:100%;border-collapse:collapse"><tr style="background:#EAF2F8"><th>Código</th><th>Insumo</th><th>Cant.</th><th>Origen</th><th></th></tr>${filas.join('')}</table>` : '<i>Sin insumos</i>';
      U().$id('fvIns').querySelectorAll('[data-qx]').forEach((b) => b.onclick = () => { const x = extras[Number(b.dataset.qx)]; if (x.id) x.quitar = true; else extras.splice(Number(b.dataset.qx), 1); pintarIns(); });
    };
    pintarActs(); pintarIns();
    if (nueva) U().$id('fvEq').addEventListener('change', () => {          // la receta depende de la potencia del equipo
      const e = D.eq.find((x) => (x.serie || x.id_escritorio) === U().$id('fvEq').value.trim().split(' — ')[0]);
      kw = (e || {}).potencia_kw; pintarIns();
    });
    if (cerrada) U().$id('fvInsAdd').style.display = 'none';
    U().$id('fvTi').addEventListener('change', () => {
      const c = comboDeTipo(U().$id('fvTi').value);
      if (auto && auto !== c) sel = sel.filter((x) => x !== auto);
      if (c && !sel.includes(c)) sel.push(c);
      auto = c; pintarActs(); pintarIns();
    });
    U().$id('fvInsMas').addEventListener('click', () => {
      const idr = U().$id('fvInsRep').value, cant = num(U().$id('fvInsCant').value);
      if (!idr || cant <= 0) { U().toast('⚠ Elige el insumo y la cantidad'); return; }
      extras.push({ id_repuesto: idr, cantidad: cant }); pintarIns();
    });
    U().$id('fvOk').addEventListener('click', async () => {
      if (!cerrada && !sel.length) { U().toast('⚠ Marca al menos una actividad'); return; }
      const fecha = U().$id('fvFe').value;
      if (!fecha) { U().toast('⚠ Indica la fecha'); return; }
      const row = { fecha_programada: fecha, hora: U().$id('fvHo').value || '', tipo_mantenimiento: U().$id('fvTi').value,
        observacion: U().$id('fvOb').value.trim(), contacto_cita: U().$id('fvCo').value.trim(), telefono_cita: U().$id('fvTe').value.trim(),
        actualizado: ahora(), sync_origen: 'WEB' };
      try {
        if (nueva) {
          const t = U().$id('fvEq').value.trim(), clave = t.split(' — ')[0];
          const e = D.eq.find((x) => (x.serie || x.id_escritorio) === clave);
          if (!e) { U().toast('⚠ Elige el equipo de la lista'); return; }
          Object.assign(row, { id_equipo: e.id, serie: e.serie || '', id_cliente: e.id_cliente || null, estado: 'PROGRAMADA',
            registrado_por: usuario(), fecha_registro: new Date().toLocaleString('sv-SE').slice(0, 16) });
          const r = await API.insert('visitas_programadas', row);
          const x = Array.isArray(r) ? r[0] : r;
          if (x && x.id_escritorio) await guardarDetalle(x.id_escritorio, sel, extras, kw, false);
          U().toast('✅ Visita ' + ((x && x.id_escritorio) || '') + ' creada · ⏳ pendiente de aprobación');
        } else {
          row.estado = U().$id('fvEs').value;
          await API.update('visitas_programadas', v.id, row);
          if (!cerrada && v.id_escritorio) await guardarDetalle(v.id_escritorio, sel, extras, kw, v.aprobacion === 'LIBERADA' && fecha === v.fecha_programada);
          U().toast(fecha !== v.fecha_programada ? '✅ Reprogramada · vuelve a ⏳ Pendiente' : '✅ Visita guardada');
        }
        U().cerrarModal(); sub = 'visitas'; V.programacion();
        try { if (typeof APROBACION !== 'undefined' && APROBACION.cargar) APROBACION.cargar(); } catch (e2) {}
      } catch (e) { U().toast('❌ ' + e.message); }
    });
  }

  // ── v4.25 · M6: 📅 Reprogramar una visita NO REALIZADA ─────────────
  function reprogramar(v) {
    if (!v) return;
    U().modal(`<h3>📅 Reprogramar ${esc(v.id_escritorio || '')}</h3>
      <p style="font-size:13px;color:#555">La visita no se realizó el ${esc(v.fecha_programada || '')}. Vuelve a PROGRAMADA con la nueva fecha y queda ⏳ Pendiente de aprobación.</p>
      <label style="font-size:12px;font-weight:700">Nueva fecha</label><input class="inp-web" id="rpFe" type="date" value="${esc(U().hoy())}">
      <label style="font-size:12px;font-weight:700;display:block;margin-top:8px">Motivo / nota</label><input class="inp-web" id="rpNo" value="">
      <div style="display:flex;gap:8px;margin-top:14px;justify-content:flex-end"><button class="btn-web sec" id="rpX">Cancelar</button><button class="btn-web prim" id="rpOk">📅 Reprogramar</button></div>`);
    U().$id('rpX').addEventListener('click', U().cerrarModal);
    U().$id('rpOk').addEventListener('click', async () => {
      const f = U().$id('rpFe').value;
      if (!f || f < U().hoy()) { U().toast('⚠ Elige una fecha de hoy en adelante'); return; }
      const nota = U().$id('rpNo').value.trim();
      try {
        await API.update('visitas_programadas', v.id, { estado: 'PROGRAMADA', fecha_programada: f, aprobacion: 'PENDIENTE', revisada: false,
          aprobado_por: null, aprobado_en: null, solicitado_por: usuario(), solicitud_en: null, rev_en: ahora(),
          observacion: [v.observacion, nota ? 'Reprogramada (' + (v.fecha_programada || '') + '): ' + nota : 'Reprogramada desde ' + (v.fecha_programada || '')].filter(Boolean).join(' · '),
          actualizado: ahora(), sync_origen: 'WEB' });
        U().toast('✅ ' + (v.id_escritorio || '') + ' reprogramada para ' + f + ' · ⏳ pendiente'); U().cerrarModal(); V.programacion();
      } catch (e) { U().toast('❌ ' + e.message); }
    });
  }

  // ── v4.25 · M4: revisión de la visita antes de pedir liberación ─────
  function problemas(v) {
    const err = [], av = [];
    if (!TIPOS.includes(tipoReal(v.tipo_mantenimiento))) err.push('tipo «' + (v.tipo_mantenimiento || '—') + '» no está en el catálogo');
    const acts = actsDeVisita(v.id_escritorio).length ? actsDeVisita(v.id_escritorio) : [comboDeTipo(v.tipo_mantenimiento)].filter(Boolean);
    if (!acts.length) err.push('sin actividades');
    else if (!actsDeVisita(v.id_escritorio).length) av.push('actividades tomadas del tipo (ábrela con ✎ y guarda para fijarlas)');
    if (acts.length && !insDeVisita(v.id_escritorio).length) av.push('sin insumos');
    return { err, av };
  }

  // ── 📨 Solicitar liberación (por día) ──────────────────────────────
  function solicitarLiberacion() {
    const m = {};
    D.vis.filter((v) => (v.aprobacion || 'PENDIENTE') === 'PENDIENTE' && (v.estado || 'PROGRAMADA') === 'PROGRAMADA')
      .forEach((v) => { const d = m[v.fecha_programada] = m[v.fecha_programada] || { n: 0, sol: '', err: [], av: [] }; d.n++; if (v.solicitado_por) d.sol = v.solicitado_por;
        const p = problemas(v); p.err.forEach((x) => d.err.push((v.id_escritorio || '') + ': ' + x)); p.av.forEach((x) => d.av.push((v.id_escritorio || '') + ': ' + x)); });
    const dias = Object.keys(m).sort();
    U().modal(`<h3>📨 Solicitar liberación</h3>
      <p style="font-size:13px;color:#555">Días con visitas ⏳ pendientes. Al solicitar, el supervisor o administrador recibe el aviso para revisar y liberar.</p>
      ${dias.length ? U().tabla(['Día', 'Pendientes', 'Solicitado por', 'Revisión', ''], dias.map((d) => [esc(d), m[d].n, esc(m[d].sol || '—'),
        (m[d].err.length ? '<span style="color:#C0392B">❌ ' + m[d].err.map(esc).join('<br>❌ ') + '</span>' : '<span style="color:#1E8449">✅ Completa</span>')
          + (m[d].av.length ? '<br><span style="color:#B9770E">⚠ ' + m[d].av.map(esc).join('<br>⚠ ') + '</span>' : ''),
        m[d].err.length ? '<small>Corrige con ✎</small>' : `<button class="btn-web mini prim" data-dia="${esc(d)}">📨 Solicitar</button>`])) : '<p>No hay visitas pendientes.</p>'}
      <div style="text-align:right;margin-top:12px"><button class="btn-web sec" id="slX">Cerrar</button></div>`);
    U().$id('slX').addEventListener('click', U().cerrarModal);
    document.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await API.rpc('visitas_solicitar', { p_fecha: b.dataset.dia, p_usuario: usuario() });
        U().toast('✅ Liberación solicitada para ' + b.dataset.dia); U().cerrarModal(); V.programacion();
      } catch (e) { U().toast('❌ ' + e.message); }
    }));
  }

  // ── 💬 WhatsApp (solo liberadas) ───────────────────────────────────
  function whatsapp(v) {
    if (!v || v.aprobacion !== 'LIBERADA') { U().toast('⚠ Solo visitas 🔓 Liberadas'); return; }
    const e = D.eqMap[v.id_equipo] || {}, cl = cliDe(v);
    const tel = v.telefono_cita || e.contacto_tel || cl.telefono || '';
    const L = ['*PROSOL — Visita programada*', 'Cliente: ' + (cl.razon_social || ''), 'Equipo: ' + eqTxt(e, v) + (v.serie ? ' · Serie ' + v.serie : ''),
      'Fecha: ' + (v.fecha_programada || '') + (v.hora ? ' · ' + v.hora : ''), 'Tipo: ' + (v.tipo_mantenimiento || '')];
    if (v.tecnico_asignado) L.push('Técnico: ' + v.tecnico_asignado);
    if (v.observacion) L.push('Tareas: ' + v.observacion);
    L.push('Código: ' + (v.id_escritorio || ''));
    const num = prompt('Número de WhatsApp (formato internacional):', tel);
    if (num == null) return;
    let d = String(num).replace(/\D/g, '');
    if (/^0\d{9}$/.test(d)) d = '593' + d.slice(1);          // celular de Ecuador 09… → +593 9…
    try { WA.enviar(d, L.join('\n')); } catch (er) { U().toast('⚠ ' + er.message); }
  }

  // ── 🖨 Informe (imprimir o guardar como PDF) ───────────────────────
  function informe(lista) {
    const filas = lista.map((v) => {
      const e = D.eqMap[v.id_equipo] || {}, cl = cliDe(v);
      return `<tr><td>${esc(v.id_escritorio || '')}</td><td>${esc(v.fecha_programada || '')} ${esc(v.hora || '')}</td><td>${esc(cl.razon_social || '')}</td>
        <td>${esc(eqTxt(e, v))}<br>${esc(v.serie || '')}</td><td>${esc(v.tipo_mantenimiento || '')}</td><td>${esc(estTxt(v))}</td>
        <td>${v.aprobacion === 'LIBERADA' ? 'Liberada' : 'Pendiente'}</td><td>${esc(v.tecnico_asignado || '')}</td><td>${esc(v.observacion || '')}</td></tr>`;
    }).join('');
    const w = window.open('', '_blank');
    if (!w) { U().toast('⚠ Permite ventanas emergentes para el informe'); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Informe de visitas programadas</title>
      <style>body{font-family:Arial,sans-serif;font-size:11px;margin:18px}h1{font-size:16px;margin:0}table{border-collapse:collapse;width:100%;margin-top:10px}
      th,td{border:1px solid #999;padding:4px;vertical-align:top}th{background:#1C2733;color:#fff}footer{margin-top:14px;font-size:10px;color:#555;text-align:center}
      @media print{button{display:none}}</style></head><body>
      <h1>PROSOL — Informe de visitas programadas</h1><div>Generado: ${esc(new Date().toLocaleString('es-EC'))} · ${lista.length} visita(s) · ${esc(usuario())}</div>
      <table><thead><tr><th>Código</th><th>Fecha</th><th>Cliente</th><th>Equipo</th><th>Tipo</th><th>Estado</th><th>Aprobación</th><th>Técnico</th><th>Observación</th></tr></thead>
      <tbody>${filas || '<tr><td colspan="9">Sin visitas.</td></tr>'}</tbody></table>
      <footer>Potenciado por ROCKENSY S.A. &amp; MIG — Tec. Master Luis Martínez Ibáñez</footer>
      <p><button onclick="print()">🖨 Imprimir / Guardar PDF</button></p></body></html>`);
    w.document.close();
  }

  // ── v4.25 · M5: 🧾 Hoja del día (para imprimir y firmar la autorización) ──
  function hojaDelDia(dia) {
    const f = prompt('Día de la hoja (AAAA-MM-DD):', dia);
    if (!f) return;
    const L = D.vis.filter((v) => v.fecha_programada === f && !['CANCELADA'].includes(String(v.estado || '').toUpperCase()))
      .sort((a, b) => (num(a.orden_ruta) - num(b.orden_ruta)) || String(a.hora || '').localeCompare(String(b.hora || '')));
    const tot = {};
    const bloques = L.map((v, i) => {
      const e = D.eqMap[v.id_equipo] || {}, cl = cliDe(v);
      const acts = actsDeVisita(v.id_escritorio).map((id) => esc(actDe(id).descripcion || id));
      const ins = insDeVisita(v.id_escritorio);
      ins.forEach((r) => { const k = (r.codigo || r.id_repuesto) + ' · ' + (r.descripcion || ''); tot[k] = (tot[k] || 0) + num(r.cantidad); });
      return `<div class="vis"><h2>${i + 1}. ${esc(v.id_escritorio || '')} · ${esc(cl.razon_social || '')}</h2>
        <table class="kv"><tr><td><b>Equipo</b></td><td>${esc(eqTxt(e, v))} · Serie ${esc(v.serie || '')}</td><td><b>Hora sugerida</b></td><td>${esc(v.hora || '—')}</td></tr>
        <tr><td><b>Tipo</b></td><td>${esc(v.tipo_mantenimiento || '')}</td><td><b>Técnico</b></td><td>${esc(v.tecnico_asignado || '—')}</td></tr>
        <tr><td><b>Contacto</b></td><td>${esc(v.contacto_cita || e.contacto_nombre || '')} ${esc(v.telefono_cita || e.contacto_tel || '')}</td><td><b>Aprobación</b></td><td>${v.aprobacion === 'LIBERADA' ? 'Liberada' : 'Pendiente'}</td></tr>
        <tr><td><b>Dirección</b></td><td colspan="3">${esc(e.direccion || cl.direccion || '')}</td></tr></table>
        <b>Actividades:</b> ${acts.length ? acts.join(' · ') : '<i>sin actividades</i>'}<br>
        <b>Insumos:</b> ${ins.length ? ins.map((r) => esc((r.codigo || '') + ' ' + (r.descripcion || '') + ' ×' + r.cantidad + ' (' + (r.estado_ins || '') + ')')).join(' · ') : '<i>sin insumos</i>'}
        ${v.observacion ? '<br><b>Observación:</b> ' + esc(v.observacion) : ''}</div>`;
    }).join('');
    const w = window.open('', '_blank');
    if (!w) { U().toast('⚠ Permite ventanas emergentes para la hoja'); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Hoja del día ${esc(f)}</title>
      <style>body{font-family:Arial,sans-serif;font-size:11px;margin:18px}h1{font-size:16px;margin:0}h2{font-size:13px;margin:0 0 4px;color:#1C2733}
      .vis{border:1px solid #999;border-radius:6px;padding:8px;margin:8px 0;page-break-inside:avoid}table{border-collapse:collapse;width:100%}
      .kv td{padding:2px 4px;vertical-align:top}.tot th,.tot td{border:1px solid #999;padding:3px}.tot th{background:#1C2733;color:#fff}
      .firmas{display:flex;gap:30px;margin-top:40px}.firmas div{flex:1;border-top:1px solid #000;text-align:center;padding-top:4px}
      footer{margin-top:14px;font-size:10px;color:#555;text-align:center}@media print{button{display:none}}</style></head><body>
      <h1>PROSOL — Hoja de programación del ${esc(f)}</h1><div>${L.length} visita(s) · Elaborada por ${esc(usuario())} · ${esc(new Date().toLocaleString('es-EC'))}</div>
      ${bloques || '<p>Sin visitas programadas ese día.</p>'}
      ${Object.keys(tot).length ? `<h2 style="margin-top:10px">Total de insumos del día</h2><table class="tot"><tr><th>Insumo</th><th>Cantidad</th></tr>${Object.keys(tot).sort().map((k) => `<tr><td>${esc(k)}</td><td style="text-align:right">${tot[k]}</td></tr>`).join('')}</table>` : ''}
      <div class="firmas"><div>Elaborado por<br>${esc(usuario())}</div><div>Autorizado por<br>(Supervisor / Administrador)</div><div>Recibido por<br>(Técnico)</div></div>
      <footer>Potenciado por ROCKENSY S.A. &amp; MIG — Tec. Master Luis Martínez Ibáñez</footer>
      <p><button onclick="print()">🖨 Imprimir / Guardar PDF</button></p></body></html>`);
    w.document.close();
  }

  // ── ⏰ Agenda preventiva ───────────────────────────────────────────
  async function pintarPreventiva(t) {
    const [ag] = await Promise.all([API.select('agenda_preventiva').catch(() => []), cargarBase()]);
    vigente(t);
    D.vis.forEach((v) => { if ((v.estado || 'PROGRAMADA') === 'PROGRAMADA' && otDe(v)) v.estado = 'EJECUTADA'; });
    const c = U().$id('progCuerpo');
    const ed = puedeEditar();
    const programadas = new Set(D.vis.filter((v) => (v.estado || 'PROGRAMADA') === 'PROGRAMADA')
      .map((v) => (D.eqMap[v.id_equipo] || {}).id_escritorio || v.serie));
    c.innerHTML = `<h2>⏰ Agenda preventiva</h2>
      <div class="toolbar" style="flex-wrap:wrap">
        <select id="apVer" class="inp-web" style="max-width:220px"><option value="30">Por vencer (30 días) + vencidos</option>
          <option value="V">Solo vencidos</option><option value="60">Por vencer (60 días) + vencidos</option><option value="T">Todos los equipos</option></select>
        <input id="apQ" class="inp-web" style="max-width:240px" placeholder="Buscar cliente, serie, ciudad…">
        <label style="font-size:12px"><input type="checkbox" id="apSin"> Ocultar los que ya tienen visita</label>
      </div>
      <p style="font-size:12px;color:#666;margin:0 0 6px">Calculada por el motor de reglas del escritorio (lo primero entre fecha y horas). Se actualiza en cada sincronización del escritorio.</p>
      <div id="apLista">${ag.length ? '' : 'Sin datos: la agenda se publica cuando el escritorio sincroniza con la versión v3.94.'}</div>`;
    if (!ag.length) return;
    const pintar = () => {
      const ver = U().$id('apVer').value, q = (U().$id('apQ').value || '').toLowerCase(), sin = U().$id('apSin').checked;
      const filas = ag.map((a) => Object.assign({}, a, { d: diasA(a.proximo) })).filter((a) => {
        const venc = a.d != null && a.d < 0;
        const okVer = ver === 'T' || (ver === 'V' ? venc : (venc || (a.d != null && a.d <= Number(ver))));
        return okVer && (!q || [a.cliente, a.serie, a.ciudad, a.zona, a.equipo].some((x) => String(x || '').toLowerCase().includes(q)))
          && (!sin || !programadas.has(a.id_escritorio));
      }).sort((x, y) => String(x.proximo || '').localeCompare(String(y.proximo || ''))).map((a) => {
        const venc = a.d != null && a.d < 0, ya = programadas.has(a.id_escritorio);
        return [`<span style="color:${venc ? '#E74C3C' : '#B9770E'};font-weight:700">${esc(a.proximo || '—')}</span>`,
          `<span style="color:${venc ? '#E74C3C' : 'inherit'}">${venc ? 'Vencido hace ' + (-a.d) + ' d' : 'En ' + a.d + ' d'}</span>`,
          esc(a.cliente || ''), esc(a.equipo || '') + '<br><small>' + esc(a.serie || '') + '</small>', esc([a.ciudad, a.zona].filter(Boolean).join(' · ')),
          esc(a.ultimo || '—'), esc(a.criterio || ''), esc(a.prox_tipo || ''), esc(a.situacion || ''),
          ya ? '<span style="color:#1E8449">📅 Programada</span>' : (ed ? `<button class="btn-web mini prim" data-prog="${esc(a.id_escritorio)}">📅 Programar</button>` : '')];
      });
      const L = U().$id('apLista');
      L.innerHTML = U().tabla(['Próximo', 'Días', 'Cliente', 'Equipo', 'Ciudad / zona', 'Último', 'Criterio', 'Tipo sugerido', 'Situación', ''], filas);
      L.querySelectorAll('[data-prog]').forEach((b) => b.addEventListener('click', () => {
        const a = ag.find((x) => x.id_escritorio === b.dataset.prog) || {};
        formVisita(null, { id_equipo_esc: a.id_escritorio, fecha: a.proximo && a.proximo >= U().hoy() ? a.proximo : U().hoy(),
          tipo: a.prox_tipo && TIPOS.includes(tipoReal(a.prox_tipo)) ? tipoReal(a.prox_tipo) : 'MANTENIMIENTO PREVENTIVO' });
      }));
    };
    ['apVer', 'apSin'].forEach((i) => U().$id(i).addEventListener('change', pintar));
    U().$id('apQ').addEventListener('input', pintar);
    pintar();
  }

  V._prog = { formVisita, whatsapp, informe };   // para pruebas
})();
