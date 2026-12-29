/* PROSOL v4.60 · C2 (aprobado por Luis 29/12/2026) — fuera del IIFE de app.js.
   Si el técnico guarda una OT que NO abrió desde la tarjeta de la visita y ese equipo tiene una visita
   pendiente (de la fecha de la OT o atrasada hasta 30 días), pregunta una vez si esa OT atiende esa visita.
   Si responde que sí, la OT queda enlazada a la visita: la app la marca realizada al guardar (como si se
   hubiera abierto desde la visita) y la orden queda como «programada». */
(() => {
  'use strict';
  const E = () => window._prosolEstado || {};
  const $ = (s) => document.querySelector(s);
  const norm = (t) => String(t || '').toUpperCase().replace(/\s+/g, '');
  const hoyISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const restaDias = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 86400000);

  // visita pendiente del equipo: primero la de la fecha de la OT; si no hay, la atrasada más cercana (máx. 30 días)
  function visitaPendiente(serie, fecha) {
    const progs = (E().catalogo && E().catalogo.programaciones) || [];
    const s = norm(serie);
    const c = progs.filter((p) => norm(p.SERIE) === s && String(p.ESTADO || 'PROGRAMADA').toUpperCase() === 'PROGRAMADA'
      && p.FECHA_PROGRAMADA && p.FECHA_PROGRAMADA <= fecha && restaDias(fecha, p.FECHA_PROGRAMADA) <= 30);
    c.sort((a, b) => ((b.FECHA_PROGRAMADA === fecha) - (a.FECHA_PROGRAMADA === fecha)) || String(b.FECHA_PROGRAMADA).localeCompare(String(a.FECHA_PROGRAMADA)));
    return c[0] || null;
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest && ev.target.closest('#btn-guardar-ot');
    if (!b) return;
    const e = E(), ctx = e._otCtx, eq = e._otEquipo;
    if (!ctx || ctx.visita || ctx._v460Preguntado || !eq || !eq.SERIE) return;
    const fecha = (($('#ot-fecha') || {}).value) || hoyISO();
    const p = visitaPendiente(eq.SERIE, fecha);
    if (!p) return;
    ctx._v460Preguntado = true;
    const cli = ((E().catalogo && E().catalogo.clientes) || []).find((c) => p.ID_CLIENTE && (c.ID_CLIENTE === p.ID_CLIENTE || c.ID_SB === p.ID_CLIENTE));
    const quien = (cli && cli.RAZON_SOCIAL) || '';
    const txt = 'Este equipo tiene una visita programada pendiente' + (p.ID_VISITA ? ' (' + p.ID_VISITA + ')' : '') +
      ' del ' + p.FECHA_PROGRAMADA + (quien ? ' · ' + quien : '') +
      (p.OBSERVACION ? '\n\n' + String(p.OBSERVACION).slice(0, 160) : '') +
      '\n\n¿Esta orden atiende esa visita?';
    if (confirm(txt)) {
      ctx.visita = p;
      if (!ctx.clase || ctx.clase === 'NO_PROGRAMADA') ctx.clase = 'PROGRAMADA';
    }
  }, true);
})();
