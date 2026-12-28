/* lib/movil_qr.js · PROSOL v4.49/v4.51 · Celular: escanear QR / código de barras del equipo, ver su historial y etiqueta de la OT recién cerrada.
   Aprobado por Luis (checklist v4.49, M1–M5, 27/12/2026):
   · M1 Menú › Equipos: «⛶ Escanear QR / código de barras» (etiqueta QR de PROSOL o código de barras de la serie Generac) o escribir la serie.
   · M2 Historial en pantalla. Con internet: nube (historial_equipo, el mismo de la página pública). Sin internet: catálogo del celular.
   · M3 «📄 PDF» en el encabezado: PDF liviano solo con texto, generado en el celular (no se sube a la nube).
   · M4 Tocar una OT: abre su PDF guardado (con internet) o muestra sus datos con opción de PDF liviano.
   · M5 «🏷 Imprimir etiqueta» en la ventana «Orden guardada» (sirve para OT programadas y OT nuevas): datos de la OT recién cerrada +
     historial (nube o catálogo) + motor de reglas del celular (lib/reglas_mantto.js) para el próximo mantenimiento.
   Fuera del IIFE de app.js: solo lee window._prosolEstado y navega con data-go. */
(() => {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const est = () => (typeof window._prosolEstado === 'function' ? window._prosolEstado() : window._prosolEstado) || {};
  const ESC = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fecha = (f) => { if (!f) return ''; const [y, m, d] = String(f).slice(0, 10).split('-'); return d + '/' + m + '/' + y; };
  const horas = (h) => (h === null || h === undefined || h === '') ? '' : (Math.round(Number(h) * 10) / 10) + ' h';
  const aviso = (m) => { const t = document.getElementById('toast'); if (!t) { alert(m); return; }
    t.textContent = m; t.className = 'toast'; t.hidden = false; clearTimeout(aviso._t); aviso._t = setTimeout(() => { t.hidden = true; }, 3500); };
  const TIPO = { 'PREVENTIVO': 'Mantenimiento preventivo', 'VISITA EXPRESS LITE': 'Visita express', 'VISITA EXPRESS PLUS': 'Visita express con cambio de aceite',
                 'PRIMER MANTENIMIENTO': 'Primer mantenimiento', 'ARRANQUE INICIAL': 'Arranque inicial', 'CORRECTIVO': 'Correctivo' };
  const CAT = { PREVENTIVO: ['Preventivo', '#1E8449', '#E9F7EF'], CORRECTIVO: ['Correctivo', '#C0392B', '#FDEDEC'], INSPECCION: ['Inspección / visita', '#2471A3', '#EBF5FB'] };
  const servicio = (o) => o.tipos ? o.tipos.split(' + ').map((t) => TIPO[t] || t).join(' + ') : (CAT[o.categoria] || ['—'])[0];
  const CREDITO = 'Potenciado por ROCKENSY S.A. & MIG — Tec. Master Luis Martínez Ibáñez';
  let actual = null;   // { d, origen: 'NUBE'|'CATALOGO', catFecha, otMarcada }

  // ── lectura del código ────────────────────────────────────────────────────────────────
  function serieDe(txt) {
    const t = String(txt || '').trim();
    const m1 = t.match(/[?&]s=([^&\s]+)/); if (m1) { const m2 = t.match(/[?&]ot=([^&\s]+)/); return { serie: decodeURIComponent(m1[1]), ot: m2 ? decodeURIComponent(m2[1]) : null }; }
    const m3 = t.match(/SERIE:\s*([^\s/]+)/i); if (m3) { const m4 = t.match(/\bOT:\s*([^\s-]+)/i); return { serie: m3[1], ot: m4 ? m4[1] : null }; }
    return { serie: t.split(/\s+/)[0], ot: null };
  }

  // ── datos del catálogo del celular ────────────────────────────────────────────────────
  function equipoCat(serie) {
    const cat = est().catalogo || {};
    const e = (cat.equipos || []).find((x) => String(x.SERIE || '') === serie);
    if (!e) return null;
    const c = (cat.clientes || []).find((x) => x.ID_CLIENTE === e.ID_CLIENTE || x.ID_SB === e.ID_CLIENTE) || {};
    return { codigo: e.ID_EQUIPO || e.CODIGO || null, serie: e.SERIE, marca: e.MARCA || 'GENERAC', modelo: e.MODELO || null, potencia_kw: e.POTENCIA_KW,
             combustible: e.COMBUSTIBLE || null, estado: e.ESTADO || null, cliente: c.RAZON_SOCIAL || null, ubicacion: e.UBICACION || null,
             ciudad: c.CIUDAD || null, horas_operacion: e.HORAS_OPERACION };
  }
  const actsTxt = (a) => (a || []).map((x) => x.DESCRIPCION).filter(Boolean).join(' ; ') || null;
  function otsCat(serie) {
    const e = est(), cat = e.catalogo || {}, vistos = new Set(), out = [];
    (cat.historial_ot || []).filter((o) => String(o.SERIE || '') === serie && (!o.ESTADO || o.ESTADO === 'REALIZADO')).forEach((o) => {
      vistos.add(String(o.NUMERO_OT));
      out.push({ numero_ot: o.NUMERO_OT, fecha: o.FECHA, horas: o.HORAS_MAQUINA, tipo_ot: o.TIPO_OT, trabajo: o.TRABAJO_REALIZADO,
                 actividades: actsTxt(o.ACTIVIDADES), ctrl: 0, tecnico: null, pdf: o.PDF_URL || null });
    });
    (e.historial || []).filter((o) => String(o.SERIE || '') === serie && o.NUMERO_OT && !vistos.has(String(o.NUMERO_OT)) && (o.ESTADO || 'REALIZADO') === 'REALIZADO')
      .forEach((o) => out.push({ numero_ot: o.NUMERO_OT, fecha: o.FECHA, horas: o.HORAS_MAQUINA, tipo_ot: o.TIPO_OT, trabajo: o.TRABAJO_REALIZADO,
                                 actividades: actsTxt(o.ACTIVIDADES), ctrl: 0, tecnico: null, pdf: null }));
    return out;
  }
  const otsDeNube = (d) => (d.historial || []).map((x) => ({ numero_ot: x.ot, fecha: x.fecha, horas: x.horas, tipo_ot: x.tipos, trabajo: x.trabajo,
    actividades: x.actividades, ctrl: x.ctrl ? 1 : 0, tecnico: x.tecnico, pdf: x.pdf }));

  // ── v4.58: detalle técnico de cada OT (actividades, trabajo, observaciones y recomendaciones de campo; sin valores) ──
  async function conDetalle(d, serie) {
    if (!d || !d.ok || !navigator.onLine || typeof API === 'undefined' || !API.rpc) return d;
    try {
      const det = await API.rpc('historial_ot_detalle', { p_serie: serie });
      const m = {}; (det || []).forEach((x) => { m[String(x.ot) + '|' + x.fecha] = x; });
      (d.historial || []).forEach((o) => {
        const x = m[String(o.ot) + '|' + o.fecha]; if (!x) return;
        o.acts_det = x.actividades || []; o.obs = x.observaciones || ''; o.obs_ot = x.observacion_ot || ''; o.rec = x.recomendaciones || '';
        o.tipo_ot = x.tipo_ot || ''; o.prioridad = x.prioridad || ''; o.estado = x.estado || ''; o.cliente = x.cliente || '';
        o.fotos = x.fotos || []; o.firmas = [x.firma_solicita, x.firma_recibe, x.firma_realiza]; o.detalle = true;
        if (x.horas != null && o.horas == null) o.horas = x.horas;
        if (x.trabajo) o.trabajo = x.trabajo; if (x.tecnico) o.tecnico = x.tecnico;
      });
    } catch (e) { /* sin detalle: queda el historial */ }
    return d;
  }
  const actsLista = (o) => o.acts_det && o.acts_det.length
    ? o.acts_det.map((a) => a.descripcion + (Number(a.cantidad) > 1 ? ' (x' + Number(a.cantidad) + ')' : ''))
    : (o.actividades ? o.actividades.split(' ; ') : []);

  // ── M2: buscar y mostrar ──────────────────────────────────────────────────────────────
  async function buscar(valor) {
    const { serie, ot } = serieDe(valor);
    if (!serie) { aviso('Escriba o escanee la serie del equipo.'); return; }
    let d = null, origen = 'NUBE';
    if (navigator.onLine && window.PROSOL_ETIQUETA && PROSOL_ETIQUETA.consultar) {
      try { d = await PROSOL_ETIQUETA.consultar(serie, ot); } catch (e) { d = null; }
      if (d && !d.ok && d.error === 'NO_ENCONTRADO') { aviso('No hay un equipo con la serie ' + serie + ' en la nube.'); return; }
      if (d && !d.ok) d = null;
      if (d) d = await conDetalle(d, serie);
    }
    if (!d) {
      const eq = equipoCat(serie);
      if (!eq) { aviso(navigator.onLine ? 'No se pudo leer el equipo ' + serie + '.' : 'Sin internet: la serie ' + serie + ' no está en el catálogo del celular.'); return; }
      d = window.PROSOL_REGLAS.historial(eq, otsCat(serie));
      origen = 'CATALOGO';
    }
    actual = { d, origen, catFecha: (est().catalogo || {}).generado || '', otMarcada: ot };
    pintar();
    const b = $('#eqq-ir'); if (b) b.click();
  }

  function pintar() {
    const cont = $('#eqq-cuerpo'); if (!cont || !actual) return;
    const { d, origen, catFecha, otMarcada } = actual, e = d.equipo || {}, p = d.proximo;
    $('#eqq-titulo').textContent = 'Serie ' + (e.serie || '—');
    const fila = (k, v) => v === null || v === undefined || v === '' ? '' : `<div class="eq-k">${ESC(k)}</div><div class="eq-v">${ESC(v)}</div>`;
    const prox = p ? `<div style="border-radius:10px;padding:10px 12px;margin:10px 0;background:${p.vencido ? '#FDEDEC' : '#E9F7EF'};border:1px solid ${p.vencido ? '#E6B0AA' : '#A9DFBF'}">
        <div style="font-size:12px;color:#566573">Próximo mantenimiento</div>
        <div style="font-size:17px;font-weight:800;color:${p.vencido ? '#922B21' : '#1E8449'}">${ESC(fecha(p.fecha))}${p.meta_horas != null ? ' · ' + ESC(horas(p.meta_horas)) : ''}</div>
        <div style="font-size:13px">${ESC(TIPO[p.tipo] || p.tipo || '')}${p.vencido ? ' · VENCIDO' : (p.dias != null ? ' · en ' + p.dias + ' día(s)' : '')}${p.criterio ? ' · por ' + (p.criterio === 'HORAS' ? 'horas de uso' : 'fecha') : ''}</div></div>` : '';
    const lista = (d.historial || []).map((o, i) => {
      const c = CAT[o.categoria] || CAT.INSPECCION, marca = otMarcada && String(o.ot) === String(otMarcada);
      return `<li class="eqq-ot" data-i="${i}" style="list-style:none;border:1px solid ${marca ? '#1F3A5F' : '#E5E8E8'};border-left:5px solid ${c[1]};border-radius:10px;padding:9px 11px;margin:0 0 8px;background:#fff;cursor:pointer">
        <div style="display:flex;justify-content:space-between;gap:8px"><b>${ESC(fecha(o.fecha))} · OT ${ESC(o.ot || '—')}</b>
          <span style="font-size:11px;font-weight:700;color:${c[1]};background:${c[2]};border-radius:8px;padding:1px 7px;white-space:nowrap">${ESC(c[0])}</span></div>
        <div style="font-size:13px;color:#2C3E50;margin-top:2px">${ESC(servicio(o))}</div>
        <div style="font-size:12px;color:#566573;margin-top:2px">${[o.horas != null ? horas(o.horas) : '', o.tecnico || ''].filter(Boolean).map(ESC).join(' · ')} · 🔧 ver detalle técnico</div></li>`;
    }).join('');
    cont.innerHTML = `
      ${origen === 'CATALOGO' ? `<div style="background:#FEF5E7;border:1px solid #F5CBA7;color:#935116;border-radius:8px;padding:7px 10px;font-size:13px;margin:0 0 8px">📶 Sin internet · catálogo del ${ESC(fecha(catFecha) || catFecha || '—')}</div>` : ''}
      <div class="card">
        <div class="row-title">${ESC([e.marca, e.modelo].filter(Boolean).join(' ') || 'Equipo')}${Number(e.potencia_kw) > 0 ? ' · ' + ESC(e.potencia_kw) + ' kW' : ''}</div>
        <div class="eq-cli">${ESC(e.cliente || 'Cliente no registrado')}</div>
        <div class="eq-grid">${fila('Serie', e.serie)}${fila('Código', e.codigo)}${fila('Ubicación', [e.ubicacion, e.ciudad].filter(Boolean).join(', '))}${fila('Horómetro', e.horometro != null ? horas(e.horometro) : '')}${fila('Combustible', e.combustible)}</div>
        ${prox}
      </div>
      <h2 class="section-h">Historial (${(d.historial || []).length})</h2>
      ${lista ? `<ul style="padding:0;margin:0">${lista}</ul>` : '<p class="hint">Sin trabajos registrados para este equipo.</p>'}`;
    cont.querySelectorAll('.eqq-ot').forEach((li) => li.addEventListener('click', () => abrirOT(d.historial[+li.dataset.i])));
  }

  // ── M4: una OT del historial ──────────────────────────────────────────────────────────
  function abrirOT(o) {
    if (!o) return;
    // v4.59: con señal se abre la OT con su formato (encabezado, datos, actividades con cantidad, trabajo, observaciones,
    // recomendaciones, fotos y firmas) pero SIN valores de liquidación. Sin señal: la ficha con los mismos datos.
    if (o.detalle && navigator.onLine) { pdfFormato([o], 'OT_' + (o.ot || '')); return; }
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9999;display:flex;align-items:flex-end;justify-content:center';
    const f = (k, v) => v ? `<div style="font-size:12px;color:#566573;margin-top:8px">${ESC(k)}</div><div style="font-size:14px;white-space:pre-wrap">${ESC(v)}</div>` : '';
    ov.innerHTML = `<div style="background:#fff;width:100%;max-width:560px;max-height:85vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px">
      <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">OT ${ESC(o.ot || '—')}</h3><button type="button" class="sheet-close" data-x>✕</button></div>
      ${f('Fecha', fecha(o.fecha))}${f('Servicio', servicio(o))}${f('Horas máquina', o.horas != null ? horas(o.horas) : '')}${f('Técnico', o.tecnico)}
      ${f('Actividades cargadas', actsLista(o).map((t) => '• ' + t).join('\n'))}${f('Trabajo realizado', o.trabajo)}
      ${f('Observaciones de campo', [o.obs, o.obs_ot].filter(Boolean).join('\n'))}${f('Recomendaciones', o.rec)}
      <button type="button" class="btn btn-primary btn-block" data-pdf style="margin-top:12px">📄 PDF liviano de esta OT</button></div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (ev) => { if (ev.target === ov || ev.target.closest('[data-x]')) ov.remove(); });
    ov.querySelector('[data-pdf]').onclick = () => (o.detalle ? pdfFormato([o], 'OT_' + (o.ot || '')) : pdfLiviano([o], 'OT_' + (o.ot || '')));
  }

  // ── v4.59: OT con el formato de la orden de trabajo, sin valores (área técnica) ────────
  const imgCache = {};
  async function dataUrl(src) {
    if (imgCache[src]) return imgCache[src];
    const r = await fetch(src, { cache: 'force-cache' }); if (!r.ok) throw new Error('img ' + r.status);
    const b = await r.blob();
    const u = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
    const dim = await new Promise((ok) => { const im = new Image(); im.onload = () => ok([im.naturalWidth, im.naturalHeight]); im.onerror = () => ok([4, 3]); im.src = u; });
    return (imgCache[src] = { u, w: dim[0], h: dim[1], f: /png/i.test(b.type) ? 'PNG' : 'JPEG' });
  }
  async function pdfFormato(ots, nombre) {
    if (!actual) return;
    const win = window.open('', '_blank');
    try {
      if (!(window.jspdf && window.jspdf.jsPDF)) await PROSOL_ETIQUETA.libs();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 14, AN = W - 2 * M;
      const OSC = [28, 39, 51], NAR = [245, 166, 35], LBL = [199, 127, 18], GRI = [213, 216, 220];
      const e = actual.d.equipo || {};
      const logos = {};
      for (const k of ['prosol', 'rockensy', 'mig']) { try { logos[k] = await dataUrl('img/logo_' + k + '_pdf.jpg'); } catch (x) { logos[k] = null; } }
      const generado = new Date().toLocaleString('es-EC');
      const pie = () => {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(119);
        doc.text(CREDITO, M, 289); doc.text('Generado: ' + generado + ' · historial técnico', W - M, 289, { align: 'right' }); doc.setTextColor(0);
      };
      for (let n = 0; n < ots.length; n++) {
        const o = ots[n];
        if (n) { pie(); doc.addPage(); }
        let y = 12;
        const salto = (h) => { if (y + h > 280) { pie(); doc.addPage(); y = 14; } };
        // encabezado: PROSOL · ORDEN DE TRABAJO N° ot-serie · ROCKENSY · MIG
        const logo = (l, x, w) => { if (!l) return; const h = Math.min(14, w * l.h / l.w), w2 = h * l.w / l.h; doc.addImage(l.u, l.f, x, y + (14 - h) / 2, w2, h); };
        logo(logos.prosol, M, 26); logo(logos.rockensy, 150, 22); logo(logos.mig, 174, 22);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...OSC);
        doc.text('ORDEN DE TRABAJO', 98, y + 5.5, { align: 'center' });
        doc.text('N° ' + (o.ot || '—') + '-' + (e.serie || ''), 98, y + 11.5, { align: 'center' }); doc.setTextColor(0);
        y += 19;
        // datos generales (rejilla de 4 columnas, etiquetas en naranja)
        const cols = [24, 64, 24, 70], x0 = [M, M + 24, M + 88, M + 112];
        const filas = [
          ['Fecha:', fecha(o.fecha), 'Tipo:', o.tipo_ot || servicio(o)],
          ['Cliente:', o.cliente || e.cliente || '', 'Prioridad:', o.prioridad || ''],
          ['Serie:', e.serie || '', 'Estado:', o.estado || 'REALIZADO'],
          ['Equipo:', [e.marca, e.modelo].filter(Boolean).join(' '), 'Horas op.:', o.horas != null ? String(o.horas) : ''],
          ['Técnico(s):', o.tecnico || '', '', '']];
        doc.setFontSize(9);
        filas.forEach((f) => {
          const t1 = doc.splitTextToSize(f[1] || '—', cols[1] - 3), t3 = doc.splitTextToSize(f[3] || (f[2] ? '—' : ''), cols[3] - 3);
          const h = Math.max(t1.length, t3.length) * 4 + 3;
          doc.setDrawColor(...GRI); doc.setLineWidth(0.3);
          for (let i = 0; i < 4; i++) doc.rect(x0[i], y, cols[i], h);
          doc.setFont('helvetica', 'normal'); doc.setTextColor(...LBL); doc.text(f[0], x0[0] + 1.5, y + 4.2); if (f[2]) doc.text(f[2], x0[2] + 1.5, y + 4.2);
          doc.setTextColor(0); doc.text(t1, x0[1] + 1.5, y + 4.2); doc.text(t3, x0[3] + 1.5, y + 4.2);
          y += h;
        });
        y += 7;
        const titulo = (t) => { salto(12); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...OSC); doc.text(t, M, y); doc.setTextColor(0); y += 3; };
        // actividades: descripción y cantidad (sin valores)
        titulo('MANO DE OBRA / ACTIVIDADES');
        const acts = (o.acts_det && o.acts_det.length) ? o.acts_det : actsLista(o).map((t) => ({ descripcion: t, cantidad: null }));
        doc.setFillColor(...OSC); doc.rect(M, y, AN, 6, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
        doc.text('Descripción', M + 2, y + 4.1); doc.text('Cant.', W - M - 2, y + 4.1, { align: 'right' }); doc.setTextColor(0); y += 6;
        if (!acts.length) { doc.setDrawColor(...GRI); doc.rect(M, y, AN, 6); doc.setTextColor(120); doc.text('Sin actividades cargadas en la OT (ver trabajo realizado).', M + 2, y + 4.1); doc.setTextColor(0); y += 6; }
        acts.forEach((a) => {
          const t = doc.splitTextToSize(a.descripcion || '', AN - 24), h = t.length * 3.8 + 2.4;
          salto(h); doc.setDrawColor(...GRI); doc.rect(M, y, AN - 18, h); doc.rect(W - M - 18, y, 18, h);
          doc.text(t, M + 2, y + 4); doc.text(a.cantidad != null ? String(Number(a.cantidad)) : '', W - M - 2, y + 4, { align: 'right' }); y += h;
        });
        doc.setFillColor(...NAR); doc.rect(M, y, AN, 2.2, 'F'); y += 9;
        const bloque = (t, v) => {
          if (!v) return; titulo(t); y += 2; doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
          doc.splitTextToSize(String(v), AN).forEach((l) => { salto(4.4); doc.text(l, M, y); y += 4.4; }); y += 4;
        };
        bloque('TRABAJO REALIZADO', o.trabajo);
        bloque('OBSERVACIONES DE CAMPO', [o.obs, o.obs_ot].filter(Boolean).join('\n'));
        bloque('RECOMENDACIONES', o.rec);
        // fotos / evidencias (4 por fila)
        const fotos = [];
        for (const u of (o.fotos || [])) { try { fotos.push(await dataUrl(u)); } catch (x) { /* foto no disponible */ } }
        if (fotos.length) {
          titulo('FOTOS / EVIDENCIAS'); y += 2;
          const cw = AN / 4, fh = 30;
          fotos.forEach((f, i) => {
            if (i % 4 === 0) { if (i) y += fh + 3; salto(fh + 3); }
            const r = Math.min((cw - 4) / f.w, fh / f.h), w = f.w * r, h = f.h * r, x = M + (i % 4) * cw + (cw - w) / 2;
            doc.addImage(f.u, f.f, x, y + (fh - h) / 2, w, h);
          });
          y += fh + 8;
        }
        // firmas
        salto(18); y += 6;
        const fr = o.firmas || [];
        ['Solicitado por', 'Recibido por', 'Aprobado por', 'Realizado por'].forEach((t, i) => {
          const cx = M + AN / 8 + i * AN / 4;
          doc.setDrawColor(120); doc.line(cx - 17, y, cx + 17, y);
          doc.setFontSize(8); doc.text(String((i === 0 ? fr[0] : i === 1 ? fr[1] : i === 3 ? (fr[2] || o.tecnico) : '') || t), cx, y + 4.5, { align: 'center' });
        });
      }
      pie();
      const url = doc.output('bloburl');
      if (win) win.location.href = url; else window.open(url, '_blank');
    } catch (err) { if (win) win.close(); aviso('📄 PDF: ' + err.message); }
  }

  // ── M3: PDF liviano (solo texto, en el celular) ───────────────────────────────────────
  async function pdfLiviano(ots, nombre) {
    if (!actual) return;
    const win = window.open('', '_blank');
    try {
      if (!(window.jspdf && window.jspdf.jsPDF)) await PROSOL_ETIQUETA.libs();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 14, AN = W - 2 * M;
      const e = actual.d.equipo || {}, p = actual.d.proximo;
      let y = 16;
      const salto = (h) => { if (y + h > 282) { pie(); doc.addPage(); y = 16; } };
      const pie = () => { doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(120); doc.text(CREDITO, W / 2, 291, { align: 'center' }); doc.setTextColor(0); };
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text('PROSOL S.A. · Servicio Autorizado Generac', M, y); y += 6;
      doc.setFontSize(11); doc.text('Historial del equipo · Serie ' + (e.serie || ''), M, y); y += 5;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
      const linea = (t, b) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.splitTextToSize(t, AN).forEach((l) => { salto(4.2); doc.text(l, M, y); y += 4.2; }); };
      linea('Equipo: ' + [e.codigo, e.marca, e.modelo].filter(Boolean).join(' ') + (Number(e.potencia_kw) > 0 ? ' · ' + e.potencia_kw + ' kW' : ''));
      linea('Cliente: ' + (e.cliente || '—') + (e.ubicacion || e.ciudad ? ' · ' + [e.ubicacion, e.ciudad].filter(Boolean).join(', ') : ''));
      if (e.horometro != null) linea('Horómetro: ' + horas(e.horometro));
      if (p) linea('Próximo mantenimiento: ' + fecha(p.fecha) + (p.meta_horas != null ? ' o ' + horas(p.meta_horas) : '') + ' · ' + (TIPO[p.tipo] || p.tipo || '') + (p.vencido ? ' · VENCIDO' : ''), true);
      linea('Generado en el celular: ' + new Date().toLocaleString('es-EC') + (actual.origen === 'CATALOGO' ? ' · sin internet (catálogo del ' + (fecha(actual.catFecha) || actual.catFecha) + ')' : ' · datos de la nube'));
      y += 2; doc.setLineWidth(0.3); doc.line(M, y, W - M, y); y += 5;
      ots.forEach((o) => {
        salto(12);
        linea(fecha(o.fecha) + '  ·  OT ' + (o.ot || '—') + '  ·  ' + servicio(o) + (o.horas != null ? '  ·  ' + horas(o.horas) : ''), true);
        if (o.tecnico) linea('Técnico: ' + o.tecnico);
        const al = actsLista(o); if (al.length) linea('Actividades: ' + al.join(' ; '));
        if (o.trabajo) linea('Trabajo realizado: ' + o.trabajo);
        const ob = [o.obs, o.obs_ot].filter(Boolean).join(' · '); if (ob) linea('Observaciones de campo: ' + ob);
        if (o.rec) linea('Recomendaciones: ' + o.rec);
        y += 2.5;
      });
      pie();
      const url = doc.output('bloburl');
      if (win) win.location.href = url; else window.open(url, '_blank');
    } catch (err) { if (win) win.close(); aviso('📄 PDF: ' + err.message); }
  }

  // ── M1: escáner (cámara con BarcodeDetector o serie escrita) ──────────────────────────
  let flujo = null, ciclo = null;
  function cerrarEscaner() {
    if (ciclo) { clearInterval(ciclo); ciclo = null; }
    if (flujo) { flujo.getTracks().forEach((t) => t.stop()); flujo = null; }
    const s = $('#eqq-scan'); if (s) s.remove();
  }
  async function abrirEscaner() {
    cerrarEscaner();
    const ov = document.createElement('div');
    ov.id = 'eqq-scan';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:14px';
    ov.innerHTML = `<div style="background:#fff;border-radius:14px;width:100%;max-width:440px;padding:14px">
      <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">⛶ Escanear equipo</h3><button type="button" class="sheet-close" id="eqq-scan-x">✕</button></div>
      <p style="font-size:13px;color:#566573;margin:6px 0 8px">Apunte a la etiqueta QR de PROSOL o al código de barras de la serie Generac.</p>
      <video id="eqq-video" playsinline muted style="width:100%;border-radius:10px;background:#000;max-height:46vh"></video>
      <p id="eqq-scan-msg" style="font-size:13px;margin:6px 0">Abriendo la cámara…</p>
      <div style="display:flex;gap:6px"><input id="eqq-manual" type="search" inputmode="text" placeholder="O escriba la serie" style="flex:1;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:16px">
        <button type="button" class="btn btn-primary" id="eqq-manual-ok">Buscar</button></div></div>`;
    document.body.appendChild(ov);
    const msg = $('#eqq-scan-msg'), man = $('#eqq-manual');
    $('#eqq-scan-x').onclick = cerrarEscaner;
    const usar = (v) => { cerrarEscaner(); buscar(v); };
    $('#eqq-manual-ok').onclick = () => { if (man.value.trim()) usar(man.value); };
    man.addEventListener('keydown', (e) => { if (e.key === 'Enter' && man.value.trim()) usar(man.value); });
    if (!('BarcodeDetector' in window)) { msg.textContent = 'Este teléfono no permite escanear aquí. Escriba la serie.'; $('#eqq-video').style.display = 'none'; return; }
    try {
      let fmts = ['qr_code', 'code_128', 'code_39'];
      try { const ok = await BarcodeDetector.getSupportedFormats(); fmts = fmts.filter((f) => ok.includes(f)); } catch (e) {}
      const det = new BarcodeDetector({ formats: fmts });
      flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (!$('#eqq-scan')) { cerrarEscaner(); return; }
      const v = $('#eqq-video'); v.srcObject = flujo; await v.play();
      msg.textContent = 'Buscando código…';
      ciclo = setInterval(async () => {
        try { const c = await det.detect(v); const val = c && c.length ? String(c[0].rawValue || '').trim() : ''; if (val) usar(val); } catch (e) {}
      }, 350);
    } catch (e) { msg.textContent = 'No se pudo abrir la cámara. Escriba la serie.'; }
  }

  // ── M5: etiqueta de la OT recién cerrada ──────────────────────────────────────────────
  async function etiquetaGuardada() {
    const h = est()._guardada;
    if (!h || !h.NUMERO_OT || !h.SERIE) { aviso('La OT no tiene número o serie.'); return; }
    const win = window.open('', '_blank');
    try {
      const serie = String(h.SERIE);
      let ots = null, eq = equipoCat(serie);
      if (navigator.onLine) {
        try { const d = await PROSOL_ETIQUETA.consultar(serie); if (d && d.ok) { ots = otsDeNube(d); if (!eq) eq = Object.assign({}, d.equipo, { horas_operacion: null }); } } catch (e) {}
      }
      if (!ots) ots = otsCat(serie);
      if (!eq) throw new Error('El equipo ' + serie + ' no está en el catálogo del celular.');
      ots = ots.filter((o) => String(o.numero_ot) !== String(h.NUMERO_OT));
      ots.push({ numero_ot: h.NUMERO_OT, fecha: h.FECHA, horas: h.HORAS_MAQUINA, tipo_ot: h.TIPO_OT, trabajo: h.TRABAJO_REALIZADO,
                 actividades: actsTxt(h.ACTIVIDADES), ctrl: 0, tecnico: est().tecnico || null, pdf: null });
      const d = window.PROSOL_REGLAS.historial(eq, ots);
      await PROSOL_ETIQUETA.imprimirDatos(d, h.NUMERO_OT, win);
    } catch (err) { if (win) win.close(); aviso('🏷 Etiqueta: ' + err.message); }
  }

  // ── v4.51 · H1: ficha del equipo (Equipos › abrir equipo) con el historial de la nube ──────────────────────
  // La ficha la arma app.js con el catálogo; aquí, al abrirse, se reemplaza el historial y el seguimiento con la nube
  // (misma función del escáner). Sin internet queda el catálogo con el aviso de su fecha.
  let fichaSerie = '';
  function filaSeg(etq, val) {
    const k = [...document.querySelectorAll('#eq-datos .eq-k')].find((x) => x.textContent.trim() === etq);
    const v = k && k.nextElementSibling; if (!v) return;
    const vacio = val === null || val === undefined || String(val).trim() === '';
    v.textContent = vacio ? '—' : String(val); v.classList.toggle('vacio', vacio);
  }
  function avisoCat(txt) {
    let a = document.getElementById('eq-hist-aviso');
    const ul = document.getElementById('eq-historial'); if (!ul) return;
    if (!txt) { if (a) a.remove(); return; }
    if (!a) { a = document.createElement('div'); a.id = 'eq-hist-aviso'; ul.parentNode.insertBefore(a, ul); }
    a.style.cssText = 'background:#FEF5E7;border:1px solid #F5CBA7;color:#935116;border-radius:8px;padding:7px 10px;font-size:13px;margin:0 0 8px';
    a.textContent = txt;
  }
  async function fichaEquipo() {
    const e = est()._equipoActual; if (!e || !e.SERIE) return;
    const serie = String(e.SERIE); fichaSerie = serie;
    if (!navigator.onLine || !(window.PROSOL_ETIQUETA && PROSOL_ETIQUETA.consultar)) {
      const f = (est().catalogo || {}).generado || '';
      avisoCat('📶 Sin internet · catálogo del ' + (fecha(f) || f || '—')); return;
    }
    let d = null;
    try { d = await PROSOL_ETIQUETA.consultar(serie); } catch (x) { d = null; }
    if (fichaSerie !== serie || est()._equipoActual !== e) return;            // ya se abrió otro equipo
    if (!d || !d.ok) { const f = (est().catalogo || {}).generado || ''; avisoCat('No se pudo leer la nube · catálogo del ' + (fecha(f) || f || '—')); return; }
    d = await conDetalle(d, serie);
    if (fichaSerie !== serie || est()._equipoActual !== e) return;
    avisoCat('');
    actual = { d, origen: 'NUBE', catFecha: '', otMarcada: null };
    const h = d.historial || [], ult = h[0], conH = h.find((o) => Number(o.horas) > 0);
    filaSeg('Última lectura de horas', d.equipo && d.equipo.horometro != null ? horas(d.equipo.horometro) + (conH ? ' · ' + fecha(conH.fecha) : '') : '');
    filaSeg('Última visita', ult ? fecha(ult.fecha) + ' · OT ' + (ult.ot || '—') : '');
    filaSeg('Tipo realizado', ult ? servicio(ult) : '');
    filaSeg('Visitas registradas', h.length);
    const ul = document.getElementById('eq-historial'), vacio = document.getElementById('eq-hist-vacio');
    if (!ul) return;
    if (vacio) vacio.hidden = h.length > 0;
    ul.innerHTML = '';
    h.forEach((o, i) => {
      const c = CAT[o.categoria] || CAT.INSPECCION, li = document.createElement('li');
      li.className = 'tl-item'; li.style.cursor = 'pointer';
      li.innerHTML = `<div class="tl-date">${ESC(fecha(o.fecha))} · OT ${ESC(o.ot || '—')}
          <span style="font-size:11px;font-weight:700;color:${c[1]};background:${c[2]};border-radius:8px;padding:1px 7px;margin-left:4px">${ESC(c[0])}</span></div>
        <div class="tl-meta">${ESC(servicio(o))}${o.horas != null ? ' · ' + ESC(horas(o.horas)) : ''}${o.tecnico ? ' · ' + ESC(o.tecnico) : ''}</div>
        ${o.trabajo ? `<div class="tl-acts">${ESC(String(o.trabajo).slice(0, 140))}</div>` : ''}
        <div class="tl-pdf" style="color:var(--azul);font-weight:600">🔧 Ver detalle técnico</div>`;
      li.addEventListener('click', () => abrirOT(h[i]));
      ul.appendChild(li);
    });
  }

  function enlazar() {
    const b = $('#btn-eq-escanear'); if (b) b.addEventListener('click', abrirEscaner);
    const p = $('#eqq-pdf'); if (p) p.addEventListener('click', () => { if (!actual) return; const h = actual.d.historial || [];
      (h.length && h[0].detalle && navigator.onLine ? pdfFormato : pdfLiviano)(h, 'Historial_' + ((actual.d.equipo || {}).serie || '')); });
    const g = $('#gd-etiqueta'); if (g) g.addEventListener('click', etiquetaGuardada);
    const ed = $('#eq-datos'); if (ed) new MutationObserver(() => { fichaEquipo(); }).observe(ed, { childList: true });   // v4.51 · H1
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enlazar); else enlazar();
  window.PROSOL_MOVIL_QR = { buscar, abrirEscaner, etiquetaGuardada, fichaEquipo, _serieDe: serieDe, _otsCat: otsCat, _equipoCat: equipoCat };
})();

/* v4.53 (Luis 27/12) · Celular › Programaciones: de la más reciente arriba a la más antigua al final.
   La lista la pinta app.js (no se toca); aquí solo se reordenan sus filas ya pintadas (conservan sus botones). */
(() => {
  const ordenar = (ul) => {
    const filas = [...ul.querySelectorAll(':scope > li.tw-row')];
    if (filas.length < 2) return;
    const k = (li) => ((li.querySelector('.tw-c1') || {}).textContent || '').trim();
    const orden = filas.slice().sort((a, b) => k(b).localeCompare(k(a)));
    if (orden.every((li, i) => li === filas[i])) return;
    orden.forEach((li) => ul.appendChild(li));
  };
  const enlazar = () => {
    const ul = document.getElementById('lista-prog'); if (!ul) return;
    let ocupado = false;
    new MutationObserver(() => { if (ocupado) return; ocupado = true; try { ordenar(ul); } finally { ocupado = false; } })
      .observe(ul, { childList: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enlazar); else enlazar();
})();
