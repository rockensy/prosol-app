/* lib/reglas_mantto.js · PROSOL v4.49 · Motor de reglas de mantenimiento en el celular (sin internet).
   Traducción fiel de la función de la nube historial_equipo (migración 592), que a su vez replica
   escritorio/data/reglas_mantto.py v1.2 + db_manager._proyectar_equipo:
   ciclo 100 h / 3 meses, 60 h sugiere preventivo, mínimo anual, arranque inicial, correctivo no reinicia,
   cambio de controladora (R12) y próximo = el menor entre fecha y horas (tasa de uso).
   Uso: PROSOL_REGLAS.historial(equipo, ots, hoy) → { ok, equipo, proximo, historial } con el mismo formato de la nube.
     equipo: { codigo, serie, marca, modelo, potencia_kw, combustible, estado, cliente, ubicacion, ciudad, horas_operacion }
     ots:    [{ numero_ot, fecha 'YYYY-MM-DD', horas, tipo_ot, trabajo, actividades, ctrl, tecnico, pdf }] (solo REALIZADO)
   Fuera del IIFE de app.js. */
window.PROSOL_REGLAS = (() => {
  'use strict';
  const MOTOR_DESDE = '2026-11-22';
  const DIA = 86400000;
  const n2d = (s) => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DIA);
  const d2s = (n) => new Date(n * DIA).toISOString().slice(0, 10);
  const hoyEC = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);   // America/Guayaquil
  const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);
  const r2 = (v) => Math.round(v * 100) / 100;

  function sumaMeses(f, meses) {          // _rm_suma_meses: N meses exactos; si no existe el día → último del mes
    const y = +f.slice(0, 4), m = +f.slice(5, 7) - 1, d = +f.slice(8, 10);
    const a = Math.round(Date.UTC(y, m + meses, 1) / DIA) + (d - 1);
    const b = Math.round(Date.UTC(y, m + meses + 1, 1) / DIA) - 1;
    return Math.min(a, b);
  }
  function componentes(tipo) {
    const t = String(tipo || '').toUpperCase(); const c = [];
    if (t.includes('ARRANQUE INICIAL')) c.push('ARRANQUE INICIAL');
    if (t.includes('PRIMER MANTENIMIENTO')) c.push('PRIMER MANTENIMIENTO');
    if (t.includes('PREVENTIVO')) c.push('PREVENTIVO');
    if (t.includes('VISITA EXPRESS LITE')) c.push('VISITA EXPRESS LITE');
    if (t.includes('VISITA EXPRESS PLUS')) c.push('VISITA EXPRESS PLUS');
    if (t.includes('CORRECTIVO')) c.push('CORRECTIVO');
    if ((t.includes('MANTENIMIENTO GENERAL') || t.includes('MANTENIMIENTO COMPLETO')) && !c.includes('PREVENTIVO')) c.push('PREVENTIVO');
    if (t.includes('EXPRESS') && !(c.includes('VISITA EXPRESS LITE') || c.includes('VISITA EXPRESS PLUS')))
      c.push(t.includes('ACEITE') ? 'VISITA EXPRESS PLUS' : 'VISITA EXPRESS LITE');
    return c;
  }
  const RX_MANT = /mantenimiento|mant\.?\s*mec|mec\.?\s*rev|bujia|filtro\s+de\s+(aire|aceite)|calibraci[oó]n\s+de\s+v[aá]lvulas/iu;
  function clasificar(tipo, trabajo, acts, fecha) {
    const comp = componentes(tipo);
    const tu = String(tipo || '').trim().toUpperCase();
    const heredado = (tu === '' || tu === 'PREVENTIVO') && !(fecha >= MOTOR_DESDE);
    if (comp.length && !heredado) return comp;
    const txt = String(trabajo || '') + ' ' + String(acts || '');
    let inf = [];
    if (/arranque\s+inicial/iu.test(txt)) inf = ['ARRANQUE INICIAL'];
    else if (/express/iu.test(txt)) inf = [/aceite/iu.test(txt) ? 'VISITA EXPRESS PLUS' : 'VISITA EXPRESS LITE'];
    else if (RX_MANT.test(txt)) inf = ['PREVENTIVO'];
    if (heredado) return inf;
    return comp.length ? comp : inf;
  }
  const W = '(?<![\\p{L}\\p{N}_])';      // \m de PostgreSQL (inicio de palabra)
  const RX_CORR = new RegExp(W + '(correctiv|reparaci|falla|fallo|fuga)|' + W + 'cambio\\s+de\\s+(bomba|rotor|motor|bobina|regulador|mixer)', 'iu');
  function categoria(comp, trabajo, acts) {
    if (comp.includes('CORRECTIVO') || (!comp.includes('ARRANQUE INICIAL') && RX_CORR.test(String(trabajo || '') + ' ' + String(acts || ''))))
      return 'CORRECTIVO';
    if (comp.some((c) => ['PREVENTIVO', 'PRIMER MANTENIMIENTO', 'ARRANQUE INICIAL'].includes(c))) return 'PREVENTIVO';
    return 'INSPECCION';
  }

  function historial(eq, otsIn, hoyS) {
    const hoy = n2d(hoyS || hoyEC());
    const ots = (otsIn || []).filter((o) => o && o.fecha && String(o.fecha).slice(0, 10) > '1900-12-31')
      .map((o) => Object.assign({}, o, { fecha: String(o.fecha).slice(0, 10) }))
      .sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (String(a.numero_ot || '') < String(b.numero_ot || '') ? -1 : String(a.numero_ot || '') > String(b.numero_ot || '') ? 1 : 0));
    const n = ots.length;
    const F = [], H = [], L = [], C = [], K = [];          // índice 1..n como en la nube
    const hist = [];
    ots.forEach((o, j) => {
      const i = j + 1, comp = clasificar(o.tipo_ot, o.trabajo, o.actividades, o.fecha);
      F[i] = n2d(o.fecha); H[i] = num(o.horas); L[i] = num(o.horas); C[i] = String(o.ctrl == null ? 0 : o.ctrl) === '1'; K[i] = comp.join('|');
      hist.unshift({ ot: o.numero_ot, fecha: o.fecha, horas: num(o.horas), categoria: categoria(comp, o.trabajo, o.actividades),
        tipos: comp.join(' + '), trabajo: o.trabajo || null, actividades: o.actividades || null, tecnico: o.tecnico || null, pdf: o.pdf || null });
    });
    // R12 lecturas válidas
    let validas = [], base = 0;
    for (let i = 1; i <= n; i++) {
      if (C[i]) {
        const ult = validas.length ? H[validas[validas.length - 1]] : 0;
        if (L[i] === null) base = ult;
        else if (L[i] < ult) { base = ult; H[i] = L[i] + base; }
        else { base = L[i]; H[i] = L[i]; }
        if (H[i] !== null) validas.push(i);
        continue;
      }
      if (L[i] === null) continue;
      if (L[i] === 0 && validas.length) { H[i] = null; continue; }
      const eff = L[i] + base; H[i] = eff;
      if (!validas.length) { validas.push(i); continue; }
      let prv = validas[validas.length - 1];
      if (eff < H[prv]) {
        const p2 = validas.length >= 2 ? validas[validas.length - 2] : null;
        if (p2 !== null && H[p2] <= eff && !C[prv]) { validas = validas.slice(0, -1); H[prv] = null; prv = p2; }
        else { H[i] = null; continue; }
      }
      const dias = Math.max(F[i] - F[prv], 1);
      if (eff - H[prv] > dias * 24) { H[i] = null; continue; }
      validas.push(i);
    }
    // programables, preventivo, arranque, ancla
    const progr = []; let prevI = null, arr = null, ancla = null;
    for (let i = 1; i <= n; i++) {
      if (/(ARRANQUE INICIAL|PRIMER MANTENIMIENTO|PREVENTIVO|VISITA EXPRESS LITE|VISITA EXPRESS PLUS)/.test(K[i])) {
        progr.push(i);
        if (K[i].includes('PREVENTIVO')) prevI = i;
        if (arr === null && K[i].includes('ARRANQUE INICIAL')) arr = i;
        if (/(PREVENTIVO|PRIMER MANTENIMIENTO)/.test(K[i])) ancla = i;
      }
    }
    const ultI = progr.length ? progr[progr.length - 1] : null;
    // horas actuales
    const hop = num(eq.horas_operacion);
    let hAct = (hop === 0) ? null : hop;
    if (hAct !== null) {
      const descart = []; for (let i = 1; i <= n; i++) if (H[i] === null && L[i] !== null) descart.push(L[i]);
      const hEq = hAct + base, lastv = validas.length ? validas[validas.length - 1] : null;
      if (descart.includes(hAct) && (lastv === null || hEq !== H[lastv])) hAct = null;
      else if (lastv !== null) { const dias = Math.max(hoy - F[lastv], 1); hAct = (hEq < H[lastv] || hEq - H[lastv] > dias * 24) ? null : hEq; }
      else hAct = hEq;
    }
    let mx = null; for (let i = 1; i <= n; i++) if (H[i] !== null && (mx === null || H[i] > mx)) mx = H[i];
    if (mx !== null) hAct = hAct === null ? mx : Math.max(hAct, mx);
    let proxTipo = null, proxF = null, horasRef = null, horasPend = false, meta = null, hDesde = null, sugerir = false;
    if (arr !== null && ultI === arr) { ancla = arr; proxTipo = 'PRIMER MANTENIMIENTO'; proxF = F[arr] + 30; }
    if (ancla === null && arr !== null) ancla = arr;
    if (ancla !== null) { horasRef = H[ancla]; if (horasRef === null && ancla === arr) horasRef = 0; }
    if (horasRef === null || hAct === null) horasPend = true;
    if (horasRef !== null) meta = horasRef + 100;
    if (ultI !== null && proxTipo !== 'PRIMER MANTENIMIENTO') {
      proxF = sumaMeses(d2s(F[ultI]), 3);
      const k = K[ultI];
      if (k.includes('PREVENTIVO')) proxTipo = 'VISITA EXPRESS LITE';
      else if (k.includes('PRIMER MANTENIMIENTO')) proxTipo = 'VISITA EXPRESS LITE';
      else if (k.includes('VISITA EXPRESS LITE')) proxTipo = 'VISITA EXPRESS PLUS';
      else if (k.includes('VISITA EXPRESS PLUS')) proxTipo = 'VISITA EXPRESS LITE';
    }
    if (horasRef !== null && hAct !== null) hDesde = r2(hAct - horasRef);
    if (!horasPend) {
      if (hDesde !== null && (proxTipo === 'VISITA EXPRESS LITE' || proxTipo === 'VISITA EXPRESS PLUS') && hDesde >= 60) { proxTipo = 'PREVENTIVO'; sugerir = true; }
      if (meta !== null && hAct !== null && hAct >= meta) { proxTipo = 'PREVENTIVO'; sugerir = true; }
    }
    const refV = prevI !== null ? prevI : (arr !== null ? arr : ultI);
    if (refV !== null) {
      const limite = sumaMeses(d2s(F[refV]), 12);
      if (hoy >= limite) { proxTipo = 'PREVENTIVO'; sugerir = true; proxF = proxF !== null ? Math.min(proxF, limite) : limite; }
      else if (proxF !== null && limite <= proxF) { proxTipo = 'PREVENTIVO'; proxF = limite; sugerir = true; }
    }
    let prox = null, criterio = null, fUlt = null, horasActual = null, meta2 = null;
    if (n > 0) {
      let proxFecha;
      if (progr.length && proxF !== null) { fUlt = F[ultI]; proxFecha = proxF; }
      else { fUlt = F[n]; proxFecha = sumaMeses(d2s(fUlt), 3); }
      horasActual = hAct !== null ? hAct : hop;
      const horasUlt = ancla !== null ? H[ancla] : null;
      const lec = []; for (let i = n; i >= 1; i--) if (H[i] !== null && H[i] !== 0) lec.push([F[i], H[i]]);
      let tasa = null;
      if (lec.length >= 2) {
        const desc = lec.slice().sort((a, b) => (b[0] - a[0]) || (b[1] - a[1]))[0];
        const asc = lec.slice().sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]))[0];
        if (desc[0] - asc[0] > 0 && desc[1] > asc[1]) tasa = (desc[1] - asc[1]) / (desc[0] - asc[0]);
      }
      criterio = 'FECHA'; prox = proxFecha;
      if (ancla !== null && !horasPend && (horasActual || 0) !== 0 && horasUlt !== null && tasa !== null) {
        meta2 = horasUlt + (proxTipo === 'PREVENTIVO' ? 100 : 60);
        const restante = meta2 - horasActual;
        const phf = restante <= 0 ? hoy : hoy + Math.floor(restante / tasa);
        if (phf < prox) { prox = phf; criterio = 'HORAS'; }
      }
    }
    return {
      ok: true,
      equipo: { codigo: eq.codigo || null, serie: eq.serie, marca: eq.marca || 'GENERAC', modelo: eq.modelo || null,
        potencia_kw: eq.potencia_kw == null ? null : eq.potencia_kw, combustible: eq.combustible || null, estado: eq.estado || null,
        cliente: eq.cliente || null, ubicacion: eq.ubicacion || null, ciudad: eq.ciudad || null, horometro: horasActual },
      proximo: prox === null ? null : {
        fecha: d2s(prox), criterio, tipo: proxTipo, meta_horas: meta2 !== null ? meta2 : meta, horas_actual: horasActual,
        horas_desde_preventivo: hDesde, dias: prox - hoy, vencido: prox < hoy, ultimo: fUlt !== null ? d2s(fUlt) : null, sugerir_preventivo: sugerir },
      historial: hist,
    };
  }
  return { historial, clasificar, categoria, componentes, sumaMeses: (f, m) => d2s(sumaMeses(f, m)), hoy: hoyEC };
})();
