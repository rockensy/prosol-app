/* PROSOL web PC · lib/web_maestros.js (v4.09 · W6-3/4 Clientes y Equipos — checklist aprobado por Luis 28/11/2026 17:24)
   Q1 Clientes igual al escritorio: Código, Razón social, Contacto, Teléfono, Ciudad, Zona, Ciudadela/Urb., Estado;
      buscador por palabras; «Ver archivados»; formulario con todos los campos.
   Q2 Equipos: Código, Serie, Modelo, kW, Combustible, Cliente, Contacto, Estado; formulario con placa, Wi-Fi y motor.
   Q3 Fotos del equipo (equipo, placa, motor) suben a la nube y bajan al escritorio.
   Q4 Histórico de OT del cliente / equipo debajo de la lista.
   Q5 Reporte PDF de clientes con filtros · Exportar Excel · Archivar · Historial de mantenimiento · Ver en mapa ·
      Contratos · Cargar horas en lote.
   Q6 🔍 Duplicados (RUC o nombre; serie): es correcto · unificar con respaldo (lo aplica el escritorio) · archivar.
   Q7 Serie o RUC repetido bloqueado; series provisionales PEND- marcadas «⚠ serie pendiente» con su filtro.
   Q8 Crear/editar: ADMIN y OPERADOR · Archivar y unificar: solo ADMIN. */
(() => {
  const V = window.PROSOL_WEB_VISTAS = window.PROSOL_WEB_VISTAS || {};
  const U = () => PROSOL_WEB.util;
  const esc = (s) => U().ESC(s);
  const n = (x) => { const v = parseFloat(x); return isFinite(v) ? v : 0; };
  const HOY = () => new Date().toISOString().slice(0, 10);
  const ISO = () => new Date().toISOString();
  const PIE = 'Potenciado por ROCKENSY S.A. &amp; MIG — Tec. Master Luis Martínez Ibáñez';
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  function rol() {
    try { const s = API.sesionNube && API.sesionNube(); if (s && s.rol) return String(s.rol).toUpperCase(); } catch (e) {}
    return String((window._prosolSesion || {}).perfil || '').toUpperCase();
  }
  function usuario() {
    try { const s = API.sesionNube && API.sesionNube(); if (s && s.usuario) return s.usuario; } catch (e) {}
    const s = window._prosolSesion || {}; return s.usuario || s.nombre || 'web';
  }
  const edita = () => ['ADMIN', 'OPERADOR'].includes(rol());
  const esAdmin = () => rol() === 'ADMIN';
  const archivado = (r) => String(r.estado || '').toUpperCase() === 'ARCHIVADO';
  const pend = (e) => /^PEND-/i.test(String(e.serie || ''));
  const soloAlnum = (s) => String(s || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  // regla 5d del escritorio: sin tildes, puntos ni comas; sin la terminación «S.A.» (S.A.S. es otra sociedad)
  function claveNombre(s) {
    const k = norm(s).replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (/\bS A S$|\bSAS$/.test(k)) return k;
    return k.replace(/(\s+S\s*A|\s+SA)$/, '').trim();
  }
  function coincide(texto, exactos, q) {
    const terms = norm(q).split(/\s+/).filter(Boolean); if (!terms.length) return true;
    const T = norm(texto);
    return terms.every((t) => /\d/.test(t) && !/[A-Z]{3,}/.test(t) ? (exactos.some((e) => norm(e) === t) || T.includes(t)) : T.includes(t));
  }
  let D = null, turno = 0;
  const FC = { q: '', ciudad: '', zona: '', arch: false, sel: null };
  const FE = { q: '', arch: false, pend: false, sel: null };

  async function cargar() {
    const [cli, eq, ord, dec] = await Promise.all([API.select('clientes').catch(() => []), API.select('equipos').catch(() => []),
      API.select('ordenes').catch(() => []), API.select('ot_duplicados_decision').catch(() => [])]);
    const C = {}; cli.forEach((c) => { C[c.id] = c; });
    const DEC = {}; dec.forEach((d) => { DEC[d.clave] = d; });
    D = { cli, eq, ord, C, DEC };
    return D;
  }
  const nomCli = (id) => ((D && D.C[id]) || {}).razon_social || '';

  // ── Q4 · histórico de OT ─────────────────────────────────────────
  function historico(cont, L, titulo) {
    L = L.slice().sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
    cont.innerHTML = `<h3 style="margin:10px 0 4px">${esc(titulo)} <small style="color:#566573">(${L.length})</small></h3>`
      + (L.length ? U().tabla(['N° OT', 'Fecha', 'Serie', 'Tipo', 'Técnico', 'Recibió', 'Estado', 'Valor', ''], L.slice(0, 200).map((o) => [
        '<b>' + esc(o.numero_ot || '') + '</b>', esc(String(o.fecha || '').slice(0, 10)), esc(o.serie || ''), esc(o.tipo_ot || ''), esc(o.firma_realiza || ''), esc(o.firma_recibe || ''),
        esc(o.estado || ''), n(o.valor_total).toFixed(2), o.pdf_url ? `<a class="btn-web mini prim" href="${esc(o.pdf_url)}" target="_blank" rel="noopener">📄</a>` : ''])) : '<p style="color:#888">Sin órdenes de trabajo.</p>');
  }

  // ── Duplicados (Q6) ──────────────────────────────────────────────
  function gruposDup(tipo, todos) {
    const G = {};
    if (tipo === 'clientes') {
      D.cli.filter((c) => !archivado(c)).forEach((c) => {
        const ruc = soloAlnum(c.identificacion);
        if (ruc.length >= 5) (G['CLI:RUC ' + ruc] = G['CLI:RUC ' + ruc] || []).push(c);
        const k = claveNombre(c.razon_social); if (k) (G['CLI:' + k] = G['CLI:' + k] || []).push(c);
      });
    } else {
      D.eq.filter((e) => !archivado(e)).forEach((e) => { const s = String(e.serie || '').trim().toUpperCase(); if (s) (G['EQ:' + s] = G['EQ:' + s] || []).push(e); });
    }
    const out = [], vistos = new Set();
    Object.keys(G).forEach((k) => {
      const filas = G[k]; if (filas.length < 2) return;
      const ids = filas.map((f) => f.id_escritorio || f.id).sort().join(','); if (vistos.has(ids)) return; vistos.add(ids);
      const clave = k + '|' + filas.length, d = D.DEC[clave];
      if (!todos && d && d.decision === 'CORRECTO') return;
      out.push({ clave, decision: d ? d.decision : '', motivo: tipo === 'clientes' ? (k.startsWith('CLI:RUC ') ? 'Mismo RUC/cédula' : 'Mismo nombre') : 'Misma serie', filas });
    });
    return out;
  }
  async function decidir(clave, decision) {
    const ya = await API.select('ot_duplicados_decision', { clave }).catch(() => []);
    if (ya[0]) await API.update('ot_duplicados_decision', ya[0].id, { decision, por: usuario(), fecha: ISO() });
    else await API.insert('ot_duplicados_decision', { clave, decision, por: usuario(), fecha: ISO() });
  }
  async function dialogoDup(tipo) {
    await cargar();
    const G = gruposDup(tipo), es = tipo === 'clientes';
    const tab = (g) => U().tabla(es ? ['Código', 'Razón social', 'RUC/Cédula', 'Teléfono', 'Ciudad', ''] : ['Código', 'Serie', 'Modelo', 'kW', 'Cliente', ''],
      g.filas.map((f) => (es ? [esc(f.id_escritorio || ''), esc(f.razon_social || ''), esc(f.identificacion || ''), esc(f.telefono || ''), esc(f.ciudad || '')]
        : [esc(f.id_escritorio || ''), esc(f.serie || ''), esc(f.modelo || ''), esc(f.potencia_kw == null ? '' : f.potencia_kw), esc(nomCli(f.id_cliente))])
        .concat([esAdmin() ? `<span style="white-space:nowrap"><button class="btn-web mini sec" data-mu="${esc(g.clave)}" data-q="${esc(f.id_escritorio || '')}">🧩 Queda este</button>
          <button class="btn-web mini" style="background:#922B21;color:#fff" data-ma="${f.id}">🗄 Archivar</button></span>` : ''])));
    U().modal(`<h3>🔍 Duplicados de ${tipo}: ${G.length}</h3>
      <p style="font-size:12px;color:#566573">${es ? 'Mismo RUC/cédula o mismo nombre (sin puntos, comas ni «S.A.»).' : 'Misma serie.'} Nada se une ni se archiva solo: usted decide.</p>
      ${G.map((g) => `<div class="card" style="margin:6px 0;padding:8px"><b>${esc(g.motivo)}</b> · ${g.filas.length} registros
        ${g.decision && g.decision.startsWith('UNIFICAR') ? `<span style="color:#1E8449"> · se unifica en ${esc(g.decision.split(':')[1] || '')} en la próxima sincronización del escritorio (con respaldo)</span>` : ''}
        ${tab(g)}${edita() ? `<div style="text-align:right;margin-top:4px"><button class="btn-web mini sec" data-mc="${esc(g.clave)}">✅ Es correcto</button></div>` : ''}</div>`).join('') || '<p>✅ No hay duplicados por revisar.</p>'}
      <div style="text-align:right;margin-top:8px"><button class="btn-web sec" id="mdX">Cerrar</button></div>`);
    const m = U().$id('_modal_web') || document;
    U().$id('mdX').onclick = () => { U().cerrarModal(); (es ? V.clientes : V.equipos)(); };
    m.querySelectorAll('[data-mc]').forEach((b) => b.onclick = async () => { try { await decidir(b.dataset.mc, 'CORRECTO'); U().toast('✅ Marcado como correcto: deja de mostrarse'); } catch (e) { U().toast('❌ ' + e.message); } dialogoDup(tipo); });
    m.querySelectorAll('[data-mu]').forEach((b) => b.onclick = async () => {
      if (!window.confirm('Queda ' + b.dataset.q + '. Los demás le pasan sus equipos, OT, visitas y contratos y quedan archivados.\nSe aplica en la próxima sincronización del escritorio, con respaldo. ¿Continuar?')) return;
      try { await decidir(b.dataset.mu, 'UNIFICAR:' + b.dataset.q); U().toast('🧩 Se unifica en la próxima sincronización del escritorio (con respaldo)'); } catch (e) { U().toast('❌ ' + e.message); }
      dialogoDup(tipo);
    });
    m.querySelectorAll('[data-ma]').forEach((b) => b.onclick = async () => {
      if (!window.confirm('¿Archivar este registro (sobrante)?')) return;
      try { await API.update(tipo, b.dataset.ma, { estado: 'ARCHIVADO', actualizado: ISO() }); U().toast('🗄 Archivado'); } catch (e) { U().toast('❌ ' + e.message); }
      dialogoDup(tipo);
    });
  }
  function contarDup() { return D ? gruposDup('clientes').length + gruposDup('equipos').length : 0; }

  // ── CLIENTES ─────────────────────────────────────────────────────
  const CAMPOS_CLI = [['razon_social', 'Razón social *'], ['identificacion', 'RUC / Cédula'], ['contacto', 'Contacto'], ['telefono', 'Teléfono'],
    ['email', 'Email'], ['ciudad', 'Ciudad'], ['zona', 'Zona'], ['ciudadela_urb', 'Ciudadela / Urbanización'], ['direccion', 'Dirección'], ['observacion', 'Observación', 'area']];
  const filtCli = () => D.cli.filter((c) => (FC.arch || !archivado(c)) && (!FC.ciudad || c.ciudad === FC.ciudad) && (!FC.zona || c.zona === FC.zona)
    && coincide([c.id_escritorio, c.razon_social, c.contacto, c.telefono, c.ciudad, c.zona, c.ciudadela_urb, c.identificacion].join(' '), [c.id_escritorio, c.identificacion, c.telefono], FC.q))
    .sort((a, b) => String(a.razon_social || '').localeCompare(String(b.razon_social || '')));
  V.clientes = async () => {
    if (!API.hayNube()) return PROSOL_WEB.vistaBase('clientes')();
    const t = ++turno; U().$id('main').innerHTML = '<div class="card" id="mcCard"><h2>👥 Clientes</h2><p>Cargando…</p></div>';
    await cargar(); if (t !== turno || !document.getElementById('mcCard')) return;
    const ciud = [...new Set(D.cli.map((c) => c.ciudad).filter(Boolean))].sort(), zon = [...new Set(D.cli.map((c) => c.zona).filter(Boolean))].sort();
    const nd = gruposDup('clientes').length;
    U().$id('mcCard').innerHTML = `<h2>👥 Clientes</h2>
      <div class="toolbar" style="flex-wrap:wrap;gap:6px"><input class="inp-web" id="mcQ" style="max-width:260px" placeholder="Buscar nombre, contacto, RUC, teléfono…" value="${esc(FC.q)}">
        <select class="inp-web" id="mcCiu" style="max-width:150px"><option value="">Todas las ciudades</option>${ciud.map((x) => `<option ${FC.ciudad === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        <select class="inp-web" id="mcZon" style="max-width:150px"><option value="">Todas las zonas</option>${zon.map((x) => `<option ${FC.zona === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        <label style="font-size:13px"><input type="checkbox" id="mcArch" ${FC.arch ? 'checked' : ''}> Ver archivados</label></div>
      <div class="toolbar" style="flex-wrap:wrap;gap:6px;margin-top:4px">
        ${edita() ? '<button class="btn-web prim" id="mcNuevo">🆕 Nuevo</button><button class="btn-web sec" id="mcEdit">✏️ Editar</button>' : ''}
        ${esAdmin() ? '<button class="btn-web" style="background:#922B21;color:#fff" id="mcArc">🗄 Archivar</button>' : ''}
        <button class="btn-web sec" id="mcUbic">📍 Ubicación</button><button class="btn-web sec" id="mcPdf">📄 Reporte PDF</button><button class="btn-web sec" id="mcXls">📊 Exportar Excel</button>
        <button class="btn-web sec" id="mcDup">🔍 Duplicados: ${nd}</button><span id="mcCta" style="font-size:12px;color:#566573;margin-left:auto"></span></div>
      <div id="mcLista"></div><div id="mcHist"></div>`;
    const $ = (id) => U().$id(id), on = (id, ev, fn) => { const e = $(id); if (e) e.addEventListener(ev, fn); };
    on('mcQ', 'input', (e) => { FC.q = e.target.value; pintarCli(); }); on('mcCiu', 'change', (e) => { FC.ciudad = e.target.value; pintarCli(); });
    on('mcZon', 'change', (e) => { FC.zona = e.target.value; pintarCli(); }); on('mcArch', 'change', (e) => { FC.arch = e.target.checked; pintarCli(); });
    on('mcNuevo', 'click', () => formCli(null)); on('mcEdit', 'click', () => { const c = D.cli.find((x) => x.id === FC.sel); if (!c) return U().toast('Seleccione un cliente'); formCli(c); });
    on('mcArc', 'click', () => archivar('clientes', D.cli.find((x) => x.id === FC.sel), V.clientes));
    on('mcUbic', 'click', () => { const c = D.cli.find((x) => x.id === FC.sel); if (!c) return U().toast('Seleccione un cliente'); window.PROSOL_UBIC_WEB.ubicar('CLIENTE', c.id); });   // v4.15 · U5
    on('mcPdf', 'click', () => reporteCli()); on('mcXls', 'click', () => excelCli()); on('mcDup', 'click', () => dialogoDup('clientes'));
    pintarCli();
  };
  function pintarCli() {
    const L = filtCli(), cont = U().$id('mcLista'); if (!cont) return;
    U().$id('mcCta').textContent = L.length + ' cliente(s)';
    cont.innerHTML = `<div class="tbl-wrap" style="max-height:420px;overflow:auto"><table id="mcTabla"><thead><tr><th>Código</th><th>Razón social</th><th>Contacto</th><th>Teléfono</th><th>Ciudad</th><th>Zona</th><th>Ciudadela/Urb.</th><th>Estado</th></tr></thead><tbody>
      ${L.slice(0, 600).map((c) => `<tr data-c="${c.id}" style="cursor:pointer;${FC.sel === c.id ? 'background:#D6EAF8' : ''}${archivado(c) ? ';color:#95A5A6' : ''}"><td>${esc(c.id_escritorio || '')}</td><td><b>${esc(c.razon_social || '')}</b></td>
        <td>${esc(c.contacto || '')}</td><td>${esc(c.telefono || '')}</td><td>${esc(c.ciudad || '')}</td><td>${esc(c.zona || '')}</td><td>${esc(c.ciudadela_urb || '')}</td><td>${esc(c.estado || '')}</td></tr>`).join('')}</tbody></table></div>`;
    cont.querySelectorAll('[data-c]').forEach((r) => { r.onclick = () => { FC.sel = r.dataset.c; pintarCli(); }; r.ondblclick = () => { if (edita()) formCli(D.cli.find((x) => x.id === r.dataset.c)); }; });
    const c = D.cli.find((x) => x.id === FC.sel);
    historico(U().$id('mcHist'), c ? D.ord.filter((o) => o.id_cliente === c.id) : [], c ? 'Histórico de órdenes de trabajo de ' + (c.razon_social || '') : 'Histórico de órdenes de trabajo del cliente (seleccione uno)');
  }
  function formCli(c) {
    c = c || {};
    U().modal(`<h3>${c.id ? '✏️ Editar cliente ' + esc(c.id_escritorio || '') : '🆕 Nuevo cliente'}</h3><div class="grid2">
      ${CAMPOS_CLI.map(([k, t, ti]) => ti === 'area' ? '' : `<div><label style="font-size:12px;font-weight:700">${t}</label><input class="inp-web" id="fc_${k}" value="${esc(c[k] || '')}"></div>`).join('')}</div>
      <label style="font-size:12px;font-weight:700;display:block;margin-top:6px">Observación</label><textarea class="inp-web" id="fc_observacion" rows="3">${esc(c.observacion || '')}</textarea>
      <div id="fcErr" style="color:#C0392B;font-size:13px;min-height:18px;margin-top:6px"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn-web sec" id="fcX">Cancelar</button><button class="btn-web prim" id="fcOk">💾 Guardar</button></div>`);
    U().$id('fcX').onclick = () => U().cerrarModal();
    U().$id('fcOk').onclick = async () => {
      const v = {}; CAMPOS_CLI.forEach(([k]) => { v[k] = U().$id('fc_' + k).value.trim(); });
      const err = (m) => { U().$id('fcErr').textContent = m; };
      if (!v.razon_social) return err('La razón social es obligatoria.');
      const ruc = soloAlnum(v.identificacion);
      if (ruc.length >= 5) { const o = D.cli.find((x) => x.id !== c.id && !archivado(x) && soloAlnum(x.identificacion) === ruc);
        if (o) return err('⛔ Ya existe el cliente ' + (o.id_escritorio || '') + ' · ' + o.razon_social + ' con ese RUC/cédula.'); }
      if (!c.id) { const o = D.cli.find((x) => !archivado(x) && claveNombre(x.razon_social) === claveNombre(v.razon_social));
        if (o && !window.confirm('Ya existe «' + o.razon_social + '» (' + (o.id_escritorio || '') + '). ¿Crear de todas formas?')) return; }
      try {
        if (c.id) await API.update('clientes', c.id, Object.assign(v, { actualizado: ISO() }));
        else await API.insert('clientes', Object.assign(v, { estado: 'ACTIVO', actualizado: ISO() }));
        U().cerrarModal(); U().toast('✅ Cliente guardado (llega al escritorio en la próxima sincronización)'); V.clientes();
      } catch (e) { err('❌ ' + e.message); }
    };
  }
  async function archivar(tabla, r, despues) {
    if (!esAdmin()) return U().toast('Solo el ADMIN puede archivar');
    if (!r) return U().toast('Seleccione un registro');
    if (!window.confirm('¿Archivar ' + (r.id_escritorio || '') + ' · ' + (r.razon_social || r.serie || '') + '?')) return;
    try { await API.update(tabla, r.id, { estado: 'ARCHIVADO', actualizado: ISO() }); U().toast('🗄 Archivado'); despues(); } catch (e) { U().toast('❌ ' + e.message); }
  }
  function reporteCli() {
    U().modal(`<h3>📄 Reporte de clientes</h3><p style="font-size:12px;color:#566573">Deje un filtro vacío para no aplicarlo.</p>
      <div class="grid2"><div><label style="font-size:12px;font-weight:700">Texto (nombre/contacto)</label><input class="inp-web" id="rcT" value="${esc(FC.q)}"></div>
      <div><label style="font-size:12px;font-weight:700">Ciudad</label><input class="inp-web" id="rcC" value="${esc(FC.ciudad)}"></div>
      <div><label style="font-size:12px;font-weight:700">Zona</label><input class="inp-web" id="rcZ" value="${esc(FC.zona)}"></div></div>
      <label style="font-size:13px;display:block;margin-top:6px"><input type="checkbox" id="rcA"> Incluir archivados</label>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="btn-web sec" id="rcX">Cancelar</button><button class="btn-web prim" id="rcOk">📄 Generar PDF</button></div>`);
    U().$id('rcX').onclick = () => U().cerrarModal();
    U().$id('rcOk').onclick = () => {
      const t = U().$id('rcT').value, ci = norm(U().$id('rcC').value), zo = norm(U().$id('rcZ').value), ar = U().$id('rcA').checked;
      const L = D.cli.filter((c) => (ar || !archivado(c)) && (!ci || norm(c.ciudad).includes(ci)) && (!zo || norm(c.zona).includes(zo))
        && coincide([c.razon_social, c.contacto].join(' '), [], t)).sort((a, b) => String(a.razon_social || '').localeCompare(String(b.razon_social || '')));
      U().cerrarModal();
      imprimir('Reporte de clientes', ['Código', 'Razón social', 'RUC/Cédula', 'Contacto', 'Teléfono', 'Ciudad', 'Zona', 'Ciudadela/Urb.', 'Estado'],
        L.map((c) => [c.id_escritorio, c.razon_social, c.identificacion, c.contacto, c.telefono, c.ciudad, c.zona, c.ciudadela_urb, c.estado]),
        [t && 'Texto: ' + t, ci && 'Ciudad: ' + ci, zo && 'Zona: ' + zo, ar && 'con archivados'].filter(Boolean).join(' · '));
    };
  }
  function imprimir(titulo, cols, filas, sub) {
    const w = window.open('', '_blank'); if (!w) return U().toast('Permita las ventanas emergentes para imprimir');
    w.document.write(`<html><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>body{font-family:Arial,sans-serif;font-size:10px;margin:16px}h2{margin:0 0 4px}
      table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ccc;padding:3px 4px;text-align:left}th{background:#1B4F72;color:#fff}.pie{margin-top:12px;font-size:9px;color:#666;text-align:center}</style></head>
      <body><h2>PROSOL — ${esc(titulo)}</h2><div style="color:#555">${esc(new Date().toLocaleString())} · ${filas.length} registro(s)${sub ? ' · ' + esc(sub) : ''}</div>
      <table><thead><tr>${cols.map((c) => '<th>' + esc(c) + '</th>').join('')}</tr></thead><tbody>${filas.map((f) => '<tr>' + f.map((v) => '<td>' + esc(v == null ? '' : v) + '</td>').join('') + '</tr>').join('')}</tbody></table>
      <div class="pie">${PIE}</div><script>setTimeout(function(){window.print()},400)<\/script></body></html>`);
    w.document.close();
  }
  function excelCli() {
    const X = window.PROSOL_INS_WEB && PROSOL_INS_WEB.excel; if (!X) return U().toast('⚠ No se pudo generar el Excel');
    X('Clientes_' + HOY() + '.xlsx', 'Clientes', ['Código', 'Razón Social', 'RUC/Cédula', 'Contacto', 'Teléfono', 'Email', 'Ciudad', 'Zona', 'Ciudadela/Urb.', 'Dirección', 'Estado'],
      filtCli().map((c) => [c.id_escritorio, c.razon_social, c.identificacion, c.contacto, c.telefono, c.email, c.ciudad, c.zona, c.ciudadela_urb, c.direccion, c.estado].map((v) => v == null ? '' : v)));
  }

  // ── EQUIPOS ──────────────────────────────────────────────────────
  const CAMPOS_EQ = [['serie', 'N° de serie *'], ['contacto', 'Contacto en sitio'], ['contacto_tel', 'Celular del contacto'], ['marca', 'Marca'], ['modelo', 'Modelo'],
    ['potencia_kw', 'Potencia (kW)', 'num'], ['voltaje', 'Voltaje'], ['frecuencia_hz', 'Frecuencia / Hz'], ['rpm', 'RPM'], ['fecha_produccion', 'Fecha producción'],
    ['combustible', 'Combustible', 'sel', ['GAS', 'GLP', 'GAS NATURAL', 'DIESEL', 'DUAL']], ['horas_operacion', 'Horas máquina', 'num'], ['ubicacion', 'Dirección del equipo (sitio)'],
    ['gps_lat', 'GPS latitud', 'num'], ['gps_lng', 'GPS longitud', 'num'], ['wifi_mac', 'Wi-Fi: MAC Address'], ['wifi_ssid', 'Wi-Fi: SSID'],
    ['motor_marca', 'Motor: Marca'], ['motor_serie', 'Motor: Serie'], ['motor_eng_ident', 'Motor: ENG. IDENT.']];
  const FOTOS = [['foto_url', 'Foto equipo', 'equipos'], ['foto_placa_url', 'Foto placa (modelo/serie)', 'equipos_placa'], ['foto_motor_url', 'Foto etiqueta motor', 'equipos_motor']];
  const filtEq = () => D.eq.filter((e) => (FE.arch || !archivado(e)) && (!FE.pend || pend(e))
    && coincide([e.id_escritorio, e.serie, e.modelo, e.combustible, nomCli(e.id_cliente), e.contacto, e.ubicacion].join(' '), [e.id_escritorio, e.serie], FE.q))
    .sort((a, b) => String(a.id_escritorio || '').localeCompare(String(b.id_escritorio || '')));
  V.equipos = async () => {
    if (!API.hayNube()) return PROSOL_WEB.vistaBase('equipos')();
    const t = ++turno; U().$id('main').innerHTML = '<div class="card" id="meCard"><h2>⚡ Equipos Generac</h2><p>Cargando…</p></div>';
    await cargar(); if (t !== turno || !document.getElementById('meCard')) return;
    const np = D.eq.filter((e) => pend(e) && !archivado(e)).length, nd = gruposDup('equipos').length;
    U().$id('meCard').innerHTML = `<h2>⚡ Equipos — Generadores Generac</h2>
      <div class="toolbar" style="flex-wrap:wrap;gap:6px"><input class="inp-web" id="meQ" style="max-width:260px" placeholder="Buscar serie, modelo, cliente…" value="${esc(FE.q)}">
        <label style="font-size:13px"><input type="checkbox" id="mePend" ${FE.pend ? 'checked' : ''}> ⚠ Serie pendiente (${np})</label>
        <label style="font-size:13px"><input type="checkbox" id="meArch" ${FE.arch ? 'checked' : ''}> Ver archivados</label></div>
      <div class="toolbar" style="flex-wrap:wrap;gap:6px;margin-top:4px">
        ${edita() ? '<button class="btn-web prim" id="meNuevo">🆕 Nuevo</button><button class="btn-web sec" id="meEdit">✏️ Editar</button>' : ''}
        ${esAdmin() ? '<button class="btn-web" style="background:#922B21;color:#fff" id="meArc">🗄 Archivar</button>' : ''}
        ${edita() ? '<button class="btn-web sec" id="meHoras">⏱ Cargar horas en lote</button>' : ''}
        <button class="btn-web sec" id="meXls">📊 Exportar Excel</button><button class="btn-web sec" id="meCon">📜 Contratos</button>
        <button class="btn-web sec" id="meUbic">📍 Ubicación</button><button class="btn-web sec" id="meMapa">🧭 Ver en mapa</button><button class="btn-web sec" id="meHist">🛠 Historial de mantenimiento</button>
        <button class="btn-web sec" id="meDup">🔍 Duplicados: ${nd}</button><span id="meCta" style="font-size:12px;color:#566573;margin-left:auto"></span></div>
      <div id="meLista"></div><div id="meHistOT"></div>`;
    const $ = (id) => U().$id(id), on = (id, ev, fn) => { const e = $(id); if (e) e.addEventListener(ev, fn); };
    const sel = () => { const e = D.eq.find((x) => x.id === FE.sel); if (!e) U().toast('Seleccione un equipo'); return e; };
    on('meQ', 'input', (e) => { FE.q = e.target.value; pintarEq(); }); on('mePend', 'change', (e) => { FE.pend = e.target.checked; pintarEq(); });
    on('meArch', 'change', (e) => { FE.arch = e.target.checked; pintarEq(); });
    on('meNuevo', 'click', () => formEq(null)); on('meEdit', 'click', () => { const e = sel(); if (e) formEq(e); });
    on('meArc', 'click', () => archivar('equipos', D.eq.find((x) => x.id === FE.sel), V.equipos));
    on('meHoras', 'click', () => horasLote()); on('meXls', 'click', () => excelEq());
    on('meCon', 'click', () => { const e = sel(); if (e) contratos(e); });
    on('meUbic', 'click', () => { const e = sel(); if (e) window.PROSOL_UBIC_WEB.ubicar('EQUIPO', e.id); });   // v4.15 · U5
    on('meMapa', 'click', () => { const e = sel(); if (!e) return; if (e.gps_lat == null || e.gps_lng == null) return U().toast('El equipo no tiene GPS registrado');
      window.open('https://maps.google.com/?q=' + e.gps_lat + ',' + e.gps_lng, '_blank'); });
    on('meHist', 'click', () => { const e = sel(); if (e) historialMant(e); });
    on('meDup', 'click', () => dialogoDup('equipos'));
    pintarEq();
  };
  function pintarEq() {
    const L = filtEq(), cont = U().$id('meLista'); if (!cont) return;
    U().$id('meCta').textContent = L.length + ' equipo(s)';
    cont.innerHTML = `<div class="tbl-wrap" style="max-height:420px;overflow:auto"><table id="meTabla"><thead><tr><th>Código</th><th>Serie</th><th>Modelo</th><th>kW</th><th>Comb.</th><th>Cliente</th><th>Contacto</th><th>Estado</th></tr></thead><tbody>
      ${L.slice(0, 700).map((e) => `<tr data-e="${e.id}" style="cursor:pointer;${FE.sel === e.id ? 'background:#D6EAF8' : ''}${archivado(e) ? ';color:#95A5A6' : ''}"><td>${esc(e.id_escritorio || '')}</td>
        <td><b>${esc(e.serie || '')}</b>${pend(e) ? ' <span style="color:#B9770E;font-weight:700" title="Serie provisional: cárguela en campo">⚠ serie pendiente</span>' : ''}</td><td>${esc(e.modelo || '')}</td>
        <td>${esc(e.potencia_kw == null ? '' : e.potencia_kw)}</td><td>${esc(e.combustible || '')}</td><td>${esc(nomCli(e.id_cliente))}</td><td>${esc(e.contacto || '')}</td><td>${esc(e.estado || '')}</td></tr>`).join('')}</tbody></table></div>`;
    cont.querySelectorAll('[data-e]').forEach((r) => { r.onclick = () => { FE.sel = r.dataset.e; pintarEq(); }; r.ondblclick = () => { if (edita()) formEq(D.eq.find((x) => x.id === r.dataset.e)); }; });
    const e = D.eq.find((x) => x.id === FE.sel);
    historico(U().$id('meHistOT'), e ? D.ord.filter((o) => o.id_equipo === e.id || (e.serie && o.serie === e.serie)) : [],
      e ? 'Histórico de órdenes de trabajo del equipo ' + (e.serie || '') : 'Histórico de órdenes de trabajo del equipo (seleccione uno)');
  }
  function formEq(e) {
    e = e || {};
    const clis = D.cli.filter((c) => !archivado(c)).sort((a, b) => String(a.razon_social || '').localeCompare(String(b.razon_social || '')));
    const campo = ([k, t, ti, op]) => ti === 'sel' ? `<div><label style="font-size:12px;font-weight:700">${t}</label><select class="inp-web" id="fe_${k}"><option value=""></option>${op.concat(e[k] && !op.includes(e[k]) ? [e[k]] : []).map((o) => `<option ${e[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`
      : `<div><label style="font-size:12px;font-weight:700">${t}</label><input class="inp-web" id="fe_${k}" ${ti === 'num' ? 'type="number" step="any"' : ''} value="${esc(e[k] == null ? '' : e[k])}"></div>`;
    const nuevas = {};
    U().modal(`<h3>${e.id ? '✏️ Editar equipo ' + esc(e.id_escritorio || '') : '🆕 Nuevo equipo'}</h3>
      <div><label style="font-size:12px;font-weight:700">Cliente *</label><select class="inp-web" id="fe_id_cliente"><option value="">— cliente —</option>${clis.map((c) => `<option value="${c.id}" ${e.id_cliente === c.id ? 'selected' : ''}>${esc(c.razon_social || '')} · ${esc(c.id_escritorio || '')}</option>`).join('')}</select></div>
      <div class="grid2" style="margin-top:6px">${CAMPOS_EQ.map(campo).join('')}</div>
      <label style="font-size:12px;font-weight:700;display:block;margin-top:6px">Observación</label><textarea class="inp-web" id="fe_observacion" rows="2">${esc(e.observacion || '')}</textarea>
      <h4 style="margin:10px 0 4px">Fotos</h4><div style="display:flex;gap:10px;flex-wrap:wrap">${FOTOS.map(([k, t]) => `<div style="text-align:center;width:150px"><div style="font-size:12px;font-weight:700">${t}</div>
        <div id="fv_${k}" style="width:140px;height:110px;border:1px dashed #AAB7B8;border-radius:6px;margin:4px auto;display:flex;align-items:center;justify-content:center;overflow:hidden">${e[k] ? `<img src="${esc(e[k])}" style="max-width:100%;max-height:100%">` : '<small style="color:#888">sin foto</small>'}</div>
        <input type="file" accept="image/*" id="ff_${k}" style="display:none"><button class="btn-web mini sec" data-ff="${k}">📷 Cambiar</button></div>`).join('')}</div>
      <div id="feErr" style="color:#C0392B;font-size:13px;min-height:18px;margin-top:6px"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn-web sec" id="feX">Cancelar</button><button class="btn-web prim" id="feOk">💾 Guardar</button></div>`);
    const m = U().$id('_modal_web') || document;
    m.querySelectorAll('[data-ff]').forEach((b) => { const k = b.dataset.ff; b.onclick = () => U().$id('ff_' + k).click();
      U().$id('ff_' + k).onchange = (ev) => { const f = ev.target.files[0]; if (!f) return; const r = new FileReader();
        r.onload = () => { nuevas[k] = r.result; U().$id('fv_' + k).innerHTML = `<img src="${r.result}" style="max-width:100%;max-height:100%;outline:2px solid #27AE60">`; }; r.readAsDataURL(f); }; });
    U().$id('feX').onclick = () => U().cerrarModal();
    U().$id('feOk').onclick = async () => {
      const err = (x) => { U().$id('feErr').textContent = x; };
      const v = { id_cliente: U().$id('fe_id_cliente').value || null, observacion: U().$id('fe_observacion').value };
      CAMPOS_EQ.forEach(([k, , ti]) => { const x = U().$id('fe_' + k).value.trim(); v[k] = ti === 'num' ? (x === '' ? null : n(x)) : x; });
      if (!v.serie) return err('La serie es obligatoria.');
      if (!v.id_cliente) return err('Elija el cliente.');
      const o = D.eq.find((x) => x.id !== e.id && String(x.serie || '').trim().toUpperCase() === v.serie.toUpperCase());
      if (o) return err('⛔ Ya existe un equipo con la serie «' + v.serie + '» (' + (o.id_escritorio || '') + ').');
      U().$id('feOk').disabled = true;
      try {
        const sello = Date.now();
        for (const [k, , carpeta] of FOTOS) if (nuevas[k]) v[k] = await API.subirFoto(carpeta + '/' + (e.id_escritorio || ('web-' + sello)) + '/web_' + sello + '.jpg', nuevas[k]);
        v.actualizado = ISO();
        if (e.id) await API.update('equipos', e.id, v); else await API.insert('equipos', Object.assign(v, { estado: 'ACTIVO', marca: v.marca || 'GENERAC' }));
        U().cerrarModal(); U().toast('✅ Equipo guardado (llega al escritorio en la próxima sincronización)'); V.equipos();
      } catch (x) { err('❌ ' + x.message); U().$id('feOk').disabled = false; }
    };
  }
  async function contratos(e) {
    const L = await API.select('contratos', { id_equipo: e.id }).catch(() => []);
    const L2 = L.length ? L : (await API.select('contratos', { serie: e.serie }).catch(() => []));
    U().modal(`<h3>📜 Contratos del equipo ${esc(e.serie || '')}</h3>${L2.length ? U().tabla(['N°', 'Tipo / garantía', 'Desde', 'Hasta', 'Visitas/año', 'Precio visita', 'Estado'],
      L2.map((c) => [esc(c.numero || c.id_escritorio || ''), esc(c.tipo_garantia || ''), esc(c.fecha_inicio || ''), esc(c.fecha_fin || ''), esc(c.visitas_anio == null ? '' : c.visitas_anio),
        n(c.precio_visita).toFixed(2), esc(c.estado || '')])) : '<p>Este equipo no tiene contratos registrados.</p>'}
      <p style="font-size:12px;color:#566573">Los contratos se crean y editan en el escritorio (Equipos › 📜 CONTRATOS).</p><div style="text-align:right"><button class="btn-web sec" id="coX">Cerrar</button></div>`);
    U().$id('coX').onclick = () => U().cerrarModal();
  }
  async function historialMant(e) {
    const L = D.ord.filter((o) => o.id_equipo === e.id || (e.serie && o.serie === e.serie)).sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
    U().modal(`<h3>🛠 Historial de mantenimiento · ${esc(e.serie || '')}</h3><p>Cargando…</p>`);
    const acts = {}; for (const o of L.slice(0, 60)) acts[o.id] = await API.select('ot_actividades', { id_orden: o.id }).catch(() => []);
    const filas = L.map((o) => `<tr><td><b>${esc(o.numero_ot || '')}</b></td><td>${esc(String(o.fecha || '').slice(0, 10))}</td><td>${esc(o.tipo_ot || '')}</td><td>${esc(o.firma_realiza || '')}</td><td>${esc(o.firma_recibe || '')}</td>
      <td>${esc(o.horas_maquina == null ? '' : o.horas_maquina)}</td><td style="font-size:11px">${(acts[o.id] || []).map((a) => esc(a.descripcion || '')).join(' · ') || esc(String(o.trabajo_realizado || '').slice(0, 160))}</td></tr>`).join('');
    U().modal(`<h3>🛠 Historial de mantenimiento · ${esc(e.serie || '')} · ${esc(nomCli(e.id_cliente))}</h3>
      <div class="tbl-wrap" style="max-height:60vh;overflow:auto"><table><thead><tr><th>N° OT</th><th>Fecha</th><th>Tipo</th><th>Técnico</th><th>Recibió</th><th>Horas</th><th>Trabajo / actividades</th></tr></thead><tbody>${filas || '<tr><td colspan="7">Sin órdenes de trabajo.</td></tr>'}</tbody></table></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="btn-web sec" id="hmPdf">🖨 Imprimir</button><button class="btn-web sec" id="hmX">Cerrar</button></div>`);
    U().$id('hmX').onclick = () => U().cerrarModal();
    U().$id('hmPdf').onclick = () => imprimir('Historial de mantenimiento · ' + (e.serie || '') + ' · ' + nomCli(e.id_cliente), ['N° OT', 'Fecha', 'Tipo', 'Técnico', 'Recibió', 'Horas', 'Trabajo / actividades'],
      L.map((o) => [o.numero_ot, String(o.fecha || '').slice(0, 10), o.tipo_ot, o.firma_realiza, o.firma_recibe, o.horas_maquina, (acts[o.id] || []).map((a) => a.descripcion).join(' · ') || o.trabajo_realizado]), '');
  }
  function horasLote() {
    const L = D.eq.filter((e) => !archivado(e) && String(e.estado || 'ACTIVO').toUpperCase() === 'ACTIVO');
    const nuevas = {};
    const pintar = (q) => { const F = L.filter((e) => coincide([e.serie, nomCli(e.id_cliente)].join(' '), [e.serie], q)).slice(0, 300);
      U().$id('hlTabla').innerHTML = `<table><thead><tr><th>Serie</th><th>Cliente</th><th>Equipo</th><th>Horas actuales</th><th>Horas nuevas</th></tr></thead><tbody>${F.map((e) => `<tr>
        <td>${esc(e.serie || '')}</td><td>${esc(nomCli(e.id_cliente))}</td><td>${esc(((e.marca || '') + ' ' + (e.modelo || '')).trim())}</td><td>${esc(e.horas_operacion == null ? '' : e.horas_operacion)}</td>
        <td><input class="inp-web" type="number" step="any" style="width:100px" data-h="${e.id}" value="${esc(nuevas[e.id] == null ? '' : nuevas[e.id])}"></td></tr>`).join('')}</tbody></table>`;
      U().$id('hlTabla').querySelectorAll('[data-h]').forEach((i) => i.oninput = () => { if (i.value === '') delete nuevas[i.dataset.h]; else nuevas[i.dataset.h] = i.value; U().$id('hlN').textContent = Object.keys(nuevas).length; }); };
    U().modal(`<h3>⏱ Carga rápida de horas máquina</h3><div class="toolbar"><input class="inp-web" id="hlQ" placeholder="Buscar (serie o cliente)" style="max-width:260px"></div>
      <div class="tbl-wrap" id="hlTabla" style="max-height:55vh;overflow:auto"></div><div id="hlErr" style="color:#C0392B;font-size:13px;min-height:18px"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;align-items:center"><span style="font-size:12px">Equipos con horas nuevas: <b id="hlN">0</b></span>
        <button class="btn-web sec" id="hlX">Cancelar</button><button class="btn-web prim" id="hlOk">💾 Guardar</button></div>`);
    U().$id('hlQ').oninput = (ev) => pintar(ev.target.value); pintar('');
    U().$id('hlX').onclick = () => U().cerrarModal();
    U().$id('hlOk').onclick = async () => {
      const ids = Object.keys(nuevas); if (!ids.length) return U().$id('hlErr').textContent = 'No ha escrito horas nuevas todavía.';
      if (!window.confirm('¿Actualizar las horas de ' + ids.length + ' equipo(s)?')) return;
      try { for (const id of ids) await API.update('equipos', id, { horas_operacion: n(nuevas[id]), actualizado: ISO() });
        U().cerrarModal(); U().toast('⏱ Horas actualizadas en ' + ids.length + ' equipo(s)'); V.equipos(); } catch (x) { U().$id('hlErr').textContent = '❌ ' + x.message; }
    };
  }
  function excelEq() {
    const X = window.PROSOL_INS_WEB && PROSOL_INS_WEB.excel; if (!X) return U().toast('⚠ No se pudo generar el Excel');
    X('Equipos_' + HOY() + '.xlsx', 'Equipos', ['Código', 'Serie', 'Marca', 'Modelo', 'Potencia kW', 'Voltaje', 'Combustible', 'Horas máquina', 'Cliente', 'Contacto', 'Ubicación', 'Estado'],
      filtEq().map((e) => [e.id_escritorio, e.serie, e.marca, e.modelo, e.potencia_kw == null ? '' : n(e.potencia_kw), e.voltaje, e.combustible, e.horas_operacion == null ? '' : n(e.horas_operacion),
        nomCli(e.id_cliente), e.contacto, e.ubicacion, e.estado].map((v) => v == null ? '' : v)));
  }

  async function contarLigero() {         // para el aviso fijo (sin bajar las órdenes)
    const [cli, eq, dec] = await Promise.all([API.select('clientes'), API.select('equipos'), API.select('ot_duplicados_decision').catch(() => [])]);
    const C = {}; cli.forEach((c) => { C[c.id] = c; }); const DEC = {}; dec.forEach((d) => { DEC[d.clave] = d; });
    D = Object.assign(D || { ord: [] }, { cli, eq, C, DEC });
    return { clientes: gruposDup('clientes').length, equipos: gruposDup('equipos').length };
  }
  window.PROSOL_MAE_WEB = { cargar, contarDup, contarLigero, gruposDup: (t) => gruposDup(t), claveNombre, dialogoDup };
})();
