/* PROSOL · lib/ot_observacion.js (v4.46) — Protección de la OT física (aprobado por Luis 14/12, G1–G8).
   · G3: aviso «⚠ OT en observación (n)» y pantalla para corregirlas por el sistema: ✔ Confirmar válida · ✏ Corregir N° físico ·
     🔗 Es la misma (unir) · 🗑 Descartar duplicado · 💰 Corregir liquidación. Web: administrador o supervisor. Celular: solo ADMIN.
   · G6: en el celular, al escribir el N° de OT física avisa enseguida si ese número ya existe (antes de enviar).
   La nube decide y registra todo (ot_observacion_resolver). Módulo fuera del IIFE base: window.PROSOL_OBS. */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (f) => { const m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : (f || '—'); };
  const TIPOS = { CODIGO_REPETIDO: 'Código de sistema repetido', FISICA_REPETIDA: 'N° de OT física repetido', DUPLICADO_UNIDO: 'Duplicado unido',
                  CAMBIO_NUMERO: 'N° físico corregido' };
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
      const acciones = !pend ? '' : [
        a.obs && a.obs.liq && a.ref && !a.ref.liq ? bt('CORREGIR_LIQUIDACION', '💰 Corregir liquidación', '#FEF5E7') : '',
        a.obs ? bt('CONFIRMAR', '✔ Confirmar válida') : '', a.obs ? bt('CORREGIR_NUMERO', '✏ Corregir N° físico') : '',
        a.obs && a.ref ? bt('UNIR', '🔗 Es la misma (unir)') : '', a.obs && !a.obs.liq ? bt('DESCARTAR', '🗑 Descartar duplicado') : ''].join('');
      return `<div style="border:1px solid ${pend ? '#E59866' : '#d5dbdb'};background:${pend ? '#FDF2E9' : '#F8F9F9'};border-radius:10px;padding:10px;margin:8px 0">
        <div><b>#${a.id} · ${esc(TIPOS[a.tipo] || a.tipo)}</b> · ${esc(String(a.creado || '').slice(0, 16).replace('T', ' '))} · ${pend ? '<b style="color:#C0392B">PENDIENTE</b>' : 'resuelta'}</div>
        ${ficha('OT en observación', a.obs)}${ficha('Choca con', a.ref)}
        <div style="font-size:12px;color:#566573;margin-top:4px">${esc(a.motivo || '')}</div>
        ${a.resolucion ? '<div style="font-size:12px;color:#1E8449">✔ ' + esc(a.resolucion) + (a.resuelto_por ? ' · ' + esc(a.resuelto_por) : '') + '</div>' : ''}
        <div>${acciones}</div></div>`;
    }).join('');
    cont.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => resolver(+b.dataset.id, b.dataset.a));
  }

  async function resolver(id, acc) {
    const txt = { CONFIRMAR: 'confirmar esta OT como válida', UNIR: 'unirla a la otra OT (es la misma)', DESCARTAR: 'descartarla como duplicado',
                  CORREGIR_LIQUIDACION: 'devolver la liquidación a la OT original y dejar esta para su semana', CORREGIR_NUMERO: 'corregir su N° físico' }[acc];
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
  window.PROSOL_OBS = { abrir, revisar };
})();
