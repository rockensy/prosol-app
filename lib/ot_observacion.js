/* PROSOL · lib/ot_observacion.js (v4.61) — v4.61 (orden de Luis 29/12): se quita el aviso flotante «⚠ OT en observación (n)» en web y celular.
   v4.47 — v4.47 (H3, aprobado 15/12): «✏ Editar y corregir» en cada alerta (N° físico, fecha,
   serie elegida de Equipos, cliente y valor) · «✔ Cerrar alerta» cuando no hay segunda OT · cambios subidos por el escritorio
   (📥 aceptar / ✔ mantener lo de la web). Toda alerta pendiente tiene al menos una acción.
   v4.46 — Protección de la OT física (aprobado por Luis 14/12, G1–G8).
   · G3: aviso «⚠ OT en observación (n)» y pantalla para corregirlas por el sistema: ✔ Confirmar válida · ✏ Corregir N° físico ·
     🔗 Es la misma (unir) · 🗑 Descartar duplicado · 💰 Corregir liquidación. Web: administrador o supervisor. Celular: solo ADMIN.
   · G6: en el celular, al escribir el N° de OT física avisa enseguida si ese número ya existe (antes de enviar).
   La nube decide y registra todo (ot_observacion_resolver). Módulo fuera del IIFE base: window.PROSOL_OBS. */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (f) => { const m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : (f || '—'); };
  const TIPOS = { CODIGO_REPETIDO: 'Código de sistema repetido', FISICA_REPETIDA: 'N° de OT física repetido', DUPLICADO_UNIDO: 'Duplicado unido',
                  CAMBIO_NUMERO: 'N° físico corregido', CAMBIO_ESCRITORIO: 'Dato distinto subido por el escritorio' };
  let puede = null, cuenta = 0, ultimo = 0;

  function rol() { try { const s = API.sesionNube && API.sesionNube(); return String((s && s.rol) || '').toUpperCase(); } catch (e) { return ''; } }
  // web PC: el panel principal (#main) está visible y con contenido; si no, es la app de campo (celular)
  function esCelular() { const m = document.getElementById('main'); return !(m && m.offsetParent !== null && m.childElementCount > 0); }
  async function habilitado() {
    if (!API.hayNube() || !rol()) return false;
    if (esCelular()) return rol() === 'ADMIN';                     // celular: solo ADMIN
    if (puede === null) { try { puede = !!(await API.rpc('puede_aprobar', {})); } catch (e) { puede = false; } }
    return puede || rol() === 'ADMIN';
  }

  function pastilla() {
    let b = document.getElementById('obsPill');
    if (!b) {
      b = document.createElement('button'); b.id = 'obsPill'; b.type = 'button';
      b.style.cssText = 'position:fixed;right:12px;bottom:74px;z-index:9998;background:#C0392B;color:#fff;border:none;border-radius:20px;' +
        'padding:9px 14px;font-weight:700;font-size:14px;box-shadow:0 2px 6px rgba(0,0,0,.3);cursor:pointer;display:none';
      b.addEventListener('click', abrir);
      document.body.appendChild(b);
    }
    return b;
  }
  async function revisar() {
    return;   // v4.61 (orden de Luis 29/12): sin aviso flotante «OT en observación» en web y celular; las alertas siguen en la nube
    try {
      if (!(await habilitado())) { pastilla().style.display = 'none'; return; }
      if (Date.now() - ultimo > 55000) { cuenta = Number(await API.rpc('ot_observacion_pendientes', {})) || 0; ultimo = Date.now(); }
      const b = pastilla(); b.textContent = '⚠ OT en observación (' + cuenta + ')'; b.style.display = cuenta > 0 ? '' : 'none';
    } catch (e) { /* sin red o sin sesión: se reintenta */ }
  }

  function cerrar() { const f = document.getElementById('obsFondo'); if (f) f.remove(); }
  const ficha = (t, o) => !o ? '<div style="color:#7f8c8d">' + t + ': —</div>' :
    `<div><b>${t}:</b> N° ${esc(o.numero_ot)} · ${esc(o.codigo || 'sin código')} · ${fmt(o.fecha)} · serie ${esc(o.serie || '—')} · ${esc(o.cliente || '')} · $${Number(o.valor || 0)}${o.liq ? ' · <b>Liq. ' + esc(o.liq) + '</b>' : ''}</div>`;

  async function abrir() {
    cerrar();
    const f = document.createElement('div'); f.id = 'obsFondo';
    f.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;overflow:auto;padding:12px';
    f.innerHTML = `<div style="background:#fff;color:#1b2631;max-width:980px;margin:0 auto;border-radius:12px;padding:14px 16px;font-size:14px">
      <h3 style="margin:0 0 6px;color:#922B21">⚠ OT en observación</h3>
      <div style="font-size:12px;color:#566573">La OT física es la que manda. Estas órdenes chocan con otra (código o N° repetido) y no entran a liquidación hasta corregirlas aquí.</div>
      <div style="margin:8px 0"><label style="font-size:13px"><input type="checkbox" id="obsTodas"> Ver también las resueltas</label>
      <button type="button" id="obsCerrar" style="float:right;padding:6px 12px">Cerrar</button></div><div id="obsLista">Cargando…</div></div>`;
    document.body.appendChild(f);
    f.querySelector('#obsCerrar').onclick = cerrar;
    f.querySelector('#obsTodas').onchange = pintar;
    await pintar();
  }

  async function pintar() {
    const cont = document.getElementById('obsLista'); if (!cont) return;
    let lista = [];
    try { lista = await API.rpc('ot_observacion_lista', { p_todas: !!document.getElementById('obsTodas').checked }) || []; }
    catch (e) { cont.textContent = '⚠ ' + (e.message || e); return; }
    if (!lista.length) { cont.innerHTML = '<div style="padding:10px;color:#1E8449">✅ No hay OT en observación.</div>'; return; }
    cont.innerHTML = lista.map((a) => {
      const pend = a.estado === 'PENDIENTE';
      const bt = (acc, txt, extra) => `<button type="button" data-a="${acc}" data-id="${a.id}" style="margin:4px 6px 0 0;padding:7px 10px;border-radius:8px;border:1px solid #0b3d6e;background:${extra || '#fff'};cursor:pointer">${txt}</button>`;
      const cambio = a.tipo === 'CAMBIO_ESCRITORIO';
      const acciones = !pend ? '' : [
        (a.obs || a.ref) ? bt('EDITAR', '✏ Editar y corregir', '#EBF5FB') : '',
        cambio && a.ref ? bt('ACEPTAR_ESCRITORIO', '📥 Aceptar dato del escritorio') : '',
        cambio ? bt('CERRAR', '✔ Mantener lo de la web') : '',
        !cambio && !a.obs ? bt('CERRAR', '✔ Cerrar alerta (no hay segunda OT)') : '',
        a.obs && a.obs.liq && a.ref && !a.ref.liq ? bt('CORREGIR_LIQUIDACION', '💰 Corregir liquidación', '#FEF5E7') : '',
        a.obs ? bt('CONFIRMAR', '✔ Confirmar válida') : '', a.obs ? bt('CORREGIR_NUMERO', '✏ Corregir N° físico') : '',
        a.obs && a.ref ? bt('UNIR', '🔗 Es la misma (unir)') : '', a.obs && !a.obs.liq ? bt('DESCARTAR', '🗑 Descartar duplicado') : ''].join('');
      const llego = a.llego && (cambio || !a.obs) && pend ? `<div style="color:#7D3C98"><b>Llegó (no se aplicó):</b> N° ${esc(a.llego.numero_ot || '—')} · ${fmt(a.llego.fecha)} · serie ${esc(a.llego.serie || '—')}${a.llego.cliente ? ' · ' + esc(a.llego.cliente) : ''}</div>` : '';
      return `<div style="border:1px solid ${pend ? '#E59866' : '#d5dbdb'};background:${pend ? '#FDF2E9' : '#F8F9F9'};border-radius:10px;padding:10px;margin:8px 0">
        <div><b>#${a.id} · ${esc(TIPOS[a.tipo] || a.tipo)}</b> · ${esc(String(a.creado || '').slice(0, 16).replace('T', ' '))} · ${pend ? '<b style="color:#C0392B">PENDIENTE</b>' : 'resuelta'}</div>
        ${cambio ? ficha('OT', a.ref) : (a.obs || !pend ? ficha('OT en observación', a.obs) : '<div style="color:#7f8c8d">OT en observación: no se creó una segunda OT</div>') + ficha('Choca con', a.ref)}${llego}
        <div style="font-size:12px;color:#566573;margin-top:4px">${esc(a.motivo || '')}</div>
        ${a.resolucion ? '<div style="font-size:12px;color:#1E8449">✔ ' + esc(a.resolucion) + (a.resuelto_por ? ' · ' + esc(a.resuelto_por) : '') + '</div>' : ''}
        <div>${acciones}</div><div id="obsEd${a.id}"></div></div>`;
    }).join('');
    LISTA = lista;
    cont.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => b.dataset.a === 'EDITAR' ? editor(+b.dataset.id) : resolver(+b.dataset.id, b.dataset.a));
  }
  let LISTA = [];

  // H3 · herramienta de edición y corrección (la nube valida: N° no repetido, serie registrada en Equipos; todo queda registrado)
  function editor(id) {
    const a = LISTA.find((x) => x.id === id); const box = document.getElementById('obsEd' + id); if (!a || !box) return;
    if (box.innerHTML) { box.innerHTML = ''; return; }
    const ots = [a.obs && a.obs.id ? ['obs', 'OT en observación', a.obs] : null, a.ref && a.ref.id ? ['ref', a.tipo === 'CAMBIO_ESCRITORIO' ? 'OT' : 'OT original', a.ref] : null].filter(Boolean);
    const inp = 'padding:7px;border:1px solid #aab7b8;border-radius:6px;font-size:14px;width:100%;box-sizing:border-box';
    box.innerHTML = `<div style="margin-top:8px;padding:10px;border:1px solid #2E86C1;border-radius:8px;background:#fff">
      <div style="font-weight:700;margin-bottom:6px">✏ Editar y corregir</div>
      ${ots.length > 1 ? '<div style="margin-bottom:6px">OT a corregir: ' + ots.map((t, i) => `<label style="margin-right:12px"><input type="radio" name="obsQ${id}" value="${t[0]}"${i === 0 ? ' checked' : ''}> ${t[1]} (N° ${esc(t[2].numero_ot)} · ${esc(t[2].codigo || '')})</label>`).join('') + '</div>' : `<div style="margin-bottom:6px">OT a corregir: ${ots[0][1]} (N° ${esc(ots[0][2].numero_ot)} · ${esc(ots[0][2].codigo || '')})</div>`}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">
        <label>N° OT física<input data-f="num" style="${inp}"></label>
        <label>Fecha<input data-f="fecha" type="date" style="${inp}"></label>
        <label>Serie del equipo<input data-f="serie" style="${inp}" placeholder="escriba 3+ letras y Buscar"></label>
        <label>Valor ($)<input data-f="valor" type="number" min="0" step="0.01" style="${inp}"${rol() === 'ADMIN' ? '' : ' disabled title="Solo el ADMIN ajusta valores"'}></label>
      </div>
      <div style="margin-top:6px"><button type="button" data-b="beq" style="padding:6px 10px">🔍 Buscar serie / cliente del equipo</button>
        <span data-f="cli" style="margin-left:8px;color:#566573"></span></div>
      <div data-f="res" style="margin-top:4px"></div>
      <div style="margin-top:6px"><button type="button" data-b="bcl" style="padding:6px 10px">👤 Cambiar cliente (opcional)</button></div>
      <div data-f="rescl" style="margin-top:4px"></div>
      <label style="display:block;margin-top:6px">Nota<input data-f="nota" style="${inp}" placeholder="opcional"></label>
      <div style="margin-top:8px"><button type="button" data-b="ok" style="padding:8px 14px;background:#1E8449;color:#fff;border:none;border-radius:8px;font-weight:700">💾 Guardar corrección y cerrar alerta</button>
        <button type="button" data-b="no" style="padding:8px 12px;margin-left:6px">Cancelar</button></div></div>`;
    const q = (s) => box.querySelector(s);
    let cliente = null;
    const cargar = () => {
      const sel = ots.length > 1 ? (box.querySelector(`input[name="obsQ${id}"]:checked`) || {}).value : ots[0][0];
      const o = (ots.find((t) => t[0] === sel) || ots[0])[2];
      q('[data-f="num"]').value = o.numero_ot || ''; q('[data-f="fecha"]').value = String(o.fecha || '').slice(0, 10);
      q('[data-f="serie"]').value = o.serie || ''; q('[data-f="valor"]').value = o.valor == null ? '' : Number(o.valor);
      q('[data-f="cli"]').textContent = 'Cliente: ' + (o.cliente || '—'); cliente = null; q('[data-f="rescl"]').innerHTML = '';
      return o;
    };
    let o = cargar();
    box.querySelectorAll(`input[name="obsQ${id}"]`).forEach((r) => r.onchange = () => { o = cargar(); });
    const lista = (cont, filas, txt, al) => {
      cont.innerHTML = filas.length ? filas.map((x, i) => `<button type="button" data-i="${i}" style="display:block;width:100%;text-align:left;margin:2px 0;padding:6px;border:1px solid #d5dbdb;border-radius:6px;background:#F8F9F9">${txt(x)}</button>`).join('') : '<span style="color:#C0392B">Sin resultados</span>';
      cont.querySelectorAll('[data-i]').forEach((b) => b.onclick = () => { al(filas[+b.dataset.i]); cont.innerHTML = ''; });
    };
    q('[data-b="beq"]').onclick = async () => {
      const t = q('[data-f="serie"]').value.trim(); if (t.length < 3) { alert('Escriba al menos 3 caracteres de la serie o del cliente'); return; }
      try { lista(q('[data-f="res"]'), await API.rpc('ot_buscar_equipo', { p_texto: t }) || [], (x) => `<b>${esc(x.serie)}</b> · ${esc(x.cliente || '—')}${x.ubicacion ? ' · ' + esc(x.ubicacion) : ''}`,
        (x) => { q('[data-f="serie"]').value = x.serie; q('[data-f="cli"]').textContent = 'Cliente: ' + (x.cliente || '—') + ' (del equipo)'; cliente = null; }); }
      catch (e) { alert('⚠ ' + (e.message || e)); }
    };
    q('[data-b="bcl"]').onclick = async () => {
      const t = (prompt('Nombre del cliente (3+ letras):') || '').trim(); if (t.length < 3) return;
      try { lista(q('[data-f="rescl"]'), await API.rpc('ot_buscar_cliente', { p_texto: t }) || [], (x) => esc(x.cliente),
        (x) => { cliente = x.id; q('[data-f="cli"]').textContent = 'Cliente: ' + x.cliente + ' (elegido)'; }); }
      catch (e) { alert('⚠ ' + (e.message || e)); }
    };
    q('[data-b="no"]').onclick = () => { box.innerHTML = ''; };
    q('[data-b="ok"]').onclick = async () => {
      const num = q('[data-f="num"]').value.trim(), fe = q('[data-f="fecha"]').value, se = q('[data-f="serie"]').value.trim();
      const v = q('[data-f="valor"]').value; const valor = v === '' || q('[data-f="valor"]').disabled ? null : Number(v);
      if (!/^\d{3,}$/.test(num)) { alert('El N° de OT física debe ser numérico'); return; }
      if (!fe) { alert('Indique la fecha'); return; }
      if (!se) { alert('Indique la serie del equipo'); return; }
      if (!confirm('¿Guardar la corrección de la OT ' + (o.codigo || '') + ' y cerrar la alerta #' + id + '?')) return;
      try {
        const r = await API.rpc('ot_observacion_editar', { p_id: id, p_orden: o.id, p_numero: num, p_serie: se, p_fecha: fe, p_cliente: cliente,
          p_valor: valor != null && Number(valor) !== Number(o.valor) ? valor : null, p_nota: q('[data-f="nota"]').value.trim() || null });
        alert('✔ ' + ((r && r.resolucion) || 'Corregida'));
        ultimo = 0; await pintar(); revisar();
      } catch (e) { alert('⚠ ' + (e.message || e)); }
    };
  }

  async function resolver(id, acc) {
    const txt = { CONFIRMAR: 'confirmar esta OT como válida', UNIR: 'unirla a la otra OT (es la misma)', DESCARTAR: 'descartarla como duplicado',
                  CORREGIR_LIQUIDACION: 'devolver la liquidación a la OT original y dejar esta para su semana', CORREGIR_NUMERO: 'corregir su N° físico',
                  CERRAR: 'cerrar esta alerta', ACEPTAR_ESCRITORIO: 'aplicar el dato que subió el escritorio' }[acc];
    let numero = null;
    if (acc === 'CORREGIR_NUMERO') { numero = prompt('N° de OT física correcto:'); if (!numero) return; }
    if (!confirm('¿Desea ' + txt + '?')) return;
    const nota = prompt('Nota (opcional):') || null;
    try {
      const r = await API.rpc('ot_observacion_resolver', { p_id: id, p_accion: acc, p_numero: numero, p_nota: nota });
      alert('✔ ' + ((r && r.resolucion) || 'Corregida'));
      ultimo = 0; await pintar(); revisar();
    } catch (e) { alert('⚠ ' + (e.message || e)); }
  }

  // G6 · celular: N° de OT física repetido → aviso inmediato
  let ultNum = '';
  async function revisarNumero(ev) {
    const el = ev.target; if (!el || el.id !== 'ot-numero') return;
    const n = String(el.value || '').trim(); if (!/^\d{3,}$/.test(n) || n === ultNum || !API.hayNube()) return;
    ultNum = n;
    try {
      const r = await API.rpc('ot_existe_fisica', { p_numero: n, p_serie: null, p_fecha: null }) || [];
      let av = document.getElementById('otNumAviso');
      if (!av) { av = document.createElement('p'); av.id = 'otNumAviso'; av.style.cssText = 'margin:-6px 0 12px;color:#C0392B;font-weight:700;font-size:13px'; el.closest('label').after(av); }
      av.textContent = r.length ? '⚠ La OT física N° ' + n + ' ya existe: ' + r.map((x) => (x.codigo || '') + ' · serie ' + (x.serie || '—') + ' · ' + fmt(x.fecha) + ' · ' + (x.cliente || '')).join(' | ') +
        '. Si es otra orden, revise el número; si la envía igual, quedará EN OBSERVACIÓN.' : '';
    } catch (e) { /* sin red: la nube lo revisa igual al llegar */ }
  }
  document.addEventListener('change', revisarNumero, true);
  document.addEventListener('blur', revisarNumero, true);

  setInterval(revisar, 15000);
  setTimeout(revisar, 4000);
  window.PROSOL_OBS = { abrir, revisar, editor };
})();
