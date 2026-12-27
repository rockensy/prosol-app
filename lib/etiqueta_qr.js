/* lib/etiqueta_qr.js · PROSOL v4.48 · Etiqueta de servicio de 58 mm con QR (web y celular).
   Aprobado por Luis (checklist P1–P7, 27/12/2026):
   · Botón «🏷 Etiqueta QR» en la OT realizada (web: ficha de la OT; celular: detalle de la OT del historial).
   · Datos leídos de la nube con la misma función pública de la página del historial (historial_equipo), así el texto
     impreso, el QR y la página coinciden. El próximo mantenimiento sale del motor de reglas del sistema.
   · El QR lleva la SERIE en la primera línea (el lector del celular la reconoce) + los datos + el enlace del historial.
   · Imprimir es una acción aparte: nunca cierra ni cambia la OT. Se genera un PDF de 58 mm de ancho (Epson TM-P20II)
     que se imprime desde el diálogo de impresión del equipo. Necesita internet (la OT debe estar ya en la nube).
   Fuera del IIFE de app.js; el escritorio genera la misma etiqueta con modules/_pdf_etiqueta.py. */
window.PROSOL_ETIQUETA = (() => {
  'use strict';
  const SB = 'https://nildkoxrgbdqzrunqogz.supabase.co/rest/v1/rpc/historial_equipo';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pbGRrb3hyZ2JkcXpydW5xb2d6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI2Mzg0MjgsImV4cCI6MjA5ODIxNDQyOH0.DmPYmWpAeiwIhm72y2soUG__sVxlok4WQvxrjoGq3Gs';
  const URL_HIST = 'https://rockensy.github.io/prosol-app/equipo.html';   // Q2: GitHub por ahora; al pasar al hosting se cambia aquí
  const TIPO = { 'PREVENTIVO': 'Mantenimiento preventivo', 'VISITA EXPRESS LITE': 'Visita express', 'VISITA EXPRESS PLUS': 'Visita express con cambio de aceite',
                 'PRIMER MANTENIMIENTO': 'Primer mantenimiento', 'ARRANQUE INICIAL': 'Arranque inicial', 'CORRECTIVO': 'Correctivo' };
  const CAT = { PREVENTIVO: 'Preventivo', CORRECTIVO: 'Correctivo', INSPECCION: 'Inspección / visita' };
  const fecha = (f) => { if (!f) return ''; const [y, m, d] = String(f).slice(0, 10).split('-'); return d + '/' + m + '/' + y; };
  const horas = (h) => (h === null || h === undefined || h === '') ? '' : (Math.round(Number(h) * 10) / 10) + ' h';
  const aviso = (m) => { if (window.PROSOL_WEB && PROSOL_WEB.toast) PROSOL_WEB.toast(m); else if (typeof toast === 'function') toast(m); else alert(m); };

  function cargar(src) {
    return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = () => no(new Error('No se pudo cargar ' + src)); document.head.appendChild(s); });
  }
  async function libs() {
    if (!(window.jspdf && window.jspdf.jsPDF)) await cargar('lib/jspdf.umd.min.js');
    if (typeof window.qrcode !== 'function') await cargar('lib/qrcode.js');
  }

  // Datos de la etiqueta (mismo formato que el escritorio, _pdf_etiqueta.datos_etiqueta)
  function datos(d, ot) {
    const e = d.equipo, o = (d.historial || []).find((x) => String(x.ot) === String(ot));
    if (!o) return null;
    const servicio = o.tipos ? o.tipos.split(' + ').map((t) => TIPO[t] || t).join(' + ') : CAT[o.categoria];
    const p = d.proximo;
    const prox = p ? [p.meta_horas != null ? horas(p.meta_horas) : '', fecha(p.fecha)].filter(Boolean).join(' o ') : '';
    return {
      equipo: [e.codigo, e.marca || 'GENERAC', e.modelo].filter(Boolean).join(' '),
      serie: e.serie, cliente: e.cliente || '', servicio, horas: horas(o.horas), fecha: fecha(o.fecha),
      tecnico: o.tecnico || '', ot: String(ot), proximo: prox,
      url: URL_HIST + '?s=' + encodeURIComponent(e.serie) + '&ot=' + encodeURIComponent(ot),
    };
  }
  function textoQR(x) {
    return ['SERIE: ' + x.serie, 'EQUIPO: ' + x.equipo, 'CLIENTE: ' + x.cliente, 'SERVICIO: ' + x.servicio,
            'OT: ' + x.ot + ' - ' + x.fecha, 'HORAS: ' + (x.horas || '-'), 'TECNICO: ' + (x.tecnico || '-'),
            'PROXIMO: ' + (x.proximo || '-'), 'PROSOL S.A. - Servicio Autorizado Generac', x.url].join('\n');
  }

  function pdf(x) {
    const { jsPDF } = window.jspdf;
    const W = 58, M = 5, AN = W - 2 * M;            // 58 mm de papel, 48 mm útiles
    const medir = new jsPDF({ unit: 'mm', format: [W, 200] });
    const lineas = (doc, t, tam) => { doc.setFontSize(tam); return doc.splitTextToSize(t, AN); };
    const filas = [['Equipo', x.equipo], ['Serie', x.serie], ['Cliente', x.cliente], ['Servicio', x.servicio],
                   ['Horas', x.horas || '-'], ['Fecha', x.fecha], ['Técnico', x.tecnico || '-'], ['OT N°', x.ot]];
    let alto = 22;
    filas.forEach(([k, v]) => { alto += lineas(medir, k + ': ' + v, 8).length * 3.6; });
    alto += 12 + 40 + 12;
    const doc = new jsPDF({ unit: 'mm', format: [W, Math.ceil(alto)] });
    let y = 8;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('PROSOL S.A.', W / 2, y, { align: 'center' }); y += 4;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.text('SERVICIO AUTORIZADO GENERAC', W / 2, y, { align: 'center' }); y += 3;
    doc.setLineWidth(0.3); doc.line(M, y, W - M, y); y += 4;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('SERVICIO', W / 2, y, { align: 'center' }); y += 4.5;
    filas.forEach(([k, v]) => {
      const ls = lineas(doc, k + ': ' + v, 8);
      ls.forEach((l, i) => {
        if (i === 0) { doc.setFont('helvetica', 'bold'); doc.text(k + ':', M, y); const wk = doc.getTextWidth(k + ': ');
          doc.setFont('helvetica', 'normal'); doc.text(l.slice(k.length + 1).trimStart(), M + wk, y); }
        else { doc.setFont('helvetica', 'normal'); doc.text(l, M, y); }
        y += 3.6;
      });
    });
    y += 1.5;
    doc.setLineWidth(0.4); doc.rect(M, y, AN, 8);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
    doc.text(doc.splitTextToSize('PRÓXIMO: ' + (x.proximo || '-'), AN - 2)[0], W / 2, y + 5.2, { align: 'center' });
    y += 11;
    const qr = window.qrcode(0, 'M'); qr.addData(textoQR(x), 'Byte'); qr.make();
    const n = qr.getModuleCount(), lado = 38, m = lado / n, x0 = (W - lado) / 2;
    doc.setFillColor(0, 0, 0);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) doc.rect(x0 + c * m, y + r * m, m + 0.01, m + 0.01, 'F');
    y += lado + 3.5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5);
    doc.splitTextToSize('Escanee con la cámara — Sin internet: lee estos datos. Con internet: abre el historial', AN)
      .forEach((l) => { doc.text(l, W / 2, y, { align: 'center' }); y += 2.8; });
    doc.setFontSize(5.5); doc.text('Potenciado por ROCKENSY S.A. & MIG', W / 2, y + 1, { align: 'center' });
    return doc;
  }

  // v4.49: consulta pública del historial (la usan también el escáner del celular y la etiqueta de la OT recién cerrada)
  async function consultar(serie, ot) {
    const r = await fetch(SB, { method: 'POST', cache: 'no-store',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_serie: String(serie).trim(), p_ot: ot ? String(ot).trim() : null }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  // v4.49 · M5: etiqueta con datos ya armados (formato de historial_equipo); win = ventana abierta antes de los await
  async function imprimirDatos(d, ot, win) {
    try {
      await libs();
      const x = datos(d, ot);
      if (!x) throw new Error('No se encontró la OT ' + ot + '.');
      const url = pdf(x).output('bloburl');
      if (win) win.location.href = url; else window.open(url, '_blank');
    } catch (err) {
      if (win) win.close();
      aviso('🏷 Etiqueta: ' + err.message);
    }
  }

  async function imprimir(serie, ot) {
    if (!serie || !ot) { aviso('La OT no tiene serie o número de OT.'); return; }
    if (!navigator.onLine) { aviso('📶 Para la etiqueta se necesita internet (los datos se leen de la nube).'); return; }
    const win = window.open('', '_blank');                       // se abre antes del await (bloqueo de ventanas emergentes)
    try {
      await libs();
      const r = await fetch(SB, { method: 'POST', cache: 'no-store',
        headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_serie: String(serie).trim(), p_ot: String(ot).trim() }) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      if (!d || !d.ok) throw new Error(d && d.error === 'NO_ENCONTRADO' ? 'El equipo con serie ' + serie + ' no está en la nube.' : 'No se pudo leer el equipo.');
      const x = datos(d, ot);
      if (!x) throw new Error('La OT ' + ot + ' aún no está en la nube como realizada. Envíela/sincronícela y vuelva a intentar.');
      const url = pdf(x).output('bloburl');
      if (win) win.location.href = url; else window.open(url, '_blank');
    } catch (err) {
      if (win) win.close();
      aviso('🏷 Etiqueta: ' + err.message);
    }
  }

  // Celular: botón en el detalle de la OT del historial (#sheet-orden), sin tocar el IIFE base
  function botonCelular() {
    const sh = document.getElementById('sheet-orden'), body = document.getElementById('sheet-orden-body');
    if (!sh || !body || sh.hidden || body.querySelector('#btn-etiqueta-qr')) return;
    const est = typeof window._prosolEstado === 'function' ? window._prosolEstado() : window._prosolEstado;
    const h = est && est.historial && est.historial[est._ordenHist];
    if (!h || !h.NUMERO_OT || !h.SERIE) return;
    const b = document.createElement('button');
    b.id = 'btn-etiqueta-qr'; b.className = 'btn'; b.type = 'button';
    b.style.cssText = 'margin-top:10px;width:100%;background:var(--grafito,#1C2733);color:#fff';
    b.textContent = '🏷 Imprimir etiqueta QR';
    b.onclick = () => imprimir(h.SERIE, h.NUMERO_OT);
    body.appendChild(b);
  }
  function vigilar() {
    const sh = document.getElementById('sheet-orden');
    if (!sh) return;
    new MutationObserver(botonCelular).observe(sh, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vigilar); else vigilar();

  return { imprimir, imprimirDatos, consultar, libs, URL_HIST, _datos: datos, _textoQR: textoQR, _pdf: pdf };
})();
