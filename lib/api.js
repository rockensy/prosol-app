/* v3.59: fechas en HORA LOCAL (Ecuador). toISOString() da UTC: desde las 19:00 proponía el día siguiente. */
window._fechaLocal = function (d) { d = d || new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
window._hoyLocal = function () { return window._fechaLocal(new Date()); };
window._fechaDeISO = function (iso) { return new Date(String(iso).slice(0, 10) + 'T12:00:00'); };   // sin corrimiento de día
/* lib/api.js · SIPM-IA Web — capa de datos unificada
   Dos adaptadores con la MISMA interfaz:
     - NUBE  : Supabase REST (PostgREST). Es la central publicada en Netlify.
     - LOCAL : IndexedDB (modo offline / pruebas / respaldo).
   La app usa API.select/insert/update/delete/rpc sin saber cuál hay debajo.
   Configuración de nube: API.configurar(url, anonKey) guarda en localStorage.
*/
const API = (() => {
  const LS_URL = 'prosol_sb_url', LS_KEY = 'prosol_sb_key';
  let _url = localStorage.getItem(LS_URL) || '';
  let _key = localStorage.getItem(LS_KEY) || '';

  function configurar(url, key) {
    _url = (url || '').replace(/\/+$/, ''); _key = key || '';
    localStorage.setItem(LS_URL, _url); localStorage.setItem(LS_KEY, _key);
  }
  function hayNube() { return !!(_url && _key); }
  function modo() { return hayNube() ? 'nube' : 'local'; }
  function infoNube() { return { url: _url, key: _key ? _key.slice(0, 8) + '…' : '' }; }

  /* ---------------- M11 Fase B (v3.66): sesión por usuario (Supabase Auth con ROL) ----------------
     Al ingresar (web PC o celular) se pide una sesión a la función «auth_ingreso»; desde ahí cada consulta va con el
     token del usuario y la nube aplica los permisos de su ROL. Etapa 1 (doble acceso): si la sesión falta, venció
     sin poder renovarse o la nube la rechaza, se reintenta con el acceso anterior para no cortar el trabajo. */
  const LS_JWT = 'prosol_jwt';
  const MODO_DOBLE = false;  // v3.90 · M11 etapa 2: solo acceso por usuario (sin respaldo con la llave anónima)
  function _ses() { try { return JSON.parse(localStorage.getItem(LS_JWT) || 'null'); } catch (e) { return null; } }
  function _guardarSes(s) { try { if (s) localStorage.setItem(LS_JWT, JSON.stringify(s)); else localStorage.removeItem(LS_JWT); } catch (e) {} }
  function sesionNube() { const s = _ses(); return s ? { usuario: s.usuario, rol: s.rol, vence: s.exp, areas: s.areas || '' } : null; }
  // v4.10 · perfil Bodega: usuario no ADMIN con el área BODEGA (áreas del proceso del escritorio)
  function areas() {
    let a = '';
    try { const s = _ses(); if (s && s.areas) a = s.areas; } catch (e) {}
    if (!a) { try { a = (window._prosolSesion || {}).areas || JSON.parse(localStorage.getItem('prosol_sesion') || 'null')?.areas || ''; } catch (e) {} }
    return String(a || '').toUpperCase().split(',').map((x) => x.trim()).filter(Boolean);
  }
  function esBodega() {
    let rol = '';
    try { const s = _ses(); rol = (s && s.rol) || (window._prosolSesion || {}).perfil || ''; } catch (e) {}
    return String(rol).toUpperCase() !== 'ADMIN' && areas().includes('BODEGA');
  }
  async function ingresarNube(usuario, clave) {
    if (!hayNube() || !navigator.onLine) return null;
    try {
      const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const tmo = ctl ? setTimeout(() => ctl.abort(), 8000) : null;   // nunca frena el ingreso más de 8 s
      const r = await fetch(_url + '/functions/v1/auth_ingreso', { method: 'POST', headers: { 'Content-Type': 'application/json', 'apikey': _key },
        body: JSON.stringify({ usuario: usuario, clave: clave }), signal: ctl ? ctl.signal : undefined });
      if (tmo) clearTimeout(tmo);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.access_token) { _authFallo = Date.now(); return null; }
      _authFallo = 0;
      const s = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000,
                  usuario: j.usuario, rol: j.rol, id_tecnico: j.id_tecnico || null, areas: j.areas || '' };
      _guardarSes(s); return s;
    } catch (e) { _authFallo = Date.now(); return null; }
  }
  let _authFallo = 0;   // v3.70: si el servicio de sesión falló hace poco, no se vuelve a pedir la clave (etapa 1: sigue el acceso anterior)
  function salirNube() { _guardarSes(null); }
  // v4.03: UNA sola renovación a la vez. Antes, al vencer la hora, varias consultas simultáneas (o dos pestañas) renovaban
  // con el mismo «refresh token»: la primera lo cambiaba y las demás recibían 400 «Refresh Token Not Found», borraban la
  // sesión buena y salía «Conectar con la nube». Ahora se comparte la renovación y, si otra pestaña ya renovó, se usa esa.
  let _renovando = null;
  async function _token() {
    const s = _ses(); if (!s) return null;
    if (s.exp - Date.now() > 60000) return s.access;
    if (_renovando) return _renovando;
    _renovando = (async () => {
      const usado = s.refresh;
      try {
        const r = await fetch(_url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST',
          headers: { 'apikey': _key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: usado }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.access_token) {
          const otra = _ses();                       // otra pestaña / ventana ya renovó: se usa su sesión
          if (otra && otra.refresh !== usado && otra.exp - Date.now() > 60000) return otra.access;
          if ((r.status === 400 || r.status === 401) && (!otra || otra.refresh === usado)) _guardarSes(null);
          return null;
        }
        const n = Object.assign({}, _ses() || s, { access: j.access_token, refresh: j.refresh_token || usado,
          exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 });
        _guardarSes(n); return n.access;
      } catch (e) { return null; }
    })();
    try { return await _renovando; } finally { _renovando = null; }
  }
  // v3.70 (preparación etapa 2): consultas públicas (ingreso, páginas del cliente) no necesitan sesión
  function _publico(url) {
    return /\/rest\/v1\/rpc\/pwa_(salt|login|usuarios_ingreso)\b/.test(url) || /\/functions\/v1\//.test(url)
      || /\/storage\/v1\/object\/public\//.test(url);
  }
  // Si hay un usuario dentro de la app y no hay sesión de la nube (entró sin internet o venció), la app pide su clave
  let _hookSesion = null, _hookEn = 0, _hookCorriendo = null;
  function alNecesitarSesion(fn) { _hookSesion = fn; }
  async function _pedirSesion() {
    if (!_hookSesion || (navigator.onLine === false)) return null;
    if (_authFallo && Date.now() - _authFallo < 10 * 60 * 1000) return null;
    if (_hookCorriendo) return _hookCorriendo;
    if (Date.now() - _hookEn < 10 * 60 * 1000) return null;    // como máximo una vez cada 10 min si la cancela
    _hookEn = Date.now();
    _hookCorriendo = (async () => { try { await _hookSesion(); } catch (e) {} return _token(); })();
    try { return await _hookCorriendo; } finally { _hookCorriendo = null; }
  }
  async function sbFetch(url, opt) {
    opt = opt || {}; const base = Object.assign({}, opt.headers || {});
    let tok = await _token();
    if (!tok && !_publico(url)) {
      tok = await _pedirSesion();
      if (!tok && !MODO_DOBLE) throw new Error('Sin sesión de la nube: ingrese su clave para sincronizar.');
    }
    if (tok) {
      const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({}, base, { 'Authorization': 'Bearer ' + tok }) }));
      if (!MODO_DOBLE && r.status === 401 && !_publico(url)) {      // v3.90: sesión vencida/rechazada → pedir la clave y reintentar una vez
        const act = _ses();                                       // v4.03: si otra consulta ya renovó, se reintenta con esa sesión
        if (act && act.access !== tok && act.exp - Date.now() > 60000)
          return fetch(url, Object.assign({}, opt, { headers: Object.assign({}, base, { 'Authorization': 'Bearer ' + act.access }) }));
        _guardarSes(null);
        const t2 = await _pedirSesion();
        if (!t2) throw new Error('Sin sesión de la nube: ingrese su clave para sincronizar.');
        return fetch(url, Object.assign({}, opt, { headers: Object.assign({}, base, { 'Authorization': 'Bearer ' + t2 }) }));
      }
      if (!(MODO_DOBLE && (r.status === 401 || r.status === 403))) return r;
      if (r.status === 401) _guardarSes(null);
    } else if (!MODO_DOBLE && !_publico(url)) {
      throw new Error('Sin sesión de la nube: ingrese su clave para sincronizar.');
    }
    return fetch(url, Object.assign({}, opt, { headers: Object.assign({}, base, { 'Authorization': 'Bearer ' + _key }) }));
  }

  /* ---------------- Adaptador NUBE (Supabase REST) ---------------- */
  function headers(extra) {
    return Object.assign({
      'apikey': _key, 'Authorization': 'Bearer ' + _key,
      'Content-Type': 'application/json'
    }, extra || {});
  }
  const SIN_ID = ['config', 'paquetes_campo'];
  async function sbSelect(tabla, filtros) {
    let q = _url + '/rest/v1/' + tabla + '?select=*';
    if (filtros) for (const k in filtros) {
      const v = String(filtros[k]);
      // Si el valor ya trae operador PostgREST (eq., neq., gt., etc.) no añadir otro eq.
      const op = /^(eq|neq|lt|lte|gt|gte|like|ilike|is|in|cs|cd)\./i.test(v) ? '' : 'eq.';
      q += '&' + k + '=' + op + encodeURIComponent(v);
    }
    // Supabase entrega máximo 1000 filas por consulta: se lee por bloques hasta traer todo.
    // Tablas sin columna id (config, paquetes_campo) se leen en una sola consulta.
    if (SIN_ID.indexOf(tabla) >= 0 || (filtros && filtros.limit)) {
      const r0 = await sbFetch(q, { headers: headers() });
      if (!r0.ok) throw new Error('Nube select ' + tabla + ': ' + r0.status);
      return await r0.json();
    }
    if (!(filtros && filtros.order)) q += '&order=id.asc';
    const TAM = 1000, todo = [];
    for (let pag = 0; pag < 500; pag++) {
      const r = await sbFetch(q + '&limit=' + TAM + '&offset=' + (pag * TAM), { headers: headers() });
      if (!r.ok) throw new Error('Nube select ' + tabla + ': ' + r.status);
      const bloque = await r.json();
      if (!Array.isArray(bloque)) return bloque;
      for (let i = 0; i < bloque.length; i++) todo.push(bloque[i]);
      if (bloque.length < TAM) break;
    }
    return todo;
  }
  async function sbInsert(tabla, row) {
    const r = await sbFetch(_url + '/rest/v1/' + tabla, {
      method: 'POST', headers: headers({ 'Prefer': 'return=representation' }),
      body: JSON.stringify(row)
    });
    if (!r.ok) throw new Error('Nube insert ' + tabla + ': ' + r.status + ' ' + await r.text());
    const j = await r.json(); return Array.isArray(j) ? j[0] : j;
  }
  async function sbUpdate(tabla, id, row) {
    const r = await sbFetch(_url + '/rest/v1/' + tabla + '?id=eq.' + id, {
      method: 'PATCH', headers: headers({ 'Prefer': 'return=representation' }),
      body: JSON.stringify(row)
    });
    if (!r.ok) throw new Error('Nube update ' + tabla + ': ' + r.status);
    const j = await r.json(); return Array.isArray(j) ? j[0] : j;
  }
  async function sbDelete(tabla, id) {
    const r = await sbFetch(_url + '/rest/v1/' + tabla + '?id=eq.' + id,
      { method: 'DELETE', headers: headers() });
    if (!r.ok) throw new Error('Nube delete ' + tabla + ': ' + r.status);
    return true;
  }

  /* ---------------- Adaptador LOCAL (IndexedDB) ---------------- */
  const TABLAS = ['usuarios', 'config', 'clientes', 'equipos', 'tecnicos',
    'equipo_variables', 'ordenes', 'mediciones', 'orden_detalle', 'evidencias',
    'comunicaciones'];
  let _db = null;
  function openLocal() {
    return new Promise((resolve, reject) => {
      if (_db) return resolve(_db);
      const rq = indexedDB.open('prosol_web', 1);
      rq.onupgradeneeded = (e) => {
        const db = e.target.result;
        TABLAS.forEach((t) => {
          if (!db.objectStoreNames.contains(t)) {
            const kp = (t === 'config') ? 'clave' : 'id';
            db.createObjectStore(t, { keyPath: kp });
          }
        });
      };
      rq.onsuccess = () => { _db = rq.result; resolve(_db); };
      rq.onerror = () => reject(rq.error);
    });
  }
  function uuid() {
    return (crypto.randomUUID && crypto.randomUUID()) ||
      ('id-' + Date.now() + '-' + Math.random().toString(16).slice(2));
  }
  function lTx(t, m) { return openLocal().then((db) => db.transaction(t, m).objectStore(t)); }
  function lAll(t) { return lTx(t, 'readonly').then((os) => new Promise((res, rej) => { const r = os.getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); })); }
  function lPut(t, v) { return lTx(t, 'readwrite').then((os) => new Promise((res, rej) => { const r = os.put(v); r.onsuccess = () => res(v); r.onerror = () => rej(r.error); })); }
  function lDel(t, id) { return lTx(t, 'readwrite').then((os) => new Promise((res, rej) => { const r = os.delete(id); r.onsuccess = () => res(true); r.onerror = () => rej(r.error); })); }
  async function lSelect(t, filtros) {
    let rows = await lAll(t);
    if (filtros) rows = rows.filter((x) => Object.keys(filtros).every((k) => String(x[k]) === String(filtros[k])));
    return rows;
  }
  async function lInsert(t, row) {
    const r = Object.assign({}, row);
    if (t !== 'config' && !r.id) r.id = uuid();
    if (!r.creado && t !== 'config') r.creado = new Date().toISOString();
    await lPut(t, r); return r;
  }
  async function lUpdate(t, id, row) {
    const cur = (await lSelect(t, { id }))[0] || { id };
    const n = Object.assign({}, cur, row); await lPut(t, n); return n;
  }

  /* ---------------- Interfaz unificada ---------------- */
  async function select(tabla, filtros) { return hayNube() ? sbSelect(tabla, filtros) : lSelect(tabla, filtros); }
  async function insert(tabla, row) { return hayNube() ? sbInsert(tabla, row) : lInsert(tabla, row); }
  // v4.06: alta sin devolver la fila (el técnico puede crear una visita pendiente que todavía no puede leer)
  async function insertMin(tabla, row) {
    if (!hayNube()) return lInsert(tabla, row);
    const r = await sbFetch(_url + '/rest/v1/' + tabla, { method: 'POST', headers: headers({ 'Prefer': 'return=minimal' }), body: JSON.stringify(row) });
    if (!r.ok) throw new Error('Nube insert ' + tabla + ': ' + r.status + ' ' + await r.text());
    return true;
  }
  async function update(tabla, id, row) { return hayNube() ? sbUpdate(tabla, id, row) : lUpdate(tabla, id, row); }
  async function remove(tabla, id) { return hayNube() ? sbDelete(tabla, id) : lDel(tabla, id); }

  // Config helpers
  async function getConfig(clave, def) {
    const r = await select('config', { clave });
    return (r && r[0]) ? r[0].valor : (def || '');
  }
  async function setConfig(clave, valor) {
    if (hayNube()) {
      // upsert
      const r = await sbFetch(_url + '/rest/v1/config', {
        method: 'POST', headers: headers({ 'Prefer': 'resolution=merge-duplicates' }),
        body: JSON.stringify({ clave, valor })
      });
      if (!r.ok) throw new Error('config upsert ' + r.status);
      return true;
    }
    return lPut('config', { clave, valor });
  }

  // Llama a una función RPC de Supabase (PostgREST /rest/v1/rpc/<fn>)
  // v4.15 · función de borde (resolver_mapa) con la sesión del usuario
  async function fn(nombre, cuerpo) {
    if (!hayNube()) throw new Error('Sin credenciales de nube.');
    const r = await sbFetch(_url + '/functions/v1/' + nombre, { method: 'POST', headers: headers(), body: JSON.stringify(cuerpo || {}) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.error || ('Nube función ' + nombre + ': ' + r.status));
    return j;
  }
  // v4.15 · alta o actualización por clave única real (ej. ruteros: fecha+técnico; ruta_eventos: cliente_id)
  async function upsert(tabla, row, conflicto, ignorar) {
    if (!hayNube()) return lInsert(tabla, row);
    const r = await sbFetch(_url + '/rest/v1/' + tabla + '?on_conflict=' + encodeURIComponent(conflicto), { method: 'POST',
      headers: headers({ 'Prefer': (ignorar ? 'resolution=ignore-duplicates' : 'resolution=merge-duplicates') + ',return=representation' }), body: JSON.stringify(row) });
    if (!r.ok) throw new Error('Nube upsert ' + tabla + ': ' + r.status + ' ' + await r.text());
    const j = await r.json(); return Array.isArray(j) ? j[0] : j;
  }
  async function rpc(fn, args) {
    if (!hayNube()) throw new Error('Sin credenciales de nube.');
    const r = await sbFetch(_url + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: headers(), body: JSON.stringify(args || {})
    });
    // v3.53: se muestra el motivo que da el servidor (ej. «ya existe un usuario con ese nombre»)
    if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (e) {} throw new Error(m || ('Nube rpc ' + fn + ': ' + r.status)); }
    // v3.69: una función que no devuelve datos responde 204 sin contenido = guardado correcto (antes se tomaba como error)
    const t = await r.text();
    return t && t.trim() ? JSON.parse(t) : null;
  }

  // v3.51: fotos al almacenamiento de Supabase (depósito prosol-fotos), no dentro de la base.
  // ruta: 'ot/<id_orden>/<nombre>' o 'seguimiento/<token>/<nombre>'. Devuelve el enlace público.
  const BUCKET_FOTOS = 'prosol-fotos';
  function _rutaSegura(r) { return String(r || '').split('/').map((p) => p.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 90)).join('/'); }
  async function subirFoto(ruta, dataUrl) {
    if (!hayNube()) throw new Error('Sin credenciales de nube.');
    if (!/^data:image\//.test(dataUrl || '')) throw new Error('La foto no es una imagen válida.');
    const blob = await (await fetch(dataUrl)).blob();
    const r0 = _rutaSegura(ruta);
    const r = await sbFetch(_url + '/storage/v1/object/' + BUCKET_FOTOS + '/' + r0, {
      method: 'POST', headers: { 'apikey': _key, 'Authorization': 'Bearer ' + _key, 'Content-Type': blob.type || 'image/jpeg' }, body: blob
    });
    // 409/400 "ya existe": la foto ya se subió antes (reintento) → se usa el mismo enlace
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      if (!(r.status === 409 || /already exists|Duplicate/i.test(t))) throw new Error('Subir foto: ' + r.status + ' ' + t.slice(0, 80));
    }
    return _url + '/storage/v1/object/public/' + BUCKET_FOTOS + '/' + r0;
  }
  function esEnlaceFoto(v) { return /^https?:\/\//.test(v || ''); }

  async function probarNube() {
    if (!hayNube()) throw new Error('Sin credenciales de nube.');
    // v3.70: prueba con una función pública (no lee datos: funciona igual en la etapa 2)
    const r = await sbFetch(_url + '/rest/v1/rpc/pwa_salt', { method: 'POST', headers: headers(), body: JSON.stringify({ p_usuario: '' }) });
    if (!r.ok) throw new Error('Conexión falló (' + r.status + '). Revisa URL/clave y el esquema.');
    return true;
  }

  return {
    configurar, hayNube, modo, infoNube, probarNube, rpc, subirFoto, esEnlaceFoto, ingresarNube, salirNube, sesionNube, areas, esBodega, fn, upsert,
    alNecesitarSesion, MODO_DOBLE,
    select, insert, insertMin, update, remove, getConfig, setConfig, uuid
  };
})();
