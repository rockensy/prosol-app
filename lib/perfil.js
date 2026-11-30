/* PROSOL web PC y celular · lib/perfil.js (v4.21)
   Perfil OPERADOR (oficina, ej. Emily) — aprobado por Luis 30/11:
   · Web: ve Panel, Clientes, Equipos, Técnicos, Actividades, Órdenes, Programación, Ruteo y Ubicaciones (solo consulta),
     Solicitudes (ve, no autoriza), Novedades, Buscar, Inventario (consulta + reservas; sin guías ni bodega de expedientes;
     solicitudes de insumos en consulta: aprobadas y por aprobar), Expedientes, Reportes, WhatsApp.
     No ve Liquidación, Facturación y proformas, Configuración/Usuarios ni Bodega.
   · Celular: al ingresar con un usuario OPERADOR entra a la web (como el acceso administrador), no a la jornada de técnico.
   · El perfil Bodega (OPERADOR con área BODEGA) no cambia. Módulo fuera del IIFE base. */
(() => {
  const rol = () => {
    try { const s = API.sesionNube && API.sesionNube(); return String((s && s.rol) || (window._prosolSesion || {}).perfil || '').toUpperCase(); }
    catch (e) { return ''; }
  };
  const esBod = () => { try { return !!(API.esBodega && API.esBodega()); } catch (e) { return false; } };
  const esOperador = () => rol() === 'OPERADOR' && !esBod();
  const OPER_SIN_WEB = ['liquidacion', 'facturacion', 'config'];   // v4.23 · O1: la pantalla Bodega queda en consulta para el OPERADOR
  window.PROSOL_PERFIL = { rol, esOperador, OPER_SIN_WEB };

  // Celular: un usuario OPERADOR (sin área BODEGA) entra a la web con el mismo ingreso del «🔐 Acceso administrador / bodega»
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('#btn-entrar'); if (!b) return;
    const usr = ((document.getElementById('login-tecnico') || {}).value || '').trim();
    const clave = (document.getElementById('login-clave') || {}).value || '';
    let reg = null; try { reg = (JSON.parse(localStorage.getItem('prosol_usuarios_ingreso') || '[]') || []).find((x) => x.usuario === usr); } catch (er) {}
    const ars = String((reg && reg.areas) || '').toUpperCase().split(',').map((x) => x.trim());
    const oper = reg && String(reg.perfil || '').toUpperCase() === 'OPERADOR' && !ars.includes('BODEGA');
    if (!oper || !clave || typeof PROSOL_WEB === 'undefined' || !PROSOL_WEB.abrirLoginAdmin) return;
    e.stopPropagation(); e.preventDefault();
    document.getElementById('login-clave').value = '';
    PROSOL_WEB.abrirLoginAdmin();
    setTimeout(() => {
      const u = document.getElementById('wl_user'), c = document.getElementById('wl_pass'), ok = document.getElementById('wl_btn');
      if (u && c && ok) { u.value = usr; c.value = clave; ok.click(); }
    }, 60);
  }, true);
})();
