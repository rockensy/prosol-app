/* PROSOL Campo · service worker — cachea la app para uso sin internet. */
const CACHE = "prosol-campo-v162";
const ASSETS = [
  "./index.html",
  "./style.css",
  "./app.js",
  "./prosol_web.js",
  "./db.js",
  "./sync.js",
  "./envio_estado.js",
  "./seguimiento.html",
  "./ruta.html",
  "./seguimiento.js",
  "./postventa.js",
  "./autorizacion.html",
  "./autorizacion.js",
  "./equipo.html",
  "./lib/qrcode.js",
  "./lib/etiqueta_qr.js",
  "./lib/reglas_mantto.js",
  "./lib/movil_qr.js",
  "./img/logo_prosol_pdf.jpg",
  "./img/logo_rockensy_pdf.jpg",
  "./img/logo_mig_pdf.jpg",
  "./lib/jszip.min.js",
  "./lib/jspdf.umd.min.js",
  "./lib/api.js",
  "./lib/auth.js",
  "./lib/cambio_clave.js",
  "./lib/perfil.js",
  "./lib/web_correccion.js",
  "./lib/movil_correccion.js",
  "./lib/wa.js",
  "./lib/agenda.js",
  "./lib/novedades.js",
  "./lib/materiales.js",
  "./lib/firma_blanca.js",
  "./lib/reclamos.js",
  "./lib/aprobacion.js",
  "./lib/web_programacion.js",
  "./lib/prog_carga.js",
  "./lib/equipo_nuevo.js",
  "./lib/ot_visita.js",
  "./lib/seg_cierre.js",
  "./lib/ot_observacion.js",
  "./lib/web_catalogos.js",
  "./lib/web_postventa.js",
  "./lib/web_buscador.js",
  "./lib/web_inventario.js",
  "./lib/web_expedientes.js",
  "./lib/web_facturacion.js",
  "./lib/web_exp_modulos.js",
  "./lib/web_ordenes.js",
  "./lib/web_maestros.js",
  "./lib/web_bodega.js",
  "./lib/ubic_core.js",
  "./lib/ruteo_core.js",
  "./lib/web_ubicaciones.js",
  "./lib/web_ruteo.js",
  "./lib/movil_ruta.js",
  "./lib/hoy_colores.js",
  "./lib/web_panel_reportes.js",
  "./lib/prog_atendidas.js",
  "./lib/movil_cliente_asig.js",
  "./lib/visita_adicional.js",
  "./lib/seg_cerrada.js",
  "./lib/ot_unica.js",
  "./lib/web_movil_cfg.js",
  "./lib/insumos.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  // v3.50: cada archivo se pide fresco a GitHub (nunca la copia vieja del navegador)
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

// Permite que la app pida activar la versión nueva sin esperar
self.addEventListener("message", (e) => {
  if (e.data === "activar-ya") self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && !MAPA_CACHES.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// v4.15 · U6c: el mapa conserva las zonas ya vistas (teselas de OpenStreetMap) y la librería del mapa, para verlas sin señal.
// Solo lo que ya se vio (no se descargan zonas por adelantado). Máximo ~3000 teselas.
const MAPA_CACHES = ["prosol-tiles", "prosol-mapa-lib", "prosol-share"];
const TOPE_TESELAS = 3000;
async function _mapaCache(req, nombre, tope) {
  const c = await caches.open(nombre);
  const hit = await c.match(req);
  const red = fetch(req).then(async (res) => {
    if (res && (res.ok || res.type === "opaque")) {
      await c.put(req, res.clone());
      if (tope) { const ks = await c.keys(); if (ks.length > tope) for (const k of ks.slice(0, ks.length - tope)) await c.delete(k); }
    }
    return res;
  }).catch(() => hit);
  return hit || red;
}
// Cache-first: la app funciona aunque no haya señal en el sitio del trabajo.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "GET" && /(^|\.)tile\.openstreetmap\.org$/.test(url.hostname)) { e.respondWith(_mapaCache(e.request, "prosol-tiles", TOPE_TESELAS)); return; }
  if (e.request.method === "GET" && url.hostname === "unpkg.com" && url.pathname.startsWith("/leaflet@1.9.4/")) { e.respondWith(_mapaCache(e.request, "prosol-mapa-lib", 0)); return; }
  // Orígenes externos (Supabase, CDN, etc.): SIEMPRE a la red, nunca desde caché ni se guardan en caché.
  if (url.origin !== self.location.origin) return;
  // Recepción de archivo compartido desde WhatsApp (share_target POST)
  if (e.request.method === "POST" && url.pathname.endsWith("/index.html")) {
    e.respondWith((async () => {
      try {
        const form = await e.request.formData();
        const archivo = form.get("archivo") || form.get("files");
        if (archivo) {
          const cache = await caches.open("prosol-share");
          await cache.put("/__shared__", new Response(archivo));
        }
      } catch (err) { /* nada */ }
      return Response.redirect("./index.html?share=1", 303);
    })());
    return;
  }
  if (e.request.method !== "GET") return;
  // El catálogo nunca se cachea: siempre se trae el más reciente de la red.
  if (url.pathname.endsWith("/catalogo.zip") || url.pathname.endsWith("catalogo.zip")) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    return;
  }
  // v3.90: la página de seguimiento del CLIENTE siempre se trae de internet (nunca una versión vieja guardada);
  // sin señal se usa la última copia.
  if (/\/(seguimiento\.html|seguimiento\.js|postventa\.js|equipo\.html)$/.test(url.pathname)) {   // v4.48: + historial del equipo por QR
    e.respondWith(fetch(e.request, { cache: "no-store" }).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(url.pathname.endsWith("equipo.html") ? "./equipo.html" : url.pathname.endsWith(".html") ? "./seguimiento.html" : e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match("./index.html")))
  );
});
