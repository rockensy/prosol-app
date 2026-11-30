/* PROSOL web PC y celular · lib/web_bodega.js (v4.10)
   «🏬 Bodega»: pantalla del perfil Bodega (usuario OPERADOR con el área BODEGA), en la web de PC y en el celular
   («🔐 Acceso administrador / bodega»). Reúne todo lo que el proceso le pide a bodega:
   · Contadores (por aprobar, por despachar, entregados sin confirmar, devoluciones, sin stock, bajo mínimo, reservas).
   · Secciones: bandeja por despachar · reservas · guías y entrega · devoluciones · recepción / entradas · stock y kardex ·
     reposición · conteo físico · agenda del día.
   · Bodega aprueba insumos adicionales; no edita costos ni precios; no ve Liquidación, Facturación ni Configuración.
   · Aviso «🏬 Bodega: N» en la barra superior (cada 60 s) y WhatsApp de bodega (lo registra el administrador).
   El stock solo cambia por movimientos (ENTRADA / AJUSTE) en inv_movimientos. Módulo fuera del IIFE base. */
(() => {
  const V = window.PROSOL_WEB_VISTAS = window.PROSOL_WEB_VISTAS || {};
  const U = () => PROSOL_WEB.util;
  const esc = (s) => U().ESC(s);
  const n = (x) => { const v = parseFloat(x); return isFinite(v) ? v : 0; };
  const g = (x) => String(Math.round(n(x) * 10000) / 10000);
  const pad = (x) => String(x).padStart(2, '0');
  const AHORA = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
  const HOY = () => AHORA().slice(0, 10);
  const INV = () => V._inventario;
  const rol = () => { try { const s = API.sesionNube && API.sesionNube(); return String((s && s.rol) || (window._prosolSesion || {}).perfil || '').toUpperCase(); } catch (e) { return ''; } };
  const usuario = () => { try { const s = API.sesionNube && API.sesionNube(); if (s && s.usuario) return s.usuario; } catch (e) {} const s = window._prosolSesion || {}; return s.usuario || s.nombre || 'web'; };
  const oper = () => !!(window.PROSOL_PERFIL && PROSOL_PERFIL.esOperador());   // v4.23 · O1: OPERADOR ve la bodega en consulta
  let turno = 0;

  async function contar() {
    const [ins, reps, res] = await Promise.all([INV().datosInsumos(), API.select('repuestos').catch(() => []), API.select('inv_reservas').catch(() => [])]);
    const R = INV().completar(reps.filter((r) => (r.estado || 'ACTIVO') === 'ACTIVO'), res);
    const e = (k) => ins.filter((f) => f.estado_ins === k).length;
    return { ins, R, res,
      k: { apr: e('POR_APROBAR'), desp: ins.filter((f) => ['SOLICITADO', 'NO_RECIBIDO'].includes(f.estado_ins)).length, conf: e('ENTREGADO'),
           dev: ins.filter((f) => f._dev > 0).length, sin: ins.filter((f) => n(f.falta_stock) > 0 && f.estado_ins === 'SOLICITADO').length,
           bajo: R.filter((r) => r._sit === 'REPONER').length, resv: res.filter((r) => ['RESERVADA', 'CONFIRMADA'].includes(r.estado)).length } };
  }

  V.bodega = async () => {
    const main = U().$id('main');
    if (!API.hayNube()) { main.innerHTML = '<div class="card"><h2>🏬 Bodega</h2><p>☁ Sin conexión a la nube.</p></div>'; return; }
    const t = ++turno;
    const nom = (window._prosolSesion || {}).nombre || usuario();
    main.innerHTML = `<div class="card bod-cab"><div><h2 style="margin:0">🏬 Bodega</h2><div style="font-size:13px;color:#566573">${esc(nom)} · ${esc(HOY())}${oper() ? ' · <b>solo consulta</b> (reservas habilitadas)' : ''}</div></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn-web sec" id="bdAct">⟳ Actualizar</button><button class="btn-web sec" id="bdWa">📲 WhatsApp de bodega</button></div></div>
      <div class="bod-kpis" id="bdKpi">Cargando…</div>
      <div class="card"><h3>Funciones de bodega</h3><div class="bod-grid" id="bdSec"></div></div>`;
    const SEC = [
      ['desp', '📥', 'Bandeja por despachar', 'Insumos aprobados por visita'],
      ['res', '🔖', 'Reservas', 'Confirmar o liberar'],
      ['gui', '🚚', 'Guías y entrega', 'Guía de remisión, PDF'],
      ['dev', '↩', 'Devoluciones', 'Sobrantes del técnico'],
      ['rec', '📦', 'Recepción / entradas', 'Ingreso de mercadería'],
      ['stk', '📊', 'Stock y kardex', 'Consulta y movimientos'],
      ['repo', '⚠', 'Reposición', 'Bajo mínimo · pedido sugerido'],
      ['cnt', '📋', 'Conteo físico', 'Ajuste con motivo'],
      ['age', '🗓', 'Agenda del día', 'Visitas que piden material']].filter(([k]) => !(oper() && ['gui', 'rec', 'cnt'].includes(k)));   // v4.23: el OPERADOR no hace guías, entradas ni conteo
    U().$id('bdSec').innerHTML = SEC.map(([k, ic, tt, st]) => `<button class="bod-sec" data-s="${k}"><span class="bod-ic">${ic}</span><b>${tt}</b><small>${st}</small></button>`).join('');
    U().$id('bdSec').querySelectorAll('[data-s]').forEach((b) => b.onclick = () => abrir(b.dataset.s));
    U().$id('bdAct').onclick = () => V.bodega();
    U().$id('bdWa').onclick = dlgWa;
    let d; try { d = await contar(); } catch (e) { if (t === turno) U().$id('bdKpi').innerHTML = '<div class="card">❌ ' + esc(e.message) + '</div>'; return; }
    if (t !== turno || !document.getElementById('bdKpi')) return;
    const K = [['apr', '⏸ Por aprobar', d.k.apr, 'ins:POR_APROBAR', '#B9770E'], ['desp', '📥 Por despachar', d.k.desp, 'ins:POR_DESPACHAR', '#1F618D'],
      ['conf', '📦 Entregados sin confirmar', d.k.conf, 'ins:SIN_CONFIRMAR', '#566573'], ['dev', '↩ Devoluciones pendientes', d.k.dev, 'ins:DEVOLUCIONES', '#7D3C98'],
      ['sin', '⛔ Sin stock', d.k.sin, 'ins:SIN_STOCK', '#A93226'], ['bajo', '⚠ Bajo mínimo', d.k.bajo, 'repo', '#A93226'], ['resv', '🔖 Reservas activas', d.k.resv, 'res', '#117864']];
    U().$id('bdKpi').innerHTML = K.map(([k, tt, v, dest, col]) => `<button class="bod-kpi${v ? ' on' : ''}" data-k="${dest}" style="--c:${col}"><span>${v}</span>${tt}</button>`).join('');
    U().$id('bdKpi').querySelectorAll('[data-k]').forEach((b) => b.onclick = () => {
      const k = b.dataset.k;
      if (k.startsWith('ins:')) window.PROSOL_INV_WEB.ir('ins', { filtro: k.slice(4) });
      else abrir(k);
    });
    pintarAviso(d.k);
  };

  function abrir(s) {
    const I = window.PROSOL_INV_WEB;
    if (s === 'desp') return I.ir('ins', { filtro: 'POR_DESPACHAR' });
    if (s === 'dev') return I.ir('ins', { filtro: 'DEVOLUCIONES' });
    if (s === 'res') return I.ir('res');
    if (s === 'gui') return I.ir('gui');
    if (s === 'stk') return I.ir('rep', { repo: false });
    if (s === 'repo') return I.ir('rep', { repo: true });
    if (s === 'rec' && !oper()) return recepcion();
    if (s === 'cnt' && !oper()) return conteo();
    if (s === 'age') return agenda();
  }
  const cab = (tt) => `<div class="card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn-web sec" id="bdVolver">← Panel de bodega</button><b>${tt}</b></div>`;
  const volver = () => { const b = U().$id('bdVolver'); if (b) b.onclick = () => PROSOL_WEB.ir('bodega'); };

  // ── Recepción / entradas: varias líneas, un movimiento ENTRADA por línea ─────────────
  async function recepcion() {
    const main = U().$id('main'), t = ++turno;
    main.innerHTML = cab('📦 Recepción / entradas') + '<div class="card" id="rcC">Cargando…</div>';
    volver();
    const reps = (await API.select('repuestos').catch(() => [])).filter((r) => (r.estado || 'ACTIVO') === 'ACTIVO' && (r.clase || 'REPUESTO') === 'REPUESTO')
      .sort((a, b) => String(a.descripcion).localeCompare(String(b.descripcion)));
    if (t !== turno || !document.getElementById('rcC')) return;
    const L = [];
    U().$id('rcC').innerHTML = `<div class="grid2"><div><label class="bod-l">Proveedor / origen</label><input class="inp-web" id="rcPro" placeholder="ej. Generac, proveedor local"></div>
      <div><label class="bod-l">Documento (factura / guía del proveedor)</label><input class="inp-web" id="rcDoc"></div></div>
      <div class="bod-fila"><div style="flex:3;min-width:200px"><label class="bod-l">Repuesto</label><input class="inp-web" id="rcRep" list="rcLista" placeholder="Código o descripción">
        <datalist id="rcLista">${reps.map((r) => `<option value="${esc((r.codigo || r.id_escritorio) + ' — ' + (r.descripcion || ''))}">`).join('')}</datalist></div>
        <div style="flex:1;min-width:90px"><label class="bod-l">Cantidad</label><input class="inp-web" id="rcCan" type="number" step="any" min="0"></div>
        <button class="btn-web sec" id="rcAdd" style="align-self:flex-end">➕ Agregar</button></div>
      <div id="rcErr" class="bod-err"></div><div id="rcL"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="btn-web prim" id="rcOk">✔ Registrar entradas</button></div>
      <h3 style="margin-top:16px">Entradas de hoy</h3><div id="rcHoy">Cargando…</div>`;
    const err = (m) => { U().$id('rcErr').textContent = m || ''; };
    const pintar = () => {
      U().$id('rcL').innerHTML = U().tabla(['Código', 'Descripción', 'Stock', 'Cantidad', ''], L.map((x, i) => [esc(x.r.codigo || ''), esc(x.r.descripcion || ''), g(x.r.stock), g(x.c),
        `<button class="btn-web mini sec" data-q="${i}">✖</button>`]));
      U().$id('rcL').querySelectorAll('[data-q]').forEach((b) => b.onclick = () => { L.splice(+b.dataset.q, 1); pintar(); });
    };
    U().$id('rcAdd').onclick = () => {
      const q = U().$id('rcRep').value.trim(), c = parseFloat(U().$id('rcCan').value);
      const cod = q.split(' — ')[0].trim();
      const r = reps.find((x) => (x.codigo || x.id_escritorio) === cod) || reps.find((x) => String(x.descripcion || '').toUpperCase() === q.toUpperCase());
      if (!r) return err('Elija un repuesto de la lista.');
      if (!(c > 0)) return err('La cantidad debe ser mayor a 0.');
      err(''); const ya = L.find((x) => x.r.id === r.id); if (ya) ya.c += c; else L.push({ r, c });
      U().$id('rcRep').value = ''; U().$id('rcCan').value = ''; pintar();
    };
    U().$id('rcOk').onclick = async () => {
      if (!L.length) return err('Agregue al menos un repuesto.');
      const pro = U().$id('rcPro').value.trim(), doc = U().$id('rcDoc').value.trim();
      if (!pro && !doc) return err('Indique el proveedor o el documento.');
      U().$id('rcOk').disabled = true;
      try {
        for (const x of L) await INV().movimiento(x.r.id_escritorio, 'ENTRADA', x.c, 'Recepción' + (pro ? ' · ' + pro : ''), doc);
        U().toast('✅ ' + L.length + ' entrada(s) registradas'); recepcion();
      } catch (e) { U().$id('rcOk').disabled = false; err('❌ ' + e.message); }
    };
    pintar();
    const R = {}; reps.forEach((r) => { R[r.id_escritorio] = r; });
    const mv = (await API.select('inv_movimientos', { fecha: HOY(), tipo: 'ENTRADA' }).catch(() => [])) || [];
    if (!document.getElementById('rcHoy')) return;
    U().$id('rcHoy').innerHTML = U().tabla(['Código', 'Descripción', 'Cantidad', 'Saldo', 'Motivo', 'Documento'],
      mv.map((m) => [esc((R[m.id_repuesto] || {}).codigo || m.id_repuesto || ''), esc((R[m.id_repuesto] || {}).descripcion || ''), g(m.cantidad), g(m.saldo), esc(m.motivo || ''), esc(m.referencia || '')]));
  }

  // ── Conteo físico: hoja para contar, diferencias y ajuste (AJUSTE fija el saldo) con motivo ──────────
  async function conteo() {
    const main = U().$id('main'), t = ++turno;
    main.innerHTML = cab('📋 Conteo físico') + '<div class="card" id="cfC">Cargando…</div>';
    volver();
    const reps = (await API.select('repuestos').catch(() => [])).filter((r) => (r.estado || 'ACTIVO') === 'ACTIVO' && (r.clase || 'REPUESTO') === 'REPUESTO')
      .sort((a, b) => String(a.ubicacion || '').localeCompare(String(b.ubicacion || '')) || String(a.descripcion).localeCompare(String(b.descripcion)));
    if (t !== turno || !document.getElementById('cfC')) return;
    const C = {};
    U().$id('cfC').innerHTML = `<div class="toolbar" style="flex-wrap:wrap"><input class="inp-web" id="cfQ" placeholder="Buscar código, descripción o ubicación" style="min-width:220px">
      <button class="btn-web sec" id="cfImp">🖨 Hoja de conteo</button></div>
      <p style="font-size:12px;color:#566573;margin:4px 0">Escriba lo contado solo en los ítems que revisó. Las diferencias se ajustan con un movimiento «AJUSTE» y su motivo.</p>
      <div id="cfL"></div><div id="cfRes" style="font-weight:700;margin:6px 0"></div>
      <label class="bod-l">Motivo del ajuste</label><input class="inp-web" id="cfMot" value="Conteo físico ${HOY()}">
      <div id="cfErr" class="bod-err"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="btn-web prim" id="cfOk">✔ Aplicar ajustes</button></div>`;
    const lista = () => { const q = U().$id('cfQ').value.trim().toUpperCase(); return reps.filter((r) => !q || [r.codigo, r.descripcion, r.ubicacion].join(' ').toUpperCase().includes(q)); };
    const difs = () => reps.filter((r) => C[r.id] !== undefined && C[r.id] !== '' && Math.abs(n(C[r.id]) - n(r.stock)) > 1e-9);
    const resumen = () => { const D = difs(); U().$id('cfRes').textContent = Object.keys(C).filter((k) => C[k] !== '').length + ' contado(s) · ' + D.length + ' con diferencia'; };
    const dif = (r) => { const c = C[r.id], d = c === undefined || c === '' ? '' : Math.round((n(c) - n(r.stock)) * 10000) / 10000;
      return d === '' ? '' : `<b style="color:${d ? '#A93226' : '#1E8449'}">${d > 0 ? '+' : ''}${g(d)}</b>`; };
    const pintar = () => {
      U().$id('cfL').innerHTML = U().tabla(['Ubicación', 'Código', 'Descripción', 'Unidad', 'Sistema', 'Contado', 'Diferencia'], lista().map((r) => {
        const c = C[r.id];
        return [esc(r.ubicacion || ''), esc(r.codigo || ''), esc(r.descripcion || ''), esc(r.unidad || ''), g(r.stock),
          `<input class="inp-web" type="number" step="any" min="0" data-c="${r.id}" value="${c === undefined ? '' : esc(c)}" style="width:90px">`,
          `<span data-d="${r.id}">${dif(r)}</span>`];
      }));
      // se actualiza solo la celda de la diferencia (sin repintar la tabla mientras se escribe)
      U().$id('cfL').querySelectorAll('[data-c]').forEach((x) => { x.oninput = x.onchange = () => {
        C[x.dataset.c] = x.value; const r = reps.find((y) => String(y.id) === x.dataset.c), cel = U().$id('cfL').querySelector(`[data-d="${x.dataset.c}"]`);
        if (r && cel) cel.innerHTML = dif(r); resumen(); }; });
      resumen();
    };
    U().$id('cfQ').oninput = pintar;
    U().$id('cfImp').onclick = () => INV().imprimir('Hoja de conteo físico ' + HOY(), `<table><thead><tr><th>Ubicación</th><th>Código</th><th>Descripción</th><th>Unidad</th><th>Contado</th><th>Observación</th></tr></thead><tbody>${lista().map((r) => `<tr><td>${esc(r.ubicacion || '')}</td><td>${esc(r.codigo || '')}</td><td>${esc(r.descripcion || '')}</td><td>${esc(r.unidad || '')}</td><td style="width:70px"></td><td style="width:140px"></td></tr>`).join('')}</tbody></table>`);
    U().$id('cfOk').onclick = async () => {
      const D = difs(), mot = U().$id('cfMot').value.trim(), e = U().$id('cfErr');
      if (reps.some((r) => C[r.id] !== undefined && C[r.id] !== '' && !(n(C[r.id]) >= 0))) { e.textContent = 'Hay cantidades no válidas.'; return; }
      if (!D.length) { e.textContent = 'No hay diferencias que ajustar.'; return; }
      if (mot.length < 3) { e.textContent = 'Escriba el motivo del ajuste.'; return; }
      if (!confirm('Se ajustarán ' + D.length + ' ítem(s) al valor contado. ¿Continuar?')) return;
      U().$id('cfOk').disabled = true;
      try {
        for (const r of D) await INV().movimiento(r.id_escritorio, 'AJUSTE', n(C[r.id]), mot + ' (sistema ' + g(r.stock) + ' → contado ' + g(C[r.id]) + ')', 'CONTEO ' + usuario());
        U().toast('✅ ' + D.length + ' ajuste(s) aplicados'); conteo();
      } catch (er) { U().$id('cfOk').disabled = false; e.textContent = '❌ ' + er.message; }
    };
    pintar();
  }

  // ── Agenda del día: visitas programadas de la fecha y el estado de sus insumos ──────────
  async function agenda() {
    const main = U().$id('main'), t = ++turno;
    main.innerHTML = cab('🗓 Agenda de bodega') + `<div class="card"><div class="toolbar" style="flex-wrap:wrap"><input class="inp-web" id="agF" type="date" value="${HOY()}" style="width:auto">
      <button class="btn-web sec" id="agDesp">🗓 Despacho del día</button></div><div id="agL">Cargando…</div></div>`;
    volver();
    const [ins, vis, cls] = await Promise.all([INV().datosInsumos(), API.select('visitas_programadas').catch(() => []), API.select('clientes').catch(() => [])]);
    if (t !== turno || !document.getElementById('agL')) return;
    const Ci = {}; cls.forEach((c) => { Ci[c.id] = c; });
    const pintar = () => {
      const f = U().$id('agF').value;
      const L = vis.filter((v) => v.fecha_programada === f && !['ANULADA', 'CANCELADA'].includes(String(v.estado || '').toUpperCase()))
        .sort((a, b) => String(a.hora || '').localeCompare(String(b.hora || '')));
      U().$id('agL').innerHTML = U().tabla(['Hora', 'Cliente', 'Serie', 'Tipo', 'Técnico', 'Insumos', 'Estado de bodega'], L.map((v) => {
        const I = ins.filter((x) => x.id_visita === v.id_escritorio && x.estado_ins !== 'ANULADO');
        const c = (k) => I.filter((x) => x.estado_ins === k).length;
        const pend = c('POR_APROBAR'), desp = c('SOLICITADO') + c('NO_RECIBIDO');
        const est = !I.length ? '<span style="color:#888">Sin insumos</span>' : pend ? `<b style="color:#B9770E">⏸ ${pend} por aprobar</b>` : desp ? `<b style="color:#1F618D">📥 ${desp} por despachar</b>` : '<b style="color:#1E8449">✅ Despachado</b>';
        return [esc(v.hora || ''), esc((Ci[v.id_cliente] || {}).razon_social || ''), esc(v.serie || ''), esc(v.tipo_mantenimiento || ''), esc(v.tecnico_asignado || ''),
          esc(I.map((x) => g(x.cantidad) + ' × ' + (x.descripcion || '')).join(' · ')), est];
      }));
    };
    U().$id('agF').onchange = pintar;
    U().$id('agDesp').onclick = () => window.PROSOL_INV_WEB.despachoDia();
    pintar();
  }

  // ── WhatsApp de bodega (lo registra el administrador; se usa para el aviso de insumos aprobados) ──────
  async function dlgWa() {
    const tel = await INV().telBodega(), adm = rol() === 'ADMIN';
    U().modal(`<h3>📲 WhatsApp de bodega</h3><p style="font-size:13px;margin:0 0 6px">Al aprobar insumos, quien aprueba puede avisar a este número.</p>
      <input class="inp-web" id="bwT" value="${esc(tel)}" ${adm ? '' : 'disabled'} placeholder="ej. 0991234567">
      ${adm ? '' : '<p style="font-size:12px;color:#566573">Solo el administrador lo cambia.</p>'}<div id="bwE" class="bod-err"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="btn-web sec" id="bwX">Cerrar</button>${adm ? '<button class="btn-web prim" id="bwOk">💾 Guardar</button>' : ''}</div>`);
    U().$id('bwX').onclick = U().cerrarModal;
    if (adm) U().$id('bwOk').onclick = async () => {
      const v = U().$id('bwT').value.trim();
      if (v && String(v).replace(/\D/g, '').length < 9) { U().$id('bwE').textContent = 'Número no válido.'; return; }
      try { await API.rpc('config_bodega_wa_guardar', { p_tel: v }); U().toast('✅ WhatsApp de bodega guardado'); U().cerrarModal(); }
      catch (e) { U().$id('bwE').textContent = '❌ ' + e.message; }
    };
  }

  // ── Aviso en la barra superior para el perfil Bodega ────────────────────────────
  function pintarAviso(k) {
    const top = document.querySelector('header.topbar'); if (!top) return;
    let b = document.getElementById('btnBodega');
    const tot = k.apr + k.desp + k.dev;
    if (!b) {
      b = document.createElement('button'); b.id = 'btnBodega'; b.type = 'button'; b.className = 'btn-web';
      b.style.cssText = 'margin-right:8px;white-space:nowrap;background:#1F618D;color:#fff;border:0;font-weight:700';
      b.onclick = () => PROSOL_WEB.ir('bodega');
      const ref = document.getElementById('btnBuscarTop') || document.getElementById('userBadge');
      if (ref && ref.parentNode) ref.parentNode.insertBefore(b, ref); else top.appendChild(b);
    }
    b.textContent = '🏬 Bodega: ' + tot; b.title = k.apr + ' por aprobar · ' + k.desp + ' por despachar · ' + k.dev + ' devoluciones';
    b.style.display = tot ? '' : 'none';
  }
  async function aviso() {
    if (!(API.esBodega && API.esBodega()) || !document.querySelector('#nav button') || !API.hayNube()) return;
    try { pintarAviso((await contar()).k); } catch (e) {}
  }
  // v4.11 · celular: si en el ingreso de campo se elige un usuario de BODEGA (ej. «Galo Arce»), entra directo a su panel
  // de Bodega (mismo ingreso que «🔐 Acceso administrador / bodega») en vez del modo campo de los técnicos.
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('#btn-entrar'); if (!b) return;
    const usr = ((document.getElementById('login-tecnico') || {}).value || '').trim();
    const clave = (document.getElementById('login-clave') || {}).value || '';
    let reg = null; try { reg = (JSON.parse(localStorage.getItem('prosol_usuarios_ingreso') || '[]') || []).find((x) => x.usuario === usr); } catch (er) {}
    const bod = reg && String(reg.perfil || '').toUpperCase() !== 'ADMIN' && String(reg.areas || '').toUpperCase().split(',').map((x) => x.trim()).includes('BODEGA');
    if (!bod || !clave || typeof PROSOL_WEB === 'undefined' || !PROSOL_WEB.abrirLoginAdmin) return;
    e.stopPropagation(); e.preventDefault();
    document.getElementById('login-clave').value = '';
    PROSOL_WEB.abrirLoginAdmin();
    setTimeout(() => {
      const u = document.getElementById('wl_user'), c = document.getElementById('wl_pass'), ok = document.getElementById('wl_btn');
      if (u && c && ok) { u.value = usr; c.value = clave; ok.click(); }
    }, 60);
  }, true);
  window.PROSOL_BOD_WEB = { aviso, contar };
  setInterval(() => { aviso().catch(() => {}); }, 60000);
  const _ab = setInterval(() => { if (document.querySelector('#nav button')) { clearInterval(_ab); aviso().catch(() => {}); } }, 1500);
})();
