/* PROSOL v4.49 · U1 — cambio de clave obligatorio en el primer ingreso (web y celular).
   Cuando la nube responde al ingreso (pwa_login) con debe_cambiar_clave = true, se pide la clave nueva dos veces,
   se guarda con usuario_cambiar_clave (verifica la clave actual; registro «CAMBIO») y se pide ingresar con la clave nueva.
   Módulo fuera del IIFE de app.js: envuelve API.rpc, que usan el ingreso del celular (app.js) y el de la web (lib/auth.js). */
(function () {
  if (typeof API === 'undefined' || !API.rpc || API._cambioClaveListo) return;
  API._cambioClaveListo = true;
  const rpcOrig = API.rpc;
  let ultimo = null;   // { usuario, t, estado: 'CAMBIADA' | 'CANCELADA' }
  const esCel = () => !document.getElementById('appView');

  async function sha(t) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  function sal() {
    const a = new Uint8Array(8); crypto.getRandomValues(a);
    return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  function esc(s) { return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function pedirNueva(u, hashActual) {
    return new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.id = 'pcc_ov';
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px';
      ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:380px;width:100%;padding:18px;box-shadow:0 8px 30px rgba(0,0,0,.3);font-family:inherit">' +
        '<h3 style="margin:0 0 6px;color:#1F3A5F">🔑 Cambie su clave</h3>' +
        '<p style="font-size:13px;color:#555;margin:0 0 12px">Es su primer ingreso, <b>' + esc(u.nombre || u.usuario) + '</b>. Escriba una clave nueva (mínimo 4 caracteres) y repítala.</p>' +
        '<input type="password" id="pcc_a" autocomplete="new-password" placeholder="Clave nueva" style="width:100%;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:16px;box-sizing:border-box;margin-bottom:8px">' +
        '<input type="password" id="pcc_b" autocomplete="new-password" placeholder="Repita la clave nueva" style="width:100%;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:16px;box-sizing:border-box">' +
        '<p id="pcc_msg" style="color:#C0392B;font-size:13px;min-height:18px;margin:8px 0 0"></p>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">' +
        '<button type="button" id="pcc_x" style="padding:10px 14px;border:1px solid #ccc;background:#fff;border-radius:8px;font-size:15px">Cancelar</button>' +
        '<button type="button" id="pcc_ok" style="padding:10px 14px;border:0;background:#1F3A5F;color:#fff;border-radius:8px;font-size:15px;font-weight:700">Guardar clave</button></div></div>';
      document.body.appendChild(ov);
      const a = ov.querySelector('#pcc_a'), b = ov.querySelector('#pcc_b'), msg = ov.querySelector('#pcc_msg'), ok = ov.querySelector('#pcc_ok');
      setTimeout(() => a.focus(), 50);
      const cerrar = (r) => { ov.remove(); resolve(r); };
      ov.querySelector('#pcc_x').onclick = () => cerrar(false);
      const guardar = async () => {
        const c1 = a.value, c2 = b.value;
        if (c1.length < 4) { msg.textContent = 'La clave nueva debe tener al menos 4 caracteres.'; return; }
        if (c1 !== c2) { msg.textContent = 'Las dos claves no coinciden.'; return; }
        ok.disabled = true; msg.style.color = '#566573'; msg.textContent = '⏳ Guardando…';
        try {
          const s = sal();
          await rpcOrig('usuario_cambiar_clave', { p_usuario: u.usuario, p_hash_actual: hashActual, p_salt_nuevo: s,
            p_hash_nuevo: await sha(s + ':' + c1), p_clave_nueva: c1, p_origen: esCel() ? 'CELULAR' : 'WEB' });
          cerrar(true);
        } catch (e) { ok.disabled = false; msg.style.color = '#C0392B'; msg.textContent = '❌ ' + (e.message || e); }
      };
      ok.onclick = guardar;
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter') guardar(); });
    });
  }

  API.rpc = async function (fn, args) {
    const r = await rpcOrig(fn, args);
    if (fn !== 'pwa_login') return r;
    const usr = (args && args.p_usuario) || '';
    const reciente = ultimo && ultimo.usuario === usr && (Date.now() - ultimo.t) < 60000;
    if (!r && reciente && ultimo.estado === 'CAMBIADA') throw new Error('✅ Clave cambiada. Ingrese con su clave nueva.');
    if (!r || !r.debe_cambiar_clave) return r;
    if (reciente && ultimo.estado === 'CANCELADA' && (Date.now() - ultimo.t) < 5000) throw new Error('Debe cambiar su clave para ingresar.');
    const hecho = await pedirNueva(r, args.p_hash);
    ultimo = { usuario: usr, t: Date.now(), estado: hecho ? 'CAMBIADA' : 'CANCELADA' };
    throw new Error(hecho ? '✅ Clave cambiada. Ingrese con su clave nueva.' : 'Debe cambiar su clave para ingresar.');
  };
})();
