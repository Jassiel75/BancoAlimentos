/**
 * ============================================================================
 * MÓDULO 3 (Integrante 3): Hardware Ético de Cámara y Compresión (camera-helper.js)
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await, CERO permisos al cargar.
 *
 * TODO [Módulo 3]:
 * - Mostrar tarjeta Pre-Permiso UX antes de invocar getUserMedia().
 * - Soportar iOS/Safari con <video autoplay playsinline muted>.
 * - Cumplir RN-06: redimensionar en <canvas> oculto a máx. 800px en JPEG calidad 0.7.
 * - Liberar hardware inmediatamente llamando track.stop() al capturar o cancelar.
 */
(function (global) {
  'use strict';

  function detenerCamara() {
    // TODO [Módulo 3]: Detener todos los tracks activos (track.stop()) y limpiar srcObject
  }

  function comprimirArchivoImagen(file) {
    // TODO [Módulo 3]: Redimensionar imagen fallback a máx. 800px JPEG 0.7 usando <canvas>
    return Promise.reject(new Error('TODO [Módulo 3]: Implementar comprimirArchivoImagen()'));
  }

  function capturarEvidenciaFotografica() {
    // TODO [Módulo 3]: Flujo Pre-Permiso -> getUserMedia -> captura en <canvas> -> detenerCamara()
    return Promise.reject(new Error('TODO [Módulo 3]: Implementar capturarEvidenciaFotografica()'));
  }

  global.CameraHelper = {
    capturarEvidenciaFotografica: capturarEvidenciaFotografica,
    comprimirArchivoImagen: comprimirArchivoImagen,
    detenerCamara: detenerCamara
  };
})(window);
