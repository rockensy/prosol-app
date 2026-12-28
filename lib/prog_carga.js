/* PROSOL · lib/prog_carga.js (v4.45) — «📷 Cargar programación (foto / Excel)» (aprobado por Luis 14/12, P1–P9).
   Un solo formato para la web y el celular (en el celular, solo el ADMIN; la nube también lo verifica).
   1) Se elige la foto/captura de la hoja «Solicitudes de mantenimientos» o el Excel.
   2) La función de la nube «leer_programacion» la lee y valida cada fila contra el sistema (serie → equipo y cliente,
      visita ya cargada, visita pendiente para reprogramar, actividad del catálogo, insumos de la receta, técnico).
   3) Borrador: cada fila con su estado (NUEVA / REPROGRAMAR / REVISAR / YA CARGADA); se corrige y se vuelve a validar.
   4) «Aprobar y liberar» graba por el proceso normal (visita + actividades + insumos, liberada con visitas_liberar).
   Nada se escribe en el sistema sin la aprobación. Módulo fuera del IIFE base: window.PROSOL_PC. */
(() => {
  const FN = 'leer_programacion';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (x) => String(x).padStart(2, '0');
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const fmt = (f) => { const m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(f || ''); };
  const COLOR = { 'NUEVA': ['#E8F6EF', '#1E8449'], 'REPROGRAMAR': ['#EAF2FB', '#1F5F99'], 'REVISAR': ['#FEF5E7', '#B9770E'], 'YA CARGADA': ['#F2F3F4', '#5D6D7E'] };

  function rolNube() { try { const s = API.sesionNube && API.sesionNube(); return String((s && s.rol) || '').toUpperCase(); } catch (e) { return ''; } }
  function esAdminMovil() { return rolNube() === 'ADMIN'; }

  let st = { origen: 'web', filas: [], tecnicos: [], alTerminar: null, ocupado: false };

  function estilos() {
    if (document.getElementById('pcEstilos')) return;
    const s = document.createElement('style'); s.id = 'pcEstilos';
    s.textContent = `#pcFondo{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;overflow:auto;padding:12px}
#pcCaja{background:#fff;color:#1b2631;max-width:1100px;margin:0 auto;border-radius:12px;padding:14px 16px;font-size:14px}
#pcCaja h3{margin:0 0 8px;font-size:17px;color:#0b3d6e}#pcCaja .pc-fila{border:1px solid #d5dbdb;border-radius:10px;padding:10px;margin:8px 0}
#pcCaja .pc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 10px;margin-top:6px}
#pcCaja label{font-size:12px;color:#566573;display:block}#pcCaja input,#pcCaja select,#pcCaja textarea{width:100%;box-sizing:border-box;font-size:14px;padding:6px;border:1px solid #ccd1d1;border-radius:6px}
#pcCaja .pc-b{padding:8px 14px;border-radius:8px;border:1px solid #0b3d6e;background:#fff;color:#0b3d6e;font-size:14px;cursor:pointer;margin:4px 6px 4px 0}
#pcCaja .pc-b.prim{background:#0b3d6e;color:#fff}#pcCaja .pc-av{font-size:12px;color:#9a6407;margin-top:4px}
#pcCaja .pc-et{display:inline-block;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:700}#pcCaja .pc-min{font-size:12px;color:#566573}`;
    document.head.appendChild(s);
  }

  function cerrar() { const f = document.getElementById('pcFondo'); if (f) f.remove(); }

  async function abrir(opt) {
    opt = opt || {};
    st = { origen: opt.origen || 'web', filas: [], tecnicos: [], alTerminar: opt.alTerminar || null, ocupado: false };
    if (st.origen === 'movil' && !esAdminMovil()) { alert('En el celular, la carga de programación es solo para el administrador.'); return; }
    if (!API.hayNube()) { alert('Necesita conexión con la nube.'); return; }
    estilos(); cerrar();
    const f = document.createElement('div'); f.id = 'pcFondo';
    f.innerHTML = `<div id="pcCaja"><h3>📷 Cargar programación (foto / Excel)</h3>
      <div class="pc-min">Elija la foto o captura de «Solicitudes de mantenimientos», o el archivo Excel. El sistema la lee y la valida; nada se graba hasta que usted apruebe.</div>
      <div class="pc-grid" style="margin-top:10px">
        <div><label>Archivo (foto o Excel)</label><input type="file" id="pcArch" accept="image/*,.xlsx,.xlsm,.xls"></div>
        ${st.origen === 'movil' ? '<div><label>o elegir foto de la galería</label><input type="file" id="pcGal" accept="image/*"></div>'   // v4.54: galería del celular
          + '<div><label>o tomar foto ahora</label><input type="file" id="pcCam" accept="image/*" capture="environment"></div>' : ''}
        <div><label>Excel: filas desde la fecha</label><input type="date" id="pcDesde" value="${hoy()}"></div>
      </div>
      <div style="margin-top:8px"><button class="pc-b prim" id="pcLeer">Leer y validar</button><button class="pc-b" id="pcCerrar">Cerrar</button>
      <span id="pcMsg" class="pc-min"></span></div><div id="pcCuerpo"></div></div>`;
    document.body.appendChild(f);
    f.querySelector('#pcCerrar').onclick = cerrar;
    f.querySelector('#pcLeer').onclick = leer;
    // v4.54: se lee el último archivo elegido (galería, cámara o archivo/Excel)
    ['pcArch', 'pcGal', 'pcCam'].forEach((id) => { const el = f.querySelector('#' + id); if (el) el.addEventListener('change', () => { if (el.files && el.files[0]) st.archivo = el.files[0]; }); });
    ['pcGal', 'pcCam'].forEach((id) => { const el = f.querySelector('#' + id); if (el) el.addEventListener('change', leer); });
    try { st.tecnicos = (await API.select('tecnicos')).filter((t) => String(t.estado || 'ACTIVO').toUpperCase() === 'ACTIVO')
      .map((t) => [t.nombres, t.apellidos].filter(Boolean).join(' ').trim()).filter(Boolean); } catch (e) { st.tecnicos = []; }
  }

  const msg = (t) => { const m = document.getElementById('pcMsg'); if (m) m.textContent = t || ''; };

  // Foto: se reduce a 2000 px de lado mayor (JPEG) para enviarla rápido sin perder lectura
  function aBase64(file) {
    return new Promise((ok, mal) => {
      const esImg = /^image\//.test(file.type);
      const lr = new FileReader();
      lr.onerror = () => mal(new Error('No se pudo leer el archivo.'));
      lr.onload = () => {
        const url = String(lr.result || '');
        if (!esImg) return ok({ base64: url.split(',')[1] || '', tipo: file.type || '' });
        const im = new Image();
        im.onload = () => {
          const k = Math.min(1, 2000 / Math.max(im.width, im.height));
          const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          ok({ base64: cv.toDataURL('image/jpeg', 0.9).split(',')[1], tipo: 'image/jpeg' });
        };
        im.onerror = () => ok({ base64: url.split(',')[1] || '', tipo: file.type || 'image/jpeg' });
        im.src = url;
      };
      lr.readAsDataURL(file);
    });
  }

  async function leer() {
    if (st.ocupado) return;
    const file = st.archivo || (document.getElementById('pcArch').files || [])[0];
    if (!file) { msg('Elija primero la foto o el Excel.'); return; }
    st.ocupado = true; msg('Leyendo ' + file.name + '… (la foto puede tardar hasta un minuto)');
    try {
      const a = await aBase64(file);
      const r = await API.fn(FN, { accion: 'leer', origen: st.origen, desde: document.getElementById('pcDesde').value || hoy(),
        archivo: { nombre: file.name, tipo: a.tipo, base64: a.base64 } });
      st.filas = r.filas || [];
      msg((r.fuente === 'FOTO' ? 'Foto leída' : 'Excel leído') + ': ' + st.filas.length + ' fila(s). ' + (r.aviso || ''));
      pintar();
    } catch (e) { msg('⚠ ' + (e.message || e)); }
    finally { st.ocupado = false; }
  }

  function filaHTML(f, i) {
    const est = f.estado_fila || 'REVISAR', col = COLOR[est] || COLOR.REVISAR;
    const grabable = ['NUEVA', 'REPROGRAMAR'].includes(f.accion);
    const marcado = grabable && est !== 'REVISAR';
    const tecs = st.tecnicos.slice(); if (f.tecnico_asignado && !tecs.includes(f.tecnico_asignado)) tecs.unshift(f.tecnico_asignado);
    const acts = (f.actividades || []).map((a) => esc(a.descripcion) + (a.id_actividad ? '' : ' <i>(libre)</i>') + ' · $' + Number(a.valor || 0)).join('<br>') || '—';
    const ins = (f.insumos || []).map((x) => esc(x.codigo) + ' ×' + Number(x.cantidad || 0)).join(', ') || '—';
    const cands = (f.candidatos || []).map((c) => `<button class="pc-b" data-cand="${i}" data-serie="${esc(c.serie)}">Usar ${esc(c.serie)} · ${esc(c.cliente || '')}</button>`).join('');
    return `<div class="pc-fila" style="background:${col[0]}">
      <div><label style="display:inline"><input type="checkbox" data-g="${i}" ${marcado ? 'checked' : ''} ${grabable ? '' : 'disabled'} style="width:auto"> Grabar</label>
        <span class="pc-et" style="background:#fff;color:${col[1]};margin-left:8px">${esc(est)}</span>
        <b style="margin-left:8px">${esc(f.cliente || '')}</b> <span class="pc-min">${f.visita ? '· ' + esc(f.visita) : ''}</span></div>
      <div class="pc-min">Sistema: ${f.equipo ? esc(f.equipo) + ' · serie ' + esc(f.serie_sistema) + ' · ' + esc(f.cliente_sistema || '') : '<b>equipo por registrar</b> (el técnico lo completa al atender)'} · Tipo: ${esc(f.tipo || '')}</div>
      <div class="pc-grid">
        <div><label>Fecha</label><input type="date" data-k="fecha" data-i="${i}" value="${esc(f.fecha || '')}"></div>
        <div><label>Hora</label><input data-k="hora" data-i="${i}" value="${esc(f.hora || '')}"></div>
        <div><label>Técnico</label><select data-k="tecnico" data-i="${i}"><option value="">— elegir —</option>${tecs.map((t) => `<option ${t === f.tecnico_asignado ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
        <div><label>Serie</label><input data-k="serie" data-i="${i}" value="${esc(f.serie || '')}"></div>
        <div><label>Contacto</label><input data-k="contacto" data-i="${i}" value="${esc(f.contacto || '')}"></div>
        <div><label>Teléfono</label><input data-k="telefono" data-i="${i}" value="${esc(f.telefono || '')}"></div>
        <div style="grid-column:1/-1"><label>Observación</label><input data-k="observacion" data-i="${i}" value="${esc(f.observacion || '')}"></div>
      </div>
      <div class="pc-grid"><div><label>Actividades</label>${acts}</div><div><label>Insumos</label>${ins}</div><div><label>Ubicación</label>${esc(f.ubicacion || f.ubicacion_sistema || '')}</div></div>
      ${(f.avisos || []).map((a) => `<div class="pc-av">⚠ ${esc(a)}</div>`).join('')}${cands ? '<div>' + cands + '</div>' : ''}</div>`;
  }

  function pintar() {
    const c = document.getElementById('pcCuerpo'); if (!c) return;
    const n = (e) => st.filas.filter((f) => f.estado_fila === e).length;
    c.innerHTML = `<div style="margin:10px 0 4px"><b>Borrador</b> · Nuevas ${n('NUEVA')} · Reprogramar ${n('REPROGRAMAR')} · Revisar ${n('REVISAR')} · Ya cargadas ${n('YA CARGADA')}</div>
      ${st.filas.map(filaHTML).join('')}
      <div style="position:sticky;bottom:0;background:#fff;padding:8px 0;border-top:1px solid #d5dbdb">
        <button class="pc-b" id="pcValidar">Volver a validar</button><button class="pc-b prim" id="pcGrabar">Aprobar y liberar</button>
        <span id="pcMsg2" class="pc-min"></span></div>`;
    c.querySelectorAll('[data-k]').forEach((el) => el.addEventListener('change', () => {
      const f = st.filas[+el.dataset.i]; f[el.dataset.k] = el.value;
      if (el.dataset.k === 'tecnico') f.tecnico_asignado = el.value;
      f.estado_fila = 'REVISAR'; f._sucio = true;
      const g = c.querySelector(`[data-g="${el.dataset.i}"]`); if (g) g.checked = false;
      msg2('Hay cambios: toque «Volver a validar».');
    }));
    c.querySelectorAll('[data-cand]').forEach((b) => b.onclick = () => { st.filas[+b.dataset.cand].serie = b.dataset.serie; validar(); });
    c.querySelector('#pcValidar').onclick = validar;
    c.querySelector('#pcGrabar').onclick = grabar;
  }
  const msg2 = (t) => { const m = document.getElementById('pcMsg2'); if (m) m.textContent = t || ''; };

  async function validar() {
    if (st.ocupado) return; st.ocupado = true; msg2('Validando…');
    try { const r = await API.fn(FN, { accion: 'validar', origen: st.origen, filas: st.filas }); st.filas = r.filas || []; pintar(); msg2('Validado.'); }
    catch (e) { msg2('⚠ ' + (e.message || e)); }
    finally { st.ocupado = false; }
  }

  async function grabar() {
    if (st.ocupado) return;
    const sel = [...document.querySelectorAll('#pcCuerpo [data-g]')].filter((x) => x.checked).map((x) => st.filas[+x.dataset.g]);
    if (!sel.length) { msg2('Marque al menos una fila para grabar.'); return; }
    if (sel.some((f) => f._sucio)) { msg2('Hay cambios sin validar: toque «Volver a validar».'); return; }
    // v4.55 · C1/C2: una fila sin equipo se programa como «equipo por registrar»; solo el técnico es obligatorio
    if (sel.some((f) => !f.tecnico_asignado)) { msg2('Hay filas sin técnico: elíjalo y vuelva a validar.'); return; }
    if (!confirm('Se crearán o reprogramarán ' + sel.length + ' visita(s) y quedarán LIBERADAS. ¿Continuar?')) return;
    st.ocupado = true; msg2('Grabando…');
    try {
      const r = await API.fn(FN, { accion: 'grabar', origen: st.origen, filas: sel });
      const res = r.resultado || [];
      document.getElementById('pcCuerpo').innerHTML = `<div class="pc-fila" style="background:#E8F6EF"><b>Listo</b><br>` +
        res.map((x) => `${esc(x.visita)} · ${esc(x.resultado)}${x.fecha ? ' · ' + fmt(x.fecha) : ''}${x.orden_ruta ? ' · ruta ' + x.orden_ruta : ''}`).join('<br>') +
        `<div class="pc-min" style="margin-top:6px">Ya están en Programación y en Ruteo; bodega ve los insumos por despachar.</div></div>`;
      if (typeof st.alTerminar === 'function') { try { st.alTerminar(res); } catch (e) {} }
    } catch (e) { msg2('⚠ ' + (e.message || e)); }
    finally { st.ocupado = false; }
  }

  // Celular: el botón «📷 Cargar programación» del inicio aparece solo con la sesión de ADMIN
  function botonMovil() {
    const b = document.getElementById('btn-prog-carga'); if (!b) return;
    b.style.display = esAdminMovil() ? '' : 'none';
    if (!b._pc) { b._pc = true; b.addEventListener('click', () => abrir({ origen: 'movil' })); }
  }
  setInterval(botonMovil, 2000);
  if (document.readyState !== 'loading') botonMovil(); else document.addEventListener('DOMContentLoaded', botonMovil);

  window.PROSOL_PC = { abrir, esAdminMovil };
})();
