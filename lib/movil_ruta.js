/* PROSOL Campo · lib/movil_ruta.js (v4.14) — R4 «🧭 Mi ruta de hoy» en el celular del técnico (F2, aprobado 29/11 15:12).
   Visitas de HOY asignadas al técnico que ingresó, en el orden guardado en la oficina (o sugerido: siempre a la más cercana
   desde el punto de partida), con «Cómo llegar» por Google Maps o Waze en cada parada y «🗺 Ruta completa» en Google Maps.
   Con internet usa la nube (orden y técnico al día); sin internet, el catálogo del celular. GPS: el más nuevo del catálogo
   (equipo, campo u OT). Módulo fuera del IIFE base. */
(() => {
  const E = () => window._prosolEstado;
  const R = () => window.PROSOL_RUTA;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (x) => String(x).padStart(2, '0');
  const HOY = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();

  function delCatalogo(fecha, tec) {
    const c = (E() && E().catalogo) || {};
    const EQ = {}, CL = {};
    (c.equipos || []).forEach((e) => { EQ[e.SERIE] = e; });
    (c.clientes || []).forEach((x) => { CL[x.ID_SB] = x; CL[x.ID_CLIENTE] = x; });
    return (c.programaciones || []).filter((p) => p.FECHA_PROGRAMADA === fecha && String(p.ESTADO || 'PROGRAMADA').toUpperCase() === 'PROGRAMADA'
        && norm(p.TECNICO_ASIGNADO) === norm(tec)).map((p) => {
      const e = EQ[p.SERIE] || {}, cl = CL[p.ID_CLIENTE] || {};
      return { id: p.ID_SB, hora: p.HORA || '', orden_ruta: null, tecnico: tec, cliente: cl.RAZON_SOCIAL || '', serie: p.SERIE || '',
        tipo: p.TIPO_MANTENIMIENTO || '', ciudad: cl.CIUDAD || '', zona: cl.ZONA || '', ciudadela: '', direccion: e.UBICACION || cl.DIRECCION || '',
        contacto: p.CONTACTO_CITA || e.CONTACTO || cl.CONTACTO || '', telefono: p.TELEFONO_CITA || e.CONTACTO_TEL || cl.TELEFONO || '',
        lat: e.GPS_LAT, lng: e.GPS_LNG };
    });
  }
  async function datos(fecha, tec) {
    let ps = delCatalogo(fecha, tec), base = null, fuente = 'catálogo del celular';
    try { base = JSON.parse(localStorage.getItem('prosol_ruta_base') || 'null'); } catch (e) {}
    const sesion = typeof API !== 'undefined' && API.sesionNube && API.sesionNube();
    if (typeof API !== 'undefined' && API.hayNube() && navigator.onLine !== false && sesion) {
      try {
        const [d, b] = await Promise.all([R().datosDia(fecha), R().base()]);
        const GC = {}; (((E() && E().catalogo) || {}).equipos || []).forEach((e) => { const g = R().gps({ lat: e.GPS_LAT, lng: e.GPS_LNG }); if (g && e.SERIE) GC[e.SERIE] = g; });
        ps = d.paradas.filter((p) => norm(p.tecnico) === norm(tec)).map((p) => (R().gps(p) || !GC[p.serie]) ? p : Object.assign(p, { lat: GC[p.serie].lat, lng: GC[p.serie].lng }));
        if (b) { base = b; try { localStorage.setItem('prosol_ruta_base', JSON.stringify(b)); } catch (e) {} }
        fuente = 'nube';
      } catch (e) { /* queda el catálogo */ }
    }
    return { ps, base, fuente };
  }

  async function abrir() {
    const tec = (E() && E().tecnico) || '';
    const fecha = HOY();
    const fondo = document.createElement('div');
    fondo.id = 'mrFondo';
    fondo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:flex-end;justify-content:center';
    fondo.innerHTML = `<div style="background:#fff;width:100%;max-width:620px;max-height:92vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px">
      <div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px">🧭 Mi ruta de hoy</b><span style="font-size:12px;color:#566573">${esc(tec)} · ${esc(fecha)}</span>
      <button id="mrX" style="margin-left:auto;border:0;background:#eee;border-radius:8px;padding:6px 10px">✕</button></div><div id="mrC" style="margin-top:8px">Cargando…</div></div>`;
    document.body.appendChild(fondo);
    const cerrar = () => fondo.remove();
    fondo.querySelector('#mrX').onclick = cerrar;
    fondo.onclick = (e) => { if (e.target === fondo) cerrar(); };
    if (!tec) { fondo.querySelector('#mrC').textContent = 'Ingrese con su usuario de técnico.'; return; }
    const { ps, base, fuente } = await datos(fecha, tec);
    const C = fondo.querySelector('#mrC'); if (!C) return;
    if (!ps.length) { C.innerHTML = '<p>No tiene visitas asignadas para hoy.</p>'; return; }
    const o = R().ordenar(ps, base), r = R().tramos(o.lista, base);
    const todo = R().enlaceMapa(r.paradas, base);
    C.innerHTML = `<p style="font-size:13px;color:#566573;margin:0 0 8px">${r.paradas.length} visita(s) · ≈ ${r.km} km · ≈ ${r.min} min de viaje · ${o.sugerido ? 'orden sugerido' : 'orden de oficina'}
        · ${base ? 'sale de ' + esc(base.nombre) : 'sin punto de partida'} · datos: ${fuente}</p>
      ${todo ? `<a href="${todo}" target="_blank" rel="noopener" id="mrTodo" style="display:block;text-align:center;background:#F5A623;color:#1C2733;font-weight:700;padding:12px;border-radius:10px;text-decoration:none;margin-bottom:10px">🗺 Abrir ruta completa en Google Maps</a>` : ''}
      ${r.paradas.map((p) => { const g = R().gps(p); return `<div class="mr-p" style="border:1px solid #E5E8EB;border-radius:12px;padding:10px;margin-bottom:8px">
        <div style="display:flex;gap:8px;align-items:flex-start"><span style="background:#F5A623;color:#1C2733;font-weight:700;border-radius:50%;min-width:26px;height:26px;display:flex;align-items:center;justify-content:center">${p.n}</span>
        <div style="flex:1"><b>${esc(p.hora ? p.hora + ' · ' : '')}${esc(p.cliente)}</b><br><span style="font-size:13px;color:#566573">${esc(p.serie)} · ${esc(p.tipo)}</span>
        ${[p.direccion, p.ciudadela, p.ciudad].filter(Boolean).length ? `<br><span style="font-size:13px">📍 ${esc([p.direccion, p.ciudadela, p.ciudad].filter(Boolean).join(', '))}</span>` : ''}
        ${p.contacto || p.telefono ? `<br><span style="font-size:13px">👤 ${esc(p.contacto)} ${p.telefono ? `<a href="tel:${esc(p.telefono)}">${esc(p.telefono)}</a>` : ''}</span>` : ''}
        ${p.km != null ? `<br><span style="font-size:12px;color:#566573">≈ ${p.km} km · ≈ ${p.min} min desde la anterior</span>` : ''}</div></div>
        <div style="display:flex;gap:6px;margin-top:8px">${g ? `<a href="${R().comoLlegar(g)}" target="_blank" rel="noopener" style="flex:1;text-align:center;background:#1C2733;color:#fff;padding:9px;border-radius:8px;text-decoration:none;font-weight:700">🧭 Google Maps</a>
          <a href="${R().waze(g)}" target="_blank" rel="noopener" style="flex:1;text-align:center;background:#33CCFF;color:#0b2b3b;padding:9px;border-radius:8px;text-decoration:none;font-weight:700">🚗 Waze</a>`
          : '<span style="font-size:12px;color:#B9770E">Sin GPS: al registrar la OT aquí se guarda la ubicación.</span>'}</div></div>`; }).join('')}`;
  }
  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#btn-mi-ruta')) abrir(); });
  window.PROSOL_MI_RUTA = { abrir, datos };
})();
