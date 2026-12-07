/**
 * ============================================================================
 * MÓDULO 2 (Integrante 2): Vista de Manifiestos / Outbox (outbox-view.js)
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await (solo Promises).
 *
 * Muestra en pantalla el contenido de 'outbox_donaciones' para que se vea el ciclo
 * en_carga -> pendiente -> sincronizado (RN-07) y la sincronización automática.
 * Solo LEE datos con DBHelper y pinta en #lista-outbox y #badge-pendientes.
 * No edita manifiestos ni sincroniza (eso es de los Módulos 2/3 y de app.js).
 *
 * TODO [Módulo 2]:
 * - renderizarLista(manifiestos): pintar cada manifiesto en #lista-outbox (más reciente primero).
 * - actualizarContador(numero): mostrar los pendientes en #badge-pendientes.
 * - refrescar(): leer el Outbox con DBHelper, pintar lista y contador, resolver { total, pendientes }.
 */
(function (global) {
  'use strict';

  function renderizarLista(manifiestos) {
    // TODO [Módulo 2]
  }

  function actualizarContador(numero) {
    // TODO [Módulo 2]
  }

  function refrescar() {
    // TODO [Módulo 2]
    return Promise.resolve({ total: 0, pendientes: 0 });
  }

  global.OutboxView = {
    renderizarLista: renderizarLista,
    actualizarContador: actualizarContador,
    refrescar: refrescar
  };
})(window);
