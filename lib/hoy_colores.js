/* PROSOL Campo · lib/hoy_colores.js (v4.16, Luis 29/11 17:22) — pantalla «Hoy» del celular con el color fijo de cada
   técnico (el mismo de Ruteo, Mi ruta y el calendario): franja y nombre en color en cada tarjeta (programadas, aprobadas
   y liberadas) y leyenda arriba. El técnico ve «Todas» por defecto, distinguidas por color; si toca «Mías», se recuerda.
   No toca el IIFE base: colorea lo que pinta pintarHoy(). Módulo fuera del IIFE base. */
(() => {
  const E = () => window._prosolEstado;
  const R = () => window.PROSOL_RUTA;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function roster() {
    const c = (E() && E().catalogo) || {};
    const act = (c.tecnicos || []).filter((t) => !/INACTIV/i.test(t.ESTADO || '')).map((t) => [t.NOMBRES, t.APELLIDOS].filter(Boolean).join(' ').trim() || t.NOMBRE || '');
    if (act.length && R()) R().fijarRoster(act);
  }
  function todasPorDefecto(cont) {
    const tec = (E() && E().tecnico) || ''; if (!tec) return;
    const k = 'prosol_hoy_todas_v416::' + tec;
    try {
      if (localStorage.getItem(k)) return;
      localStorage.setItem(k, '1');
      if (localStorage.getItem('prosol_filtro_hoy::' + tec)) return;   // ya eligió antes: se respeta
      localStorage.setItem('prosol_filtro_hoy::' + tec, 'TODAS');      // queda fijo aunque luego tenga visitas propias
    } catch (e) { return; }
    const b = cont.querySelector('.hf-chip[data-filtro="TODAS"]');
    if (b && !b.classList.contains('on')) b.click();
  }
  function colorear(cont) {
    if (!R()) return;
    roster();
    const vistos = [];
    cont.querySelectorAll('.hcard').forEach((c) => {
      const a = c.querySelector('.hc-asig'), b = a && a.querySelector('b'), t = b ? b.textContent.trim() : '';
      const col = R().colorDe(t);
      if (a) vistos.push(t);
      if (c.dataset.col === col) return;
      c.dataset.col = col; c.dataset.tec = t;
      c.style.borderLeft = '6px solid ' + col;
      if (a) { a.style.color = col; a.style.fontWeight = '700'; }
    });
    const ts = [...new Set(vistos)].sort((x, y) => (x ? 0 : 1) - (y ? 0 : 1) || x.localeCompare(y));
    let ley = cont.querySelector('.hoy-ley-tec');
    const html = ts.map((t) => `<span class="mr-leg"><i style="background:${R().colorDe(t)}"></i>${esc(t || 'Sin asignar')}</span>`).join(' ');
    if (!ts.length) { if (ley) ley.remove(); return; }
    if (!ley) { ley = document.createElement('div'); ley.className = 'hoy-ley-tec'; ley.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0'; const f = cont.querySelector('.hoy-filtro'); if (f) f.after(ley); else cont.prepend(ley); }
    if (ley.innerHTML !== html) ley.innerHTML = html;
  }
  function enganchar() {
    const cont = document.getElementById('hoy-contenido'); if (!cont) return false;
    const run = () => { try { todasPorDefecto(cont); colorear(cont); } catch (e) {} };
    new MutationObserver(run).observe(cont, { childList: true });
    run(); return true;
  }
  if (!enganchar()) document.addEventListener('DOMContentLoaded', enganchar);
  window.PROSOL_HOY_COLORES = { colorear: () => { const c = document.getElementById('hoy-contenido'); if (c) colorear(c); } };
})();
