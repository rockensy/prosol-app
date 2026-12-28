/* PROSOL v4.55 · C3/C4 (aprobado por Luis 28/12) — fuera del IIFE de app.js.
   C3: al atender una visita «equipo por registrar» (o una serie que no está en el catálogo), la orden muestra
       «Registrar equipo y cliente»: serie, cliente, RUC/cédula, teléfono, contacto, dirección, modelo y kW.
       Al guardar la OT, esos datos van a la nube (campo_registrar_equipo): crea o completa el equipo y el cliente
       (lo de oficina prevalece: solo se llenan vacíos), con registro de quién, cuándo y por qué, y enlaza la visita.
   C4: la actividad escrita a mano («Agregar otra actividad») que no está en el catálogo se agrega al catálogo de
       actividades (actividad_campo_nueva) al guardar la OT.
   Sin señal todo queda en cola en el teléfono y se envía solo. */
(() => {
  'use strict';
  const COLA = 'prosol_v455_cola';
  const CACHE = 'prosol_v455_porreg';
  const E = () => window._prosolEstado || {};
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
  const hayNube = () => typeof API !== 'undefined' && API.hayNube && API.hayNube() && navigator.onLine !== false;
  const aviso = (m, t) => { const x = $('#toast'); if (!x) return; x.textContent = m; x.className = 'toast ' + (t || ''); x.hidden = false; clearTimeout(aviso._t); aviso._t = setTimeout(() => { x.hidden = true; }, 3200); };

  // ---- visitas «equipo por registrar» (datos escritos en la carga de programación) ----
  async function refrescarPorRegistrar() {
    if (!hayNube()) return;
    try {
      const vs = await API.select('visitas_programadas');
      const m = {};
      (vs || []).forEach((v) => { if (v.por_registrar) m[v.id_escritorio || v.id] = Object.assign({ id_sb: v.id }, v.por_registrar); });
      guardar(CACHE, m);
      if (ctxPintado && !$('#v455-eqnuevo')) pintarPanel();
    } catch (e) { /* queda el último guardado */ }
  }
  const datosVisita = (ctx) => {
    const v = ctx && ctx.visita; if (!v) return null;
    const m = leer(CACHE, {});
    return m[v.ID_VISITA] || m[v.ID_SB] || null;
  };
  const enCatalogo = (serie) => !!serie && (E().catalogo?.equipos || []).some((q) => norm(q.SERIE) === norm(serie));

  // ---- panel en la orden ----
  let ctxPintado = null, activo = false, escritas = [];
  const CAMPOS = [
    ['serie', 'Serie del equipo *', 'text'], ['cliente', 'Cliente (razón social) *', 'text'], ['identificacion', 'RUC / cédula', 'text'],
    ['telefono', 'Teléfono del cliente', 'tel'], ['contacto', 'Contacto en sitio', 'text'], ['direccion', 'Dirección / ubicación del equipo', 'text'],
    ['modelo', 'Modelo', 'text'], ['kw', 'Potencia (kW)', 'text']];
  function pintarPanel() {
    const e = E(), ctx = e._otCtx, eq = e._otEquipo;
    let box = $('#v455-eqnuevo');
    const serieAct = (eq && eq.SERIE) || '';
    const pr = datosVisita(ctx);
    const mostrar = !!ctx && (pr || !serieAct || !enCatalogo(serieAct));
    if (!mostrar) { if (box) box.remove(); activo = false; return; }
    activo = true;
    if (!box) {
      box = document.createElement('div'); box.id = 'v455-eqnuevo';
      box.style.cssText = 'border:1.5px solid #E67E22;border-radius:12px;padding:10px 12px;margin:8px 0;background:#FEF5E7';
      const ref = $('#ot-sitio'); if (!ref) return; ref.parentNode.insertBefore(box, ref.nextSibling);
    }
    const kw = String((pr && pr.potencia) || '').replace(/[^0-9.,]/g, '');
    const ini = { serie: serieAct || (pr && pr.serie) || '', cliente: (pr && pr.cliente || '').replace(/\s*-\s*[0-9 ]{7,}\s*$/, ''), identificacion: '',
      telefono: (pr && pr.telefono) || '', contacto: (pr && pr.contacto) || '', direccion: (pr && pr.ubicacion) || '', modelo: '', kw };
    box.innerHTML = '<b>🆕 Registrar equipo y cliente</b><div style="font-size:13px;color:#7E5109;margin:2px 0 6px">Este equipo no está registrado. ' +
      'Complete los datos: al guardar la orden se crean en el sistema (oficina, web y escritorio).</div>' +
      CAMPOS.map(([k, l, t]) => `<label class="field" style="margin:6px 0"><span class="field-label">${esc(l)}</span>` +
        `<input id="v455-${k}" type="${t}" value="${esc(ini[k])}" ${k === 'kw' ? 'inputmode="decimal"' : ''}></label>`).join('');
    const s = $('#v455-serie');
    s.addEventListener('input', () => fijarSerie(s.value));
    if (ini.serie) fijarSerie(ini.serie);
  }
  function fijarSerie(v) {
    const serie = String(v || '').replace(/\s/g, '').toUpperCase();
    const e = E(); if (!serie) return;
    const q = (e.catalogo?.equipos || []).find((x) => norm(x.SERIE) === norm(serie));
    e._otEquipo = q || { SERIE: serie, ID_CLIENTE: null };
    const i = $('#ot-serie'); if (i) i.value = serie;
  }
  const val = (k) => (($('#v455-' + k) || {}).value || '').trim();

  // ---- vigilar la pantalla de la orden (sin tocar app.js) ----
  setInterval(() => {
    const scr = document.querySelector('.screen[data-screen="nueva-ot"]');
    const visible = scr && scr.classList.contains('active');
    if (!visible) { ctxPintado = null; if (activo) { const b = $('#v455-eqnuevo'); if (b) b.remove(); activo = false; } return; }
    const ctx = E()._otCtx;
    if (ctx !== ctxPintado) { ctxPintado = ctx; escritas = []; pintarPanel(); }
    else if (!activo) { const eq = E()._otEquipo; if (eq && eq.SERIE && !enCatalogo(eq.SERIE)) pintarPanel(); }
  }, 700);

  // actividad escrita a mano (botón ＋ de «Agregar otra actividad»)
  document.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest && ev.target.closest('#btn-add-act');
    if (!b) return;
    const t = (($('#ot-act-nueva') || {}).value || '').trim();
    if (t) escritas.push(t);
  }, true);

  // guardar la orden: valida el panel y, si la orden quedó guardada, encola el registro
  document.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest && ev.target.closest('#btn-guardar-ot');
    if (!b) return;
    if (activo) {
      const serie = val('serie').replace(/\s/g, '').toUpperCase();
      if (serie.length < 4 || (!val('cliente') && !enCatalogo(serie))) {
        ev.stopImmediatePropagation(); ev.preventDefault();
        aviso('Complete la serie y el cliente en «Registrar equipo y cliente».', 'err'); return;
      }
      fijarSerie(serie);
    }
    const e = E(), ctx = e._otCtx;
    const antes = new Set((e.ordenes || []).map((o) => o.COD_TEMP));
    const datos = activo ? {
      serie: val('serie').replace(/\s/g, '').toUpperCase(), visita: ctx && ctx.visita ? (ctx.visita.ID_VISITA || '') : '',
      cliente: { razon_social: val('cliente'), identificacion: val('identificacion'), telefono: val('telefono'), contacto: val('contacto'), direccion: val('direccion') },
      equipo: { modelo: val('modelo'), potencia_kw: val('kw'), ubicacion: val('direccion'), contacto: val('contacto'), contacto_tel: val('telefono') } } : null;
    const acts = escritas.slice();
    let n = 0;
    const t = setInterval(() => {                       // la orden puede guardarse después (p. ej. tras capturar la ubicación)
      n++;
      const nueva = (E().ordenes || []).find((o) => !antes.has(o.COD_TEMP));
      if (!nueva && n < 240) return;
      clearInterval(t);
      if (!nueva) return;
      const cola = leer(COLA, []);
      if (datos) {
        cola.push({ tipo: 'equipo', p: Object.assign({ numero_ot: nueva.NUMERO_OT || '', tecnico: E().tecnico || '' }, datos) });
        if (datos.cliente.razon_social && !nueva.RAZON_SOCIAL) {
          nueva.RAZON_SOCIAL = datos.cliente.razon_social;
          const h = (E().historial || []).find((x) => x.COD_TEMP === nueva.COD_TEMP); if (h) h.RAZON_SOCIAL = datos.cliente.razon_social;
          if (window._prosolGuardarLocal) window._prosolGuardarLocal();
        }
      }
      const cat = new Set((E().catalogo?.tipos_mantenimiento || []).map(norm));
      acts.filter((a) => (nueva.ACTIVIDADES || []).some((x) => norm(x.DESCRIPCION) === norm(a)) && !cat.has(norm(a)))
        .forEach((a) => cola.push({ tipo: 'actividad', p: { p_descripcion: a, p_tecnico: E().tecnico || '', p_numero_ot: nueva.NUMERO_OT || '' } }));
      guardar(COLA, cola);
      enviarCola();
    }, 500);
  }, true);

  // ---- cola hacia la nube ----
  let enviando = false;
  async function enviarCola() {
    if (enviando || !hayNube()) return;
    enviando = true;
    try {
      let cola = leer(COLA, []);
      while (cola.length) {
        const it = cola[0];
        try {
          if (it.tipo === 'equipo') await API.rpc('campo_registrar_equipo', { p: it.p });
          else await API.rpc('actividad_campo_nueva', it.p);
        } catch (e) {
          const m = String((e && e.message) || e);
          if (/Escriba|Sin sesión/.test(m) || (it.int = (it.int || 0) + 1) > 20) { it.error = m; guardar('prosol_v455_errores', leer('prosol_v455_errores', []).concat([it]).slice(-30)); }
          else { guardar(COLA, cola); break; }
        }
        cola = leer(COLA, []); cola.shift(); guardar(COLA, cola);
      }
    } finally { enviando = false; }
  }
  setInterval(enviarCola, 30000);
  window.addEventListener('online', enviarCola);
  setTimeout(() => { refrescarPorRegistrar(); enviarCola(); }, 4000);
  setInterval(refrescarPorRegistrar, 5 * 60000);
  document.addEventListener('click', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('[data-pacc="atender"], .tw-row, #btn-sync-cat, #btn-sincronizar')) refrescarPorRegistrar(); }, true);

  window.PROSOL_V455 = { enviarCola, refrescarPorRegistrar, pintarPanel };
})();
