/* PROSOL celular · lib/movil_correccion.js (v4.24)
   «⚠ Me equivoqué de visita» en el detalle de cada OT (Mis órdenes): el técnico elige la visita correcta (sus programadas
   cercanas a la fecha de la OT), escribe qué pasó y queda una SOLICITUD para el ADMIN (no cambia nada por sí mismo).
   El ADMIN la revisa y la aplica en Configuración › «🔁 Corrección de visitas» (escritorio, laptop, web o celular).
   Módulo fuera del IIFE base (no toca app.js). */
(() => {
  const E = () => window._prosolEstado || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const aviso = (m, tipo) => { try { (window.toastG || alert)(m, tipo); } catch (e) { alert(m); } };

  function boton() {
    const body = document.getElementById('sheet-orden-body');
    if (!body || body.querySelector('#btn-corr-visita')) return;
    const h = (E().historial || [])[E()._ordenHist];
    if (!h || !h.NUMERO_OT) return;
    const b = document.createElement('button');
    b.id = 'btn-corr-visita'; b.className = 'mini'; b.type = 'button';
    b.style.cssText = 'margin:10px 0 4px;background:#FDEBD0;color:#7E5109;border:1px solid #F5B041;width:100%';
    b.textContent = '⚠ Me equivoqué de visita';
    b.onclick = () => dialogo(h);
    body.appendChild(b);
  }

  function candidatas(h) {
    const f = String(h.FECHA || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    const d0 = new Date(f + 'T12:00:00');
    const enRango = (x) => { const d = new Date(String(x || '').slice(0, 10) + 'T12:00:00'); return Math.abs((d - d0) / 864e5) <= 7; };
    const cl = Object.fromEntries(((E().catalogo || {}).clientes || []).map((c) => [c.ID_CLIENTE, c.RAZON_SOCIAL]));
    const eqs = Object.fromEntries(((E().catalogo || {}).equipos || []).map((q) => [q.SERIE, q]));
    return ((E().catalogo || {}).programaciones || [])
      .filter((p) => (p.SERIE || '') !== (h.SERIE || '') && enRango(p.FECHA_PROGRAMADA) && (p.ESTADO || 'PROGRAMADA').toUpperCase() === 'PROGRAMADA')
      .map((p) => Object.assign({}, p, { CLIENTE: cl[(eqs[p.SERIE] || {}).ID_CLIENTE] || cl[p.ID_CLIENTE] || '' }));
  }

  function dialogo(h) {
    const vs = candidatas(h);
    const fondo = document.createElement('div');
    fondo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:flex-end;justify-content:center';
    fondo.innerHTML = `<div style="background:#fff;width:100%;max-width:520px;border-radius:14px 14px 0 0;padding:16px;max-height:85vh;overflow:auto">
      <h3 style="margin:0 0 6px">⚠ Me equivoqué de visita</h3>
      <p style="font-size:.9rem;color:#555;margin:0 0 10px">OT <b>${esc(h.NUMERO_OT)}</b> quedó en <b>${esc(h.CLIENTE || h.SERIE || '')}</b>. Elige la visita que en realidad atendiste. El administrador revisa y corrige.</p>
      ${vs.length ? vs.map((p, i) => `<label style="display:flex;gap:8px;align-items:flex-start;padding:8px;border:1px solid #DDD;border-radius:8px;margin-bottom:6px">
        <input type="radio" name="corrv" value="${esc(p.ID_VISITA)}" ${i ? '' : ''}><span><b>${esc(p.CLIENTE || p.SERIE)}</b><br>
        <small>${esc(p.ID_VISITA)} · ${esc(p.FECHA_PROGRAMADA)} · ${esc(p.SERIE)} · ${esc(p.TIPO_MANTENIMIENTO)}</small></span></label>`).join('')
        : '<p style="color:#C0392B">No hay otras visitas programadas cerca de la fecha de esta OT. Describe el caso abajo.</p>'}
      <textarea id="corrMotivo" rows="3" style="width:100%;margin-top:6px" placeholder="Qué pasó (obligatorio)"></textarea>
      <p id="corrErr" style="color:#C0392B;font-size:.85rem;min-height:1em;margin:4px 0"></p>
      <div style="display:flex;gap:8px"><button type="button" id="corrCancel" class="mini" style="flex:1">Cancelar</button>
      <button type="button" id="corrEnviar" class="mini" style="flex:1;background:#E67E22;color:#fff">Enviar solicitud</button></div></div>`;
    document.body.appendChild(fondo);
    fondo.querySelector('#corrCancel').onclick = () => fondo.remove();
    fondo.querySelector('#corrEnviar').onclick = async () => {
      const sel = fondo.querySelector('input[name=corrv]:checked'), mot = fondo.querySelector('#corrMotivo').value.trim(), err = fondo.querySelector('#corrErr');
      if (!sel && vs.length) { err.textContent = 'Elige la visita correcta.'; return; }
      if (!mot) { err.textContent = 'Escribe qué pasó.'; return; }
      try {
        await API.rpc('solicitar_correccion_visita', { p_numero_ot: String(h.NUMERO_OT), p_destino: sel ? sel.value : 'SIN-VISITA', p_motivo: mot });
        fondo.remove(); aviso('Solicitud enviada al administrador.', 'ok');
      } catch (e) { err.textContent = 'No se envió (¿sin internet?): ' + e.message; }
    };
  }

  const obs = new MutationObserver(() => boton());
  const iniciar = () => { const b = document.getElementById('sheet-orden-body'); if (b) obs.observe(b, { childList: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.PROSOL_CORR_MOVIL = { candidatas };
})();
