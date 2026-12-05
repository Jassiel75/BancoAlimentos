/**
 * ============================================================================
 * MÓDULO 3 (Integrante 3): Hardware Ético de Geolocalización (geo-helper.js)
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await, CERO permisos al cargar.
 *
 * TODO [Módulo 3]:
 * - Mostrar tarjeta Pre-Permiso UX antes de invocar navigator.geolocation.getCurrentPosition().
 * - Implementar cálculo de distancia (Haversine) respecto a (latitudAnden, longitudAnden).
 * - Cumplir RN-01:
 *     * accuracy <= 50m y distancia <= 150m -> 'en_anden'
 *     * accuracy <= 50m y distancia > 150m  -> 'fuera_rango' (exige justificación)
 *     * TIMEOUT / error / baja precisión (>50m en andén subterráneo) -> Plan B ('manual_anden')
 */
(function (global) {
  'use strict';

  function calcularDistanciaMetros(lat1, lng1, lat2, lng2) {
    // TODO [Módulo 3]: Implementar fórmula de Haversine y retornar metros
    return 0;
  }

  function solicitarPrePermisoGPS() {
    // TODO [Módulo 3]: Mostrar modal Pre-Permiso UX y resolver Promise<boolean>
    return Promise.resolve(false);
  }

  function validarPresenciaEnAnden(sucursal) {
    // TODO [Módulo 3]: Encadenar Pre-Permiso -> getCurrentPosition -> evaluación RN-01 / Plan B
    return Promise.reject(new Error('TODO [Módulo 3]: Implementar validarPresenciaEnAnden()'));
  }

  global.GeoHelper = {
    calcularDistanciaMetros: calcularDistanciaMetros,
    solicitarPrePermisoGPS: solicitarPrePermisoGPS,
    validarPresenciaEnAnden: validarPresenciaEnAnden
  };
})(window);
