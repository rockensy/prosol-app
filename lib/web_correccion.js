/* PROSOL web PC y celular (ADMIN) · lib/web_correccion.js (v4.24)
   Configuración › «🔁 Corrección de visitas» (solo ADMIN; también desde el celular, que entra a la web):
   cuando el técnico llenó la OT en la visita de otro cliente. Solicitudes del celular → Revisar / Rechazar;
   corrección: N° de OT → visita correcta (programadas ±7 días) → tipo → motivo → 👁 Vista previa → ✔ Aplicar.
   La nube hace todo junto (corregir_visita) y el escritorio lo aplica en su base al sincronizar. Módulo fuera del IIFE base. */
(() => {
  const V = window.PROSOL_WEB_VISTAS = window.PROSOL_WEB_VISTAS || {};
  const U = () => PROSOL_WEB.util;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rol = () => { try { return String((API.sesionNube && API.sesionNube() || {}).rol || '').toUpperCase(); } catch (e) { return ''; } };
  const URL_SEG = 'https://rockensy.github.io/prosol-app/seguimiento.html?t=';
  const st = { prev: null, sol: null, visitas: [], pend: [] };

  const texto = (p, tipo) => {
    if (!p) return '';
    if (!p.ok) return '<p style="color:#C0392B;font-weight:700">⛔ ' + esc(p.error || 'No se puede corregir.') + '</p>';
    const o = p.ot || {}, d = p.destino || {}, g = p.origen || {}, t = tipo || d.tipo || o.tipo;
    const fila = (a, b, c) => `<tr><td style="font-weight:700;padding:3px 8px">${a}</td><td style="padding:3px 8px">${b}</td><td style="padding:3px 8px">${c}</td></tr>`;
    return `<table style="border-collapse:collapse;font-size:13px;margin:6px 0"><tr style="background:#EAF2F8"><th></th><th style="text-align:left;padding:3px 8px">Antes</th><th style="text-align:left;padding:3px 8px">Después</th></tr>
      ${fila('OT ' + esc(o.numero_ot), esc(o.cliente) + ' · ' + esc(o.serie) + ' · ' + esc(o.tipo), '<b>' + esc(d.cliente) + '</b> · ' + esc(d.serie) + ' (' + esc(d.equipo) + ') · ' + esc(t))}
      ${fila('Visita equivocada', g.visita ? esc(g.visita) + ' · ' + esc(g.cliente) + ' · ' + esc(g.estado) : '— (no se encontró)', g.visita ? 'PROGRAMADA, sin datos' : '—')}
      ${fila('Visita correcta', esc(d.visita) + ' · ' + esc(d.cliente) + ' · ' + esc(d.estado), 'EJECUTADA con la OT ' + esc(o.numero_ot))}
      ${fila('Insumos', 'equivocada: ' + esc((p.insumos_origen || []).join(', ') || '—'), 'correcta: ' + esc((p.insumos_destino || []).join(', ') || '—'))}
      ${fila('Enlace del cliente', (p.enlaces || 0) + ' enlace(s) de la visita equivocada', 'pasan a la correcta con enlace nuevo')}</table>`;
  };

  async function cargar() {
    const $ = U().$id;
    try {
      st.pend = ((await API.select('correcciones_visita', { estado: 'eq.PENDIENTE' })) || []).sort((a, b) => String(a.solicitado_en).localeCompare(String(b.solicitado_en)));
      const his = ((await API.select('correcciones_visita', { estado: 'neq.PENDIENTE' })) || []).sort((a, b) => String(b.resuelto_en).localeCompare(String(a.resuelto_en))).slice(0, 20);
      $('corrSol').innerHTML = st.pend.length ? st.pend.map((s) => `<div style="display:flex;gap:8px;align-items:center;padding:6px;border-bottom:1px solid #EEE;flex-wrap:wrap">
          <b>OT ${esc(s.numero_ot)}</b> → ${esc(s.visita_destino)} · <span style="flex:1;min-width:200px">${esc(s.motivo || '')}</span>
          <span style="font-size:12px;color:#888">${esc(s.solicitado_por || '')} · ${esc(String(s.solicitado_en || '').slice(0, 16).replace('T', ' '))}</span>
          <button class="btn-web mini prim" data-csol="${esc(s.id)}">🔎 Revisar</button><button class="btn-web mini sec" data-crec="${esc(s.id)}">✖ Rechazar</button></div>`).join('')
        : '<p style="color:#888;font-size:13px;margin:4px 0">Sin solicitudes pendientes.</p>';
      $('corrHis').innerHTML = his.length ? '<table style="width:100%;font-size:12px;border-collapse:collapse"><tr style="background:#EAF2F8"><th>OT</th><th>Equivocada</th><th>Correcta</th><th>Estado</th><th>Resolvió</th><th>Fecha</th><th>Motivo / nota</th></tr>'
        + his.map((h) => `<tr><td>${esc(h.numero_ot)}</td><td>${esc(h.visita_origen || '')}</td><td>${esc(h.visita_destino)}</td><td>${esc(h.estado)}</td><td>${esc(h.resuelto_por || '')}</td><td>${esc(String(h.resuelto_en || '').slice(0, 16).replace('T', ' '))}</td><td>${esc(h.nota || h.motivo || '')}</td></tr>`).join('') + '</table>'
        : '<p style="color:#888;font-size:13px;margin:4px 0">Sin correcciones aún.</p>';
    } catch (e) { $('corrSol').innerHTML = '<p style="color:#C0392B">No se pudo leer: ' + esc(e.message) + '</p>'; }
  }

  async function buscar(destino) {
    const $ = U().$id, num = $('corrOt').value.trim(), msg = $('corrOtInfo');
    st.prev = null; $('corrAplicar').disabled = true; $('corrPrev').innerHTML = '';
    if (!num) { msg.textContent = 'Escribe el N° de OT.'; return; }
    const os = (await API.select('ordenes', { numero_ot: 'eq.' + num })) || [];
    if (os.length !== 1) { msg.innerHTML = '<span style="color:#C0392B">' + (os.length ? 'Hay ' + os.length + ' OT con ese número.' : 'No existe esa OT en la nube.') + '</span>'; return; }
    const o = os[0]; msg.textContent = `OT ${o.numero_ot} · ${o.fecha} · ${o.cliente_nombre || ''} · ${o.serie || ''} · ${o.tipo_ot || ''}`;
    const f = new Date((o.fecha || '').slice(0, 10) + 'T12:00:00'), ad = (n) => { const x = new Date(f); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const a7 = ad(-7), b7 = ad(7);
    const vs = ((await API.select('visitas_programadas', { estado: 'eq.PROGRAMADA' })) || [])
      .filter((v) => String(v.fecha_programada || '') >= a7 && String(v.fecha_programada || '') <= b7)
      .sort((x, y) => String(x.fecha_programada).localeCompare(String(y.fecha_programada)));
    const ids = [...new Set(vs.map((v) => v.id_cliente).filter(Boolean))];
    const cl = ids.length ? ((await API.select('clientes', { id: 'in.(' + ids.join(',') + ')' })) || []) : [];
    const nom = Object.fromEntries(cl.map((c) => [c.id, c.razon_social]));
    st.visitas = vs.map((v) => Object.assign(v, { cliente: nom[v.id_cliente] || '' }));
    if (destino && !st.visitas.some((v) => v.id_escritorio === destino)) st.visitas.unshift({ id_escritorio: destino, cliente: '(de la solicitud)' });
    $('corrVis').innerHTML = '<option value="">— elige la visita correcta —</option>' + st.visitas.map((v) =>
      `<option value="${esc(v.id_escritorio)}">${esc(v.id_escritorio)} · ${esc(v.fecha_programada || '')} · ${esc(v.cliente)} · ${esc(v.serie || '')} · ${esc(v.tipo_mantenimiento || '')} · ${esc(v.tecnico_asignado || '')}</option>`).join('');
    if (destino) { $('corrVis').value = destino; tipoDef(); }
  }
  function tipoDef() {
    const $ = U().$id, v = st.visitas.find((x) => x.id_escritorio === $('corrVis').value);
    $('corrTipo').value = (v && v.tipo_mantenimiento) || ''; $('corrAplicar').disabled = true; st.prev = null;
  }
  async function previa() {
    const $ = U().$id, num = $('corrOt').value.trim(), dst = $('corrVis').value;
    if (!num || !dst) { $('corrPrev').innerHTML = '<p style="color:#C0392B">Indica el N° de OT y la visita correcta.</p>'; return; }
    try { st.prev = await API.rpc('correccion_vista_previa', { p_numero_ot: num, p_destino: dst, p_origen: null }); }
    catch (e) { $('corrPrev').innerHTML = '<p style="color:#C0392B">' + esc(e.message) + '</p>'; return; }
    $('corrPrev').innerHTML = texto(st.prev, $('corrTipo').value.trim());
    $('corrAplicar').disabled = !(st.prev && st.prev.ok);
  }
  async function aplicar() {
    const $ = U().$id, p = st.prev, mot = $('corrMot').value.trim();
    if (!p || !p.ok) return;
    if (!mot) { $('corrPrev').insertAdjacentHTML('beforeend', '<p style="color:#C0392B">Escribe el motivo.</p>'); return; }
    if (!confirm('¿Aplicar la corrección de la OT ' + p.ot.numero_ot + ' a ' + p.destino.cliente + '? Se cambia en la nube y los escritorios al sincronizar.')) return;
    try {
      const det = await API.rpc('corregir_visita', { p_numero_ot: p.ot.numero_ot, p_destino: p.destino.visita, p_motivo: mot,
        p_origen: (p.origen || {}).visita || null, p_tipo: $('corrTipo').value.trim() || null, p_solicitud: st.sol || null });
      const links = (det.enlaces_nuevos || []).map((t) => URL_SEG + t);
      $('corrPrev').innerHTML = '<p style="color:#1E8449;font-weight:700">✔ Corrección aplicada.</p>' + texto(det, det.tipo_final)
        + (links.length ? '<p style="font-size:13px">Enlace nuevo del cliente (envíalo por WhatsApp):<br>' + links.map((l) => `<input class="inp-web" readonly value="${esc(l)}" onclick="this.select()">`).join('') + '</p>' : '');
      $('corrAplicar').disabled = true; st.sol = null; st.prev = null; cargar();
    } catch (e) { $('corrPrev').insertAdjacentHTML('beforeend', '<p style="color:#C0392B">No se aplicó: ' + esc(e.message) + '</p>'); }
  }

  async function tarjeta(main) {
    if (rol() !== 'ADMIN' || typeof API === 'undefined' || !API.hayNube() || document.getElementById('corrCard')) return;
    const card = document.createElement('div'); card.className = 'card'; card.id = 'corrCard';
    card.innerHTML = `<h3 style="margin-top:0">🔁 Corrección de visitas</h3>
      <p style="font-size:13px;color:#555;margin:0 0 8px">Cuando el técnico llenó la OT en la visita de otro cliente: la OT pasa al equipo de la visita correcta,
      esa visita queda EJECUTADA y la equivocada vuelve a PROGRAMADA limpia. Solo ADMIN. No se corrige una OT liquidada.</p>
      <h4 style="margin:6px 0">📲 Solicitudes del celular</h4><div id="corrSol">Cargando…</div>
      <h4 style="margin:12px 0 6px">🔁 Corrección</h4>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        <div><label style="font-size:12px;font-weight:700;display:block">N° de OT</label><input class="inp-web" id="corrOt" style="width:120px"></div>
        <button class="btn-web sec" id="corrBuscar">Buscar visitas</button><span id="corrOtInfo" style="font-size:13px;color:#1F618D"></span></div>
      <label style="font-size:12px;font-weight:700;display:block;margin-top:8px">Visita correcta</label><select class="inp-web" id="corrVis"></select>
      <label style="font-size:12px;font-weight:700;display:block;margin-top:8px">Tipo de la OT</label><input class="inp-web" id="corrTipo">
      <label style="font-size:12px;font-weight:700;display:block;margin-top:8px">Motivo</label><input class="inp-web" id="corrMot" placeholder="Ej.: el técnico abrió la visita de otro cliente">
      <div style="display:flex;gap:8px;margin:10px 0"><button class="btn-web prim" id="corrVer">👁 Vista previa</button><button class="btn-web verd" id="corrAplicar" disabled>✔ Aplicar corrección</button></div>
      <div id="corrPrev"></div>
      <h4 style="margin:12px 0 6px">📜 Historial</h4><div id="corrHis"></div>`;
    main.insertBefore(card, main.children[1] || null);
    const $ = U().$id;
    $('corrBuscar').onclick = () => buscar();
    $('corrVis').onchange = tipoDef;
    $('corrVer').onclick = previa;
    $('corrAplicar').onclick = aplicar;
    $('corrSol').addEventListener('click', async (e) => {
      const r = e.target.closest('[data-csol]'), x = e.target.closest('[data-crec]');
      if (r) { const s = st.pend.find((q) => q.id === r.dataset.csol); if (!s) return; st.sol = s.id; $('corrOt').value = s.numero_ot; $('corrMot').value = s.motivo || ''; await buscar(s.visita_destino); card.scrollIntoView({ behavior: 'smooth' }); }
      if (x) { const n = prompt('Motivo del rechazo:'); if (!n) return; try { await API.rpc('rechazar_correccion_visita', { p_id: x.dataset.crec, p_nota: n }); cargar(); } catch (er) { alert(er.message); } }
    });
    cargar();
  }

  const prev = V.config;
  V.config = async () => {
    if (prev) await prev(); else await PROSOL_WEB.vistaBase('config')();
    const main = U().$id('main'); if (main) await tarjeta(main);
  };
  window.PROSOL_CORR = { texto };
})();
