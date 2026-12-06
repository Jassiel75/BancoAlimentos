/**
 * ============================================================================
 * MÓDULO 3 (Integrante 3): Orquestador de Background Sync + Fallback Safari/iOS
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await (solo Promises).
 *
 * TODO [Módulo 3]:
 * - Registrar sync ('sync-outbox-donaciones') con SyncManager cuando esté soportado.
 * - Escuchar postMessage desde sw.js para actualizar la interfaz al sincronizar.
 * - Activar window.addEventListener('online') EXCLUSIVAMENTE en navegadores sin SyncManager
 *   (Safari/iOS) para evitar condiciones de carrera entre 'sync' y 'online'.
 *
 * IMPORTANTE: este archivo también se carga dentro de sw.js con importScripts().
 * procesarOutbox() es la ÚNICA función que envía manifiestos (la usan 'sync' y 'online').
 * Nada de window/document en el nivel superior: solo dentro de funciones que corren en la página.
 */
(function (global) {
  'use strict';

  function soportaBackgroundSync() {
    return ('serviceWorker' in navigator) && ('SyncManager' in global);
  }

  function procesarOutbox(origen) {
    // TODO [Módulo 3]: DBHelper.obtenerPendientesOutbox() -> fetch POST a BAM_CONFIG.URLS.SYNC_ENDPOINT
    //   -> DBHelper.marcarManifiestoSincronizado(folio, { origen: origen, ... })
    //   Resolver { sincronizados: [folios], fallidos: [folios] }. Funciona en página y en sw.js.
    return Promise.reject(new Error('TODO [Módulo 3]: Implementar procesarOutbox()'));
  }

  function inicializarSync() {
    // TODO [Módulo 3]: Suscribir listener message de SW y fallback condicional 'online'
  }

  function suscribirEventosSync(callback) {
    // TODO [Módulo 3]: Registrar callback de la UI para eventos SYNC_COMPLETE / SYNC_ERROR
  }

  function programarSincronizacion() {
    // TODO [Módulo 3]: Llamar registration.sync.register(BAM_CONFIG.SYNC_TAG) o fallback iOS
    return Promise.reject(new Error('TODO [Módulo 3]: Implementar programarSincronizacion()'));
  }

  function ejecutarSincronizacionDirecta(origen) {
    // TODO [Módulo 3]: Procesar cola Outbox con cerrojo anti-duplicados
    return Promise.reject(new Error('TODO [Módulo 3]: Implementar ejecutarSincronizacionDirecta()'));
  }

  global.SyncHelper = {
    soportaBackgroundSync: soportaBackgroundSync,
    procesarOutbox: procesarOutbox,
    inicializarSync: inicializarSync,
    suscribirEventosSync: suscribirEventosSync,
    programarSincronizacion: programarSincronizacion,
    ejecutarSincronizacionDirecta: ejecutarSincronizacionDirecta
  };
})(self);
