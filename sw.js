/**
 * ============================================================================
 * Service Worker - BancoAlimentos Morelos PWA (Esqueleto Base)
 * ============================================================================
 * RESTRICCIONES NO NEGOCIABLES:
 *   1. 100% JavaScript Vanilla (PROHIBIDO Workbox u otras librerías).
 *   2. CERO async / await (usar únicamente new Promise(), .then(), .catch(), Promise.all()).
 *   3. Rutas relativas (./) compatibles con GitHub Pages.
 */
'use strict';

// Módulos compartidos con la página (NO duplicar lógica de IndexedDB ni de envío aquí)
importScripts('./js/config.js', './js/db-helper.js', './js/sync-helper.js');

/* ============================================================================
   SECCIÓN MÓDULO 1 (Integrante 1): Cache API, TTL 24h y Expulsión FIFO (máx 30)
   ============================================================================
   TODO [Módulo 1]:
   - Definir nombres de cachés: App Shell, Catálogos (TTL 24h) y Manifiestos (FIFO máx 30).
   - Evento 'install': precachear App Shell (HTML, CSS, iconos, módulos JS).
   - Evento 'activate': limpiar cachés obsoletas y llamar self.clients.claim().
   - Evento 'fetch':
       * App Shell -> Cache First.
       * Catálogos (./data/cadenas.json, categorias.json, recolectores.json) -> Cache First con TTL 24h usando cabecera 'x-sw-timestamp'.
       * Historial de manifiestos (./data/manifiestos-historial.json) -> Network First con fallback a caché y expulsión FIFO (límite 30).
*/

self.addEventListener('install', function (event) {
  event.waitUntil(Promise.resolve());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function () {
  // TODO [Módulo 1]: Implementar enrutamiento de estrategias de caché.
});

/* ============================================================================
   SECCIÓN MÓDULO 3 (Integrante 3): Background Sync API y postMessage
   ============================================================================
   TODO [Módulo 3]:
   - Escuchar evento 'sync' para el tag 'sync-outbox-donaciones'.
   - event.waitUntil(SyncHelper.procesarOutbox('sync')) (usa DBHelper, ya importado arriba).
   - Si hubo fallidos, rechazar la Promise para que el navegador reintente el sync.
   - Notificar a los clientes abiertos con self.clients.matchAll() + client.postMessage().
*/

self.addEventListener('sync', function (event) {
  if (event.tag === 'sync-outbox-donaciones') {
    event.waitUntil(Promise.resolve());
  }
});
