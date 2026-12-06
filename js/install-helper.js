/**
 * ============================================================================
 * MÓDULO 1 (Integrante 1): Instalabilidad Multiplataforma y Registro de SW
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await (solo Promises).
 *
 * TODO [Módulo 1]:
 * - Capturar evento beforeinstallprompt para instalación directa en Android/Chrome.
 * - Detectar plataforma iOS/Safari para mostrar guía manual (Compartir -> Agregar a inicio).
 * - Registrar ./sw.js con scope ./ usando Promises (.then / .catch).
 */
(function (global) {
  'use strict';

  function esIOS() {
    // TODO [Módulo 1]: Detectar iPhone / iPad / iPod
    return false;
  }

  function estaEnModoStandalone() {
    // TODO [Módulo 1]: Verificar display-mode: standalone o navigator.standalone
    return false;
  }

  function inicializarInstalabilidad() {
    // TODO [Módulo 1]: Conectar beforeinstallprompt y guía visual para iOS
  }

  function registrarServiceWorker() {
    // TODO [Módulo 1]: Registrar './sw.js' con { scope: './' } retornando una Promise
    return Promise.resolve({ soportado: false, registration: null });
  }

  function inicializarIndicadorRed() {
    // TODO [Módulo 1]: Actualizar #estado-red con eventos 'online' / 'offline'
  }

  function obtenerUsoAlmacenamiento() {
    // TODO [Módulo 1]: navigator.storage.estimate() -> { usadoMB, cuotaMB, porcentaje } (ceros si no existe)
    return Promise.resolve({ usadoMB: 0, cuotaMB: 0, porcentaje: 0 });
  }

  global.InstallHelper = {
    esIOS: esIOS,
    estaEnModoStandalone: estaEnModoStandalone,
    inicializarInstalabilidad: inicializarInstalabilidad,
    registrarServiceWorker: registrarServiceWorker,
    inicializarIndicadorRed: inicializarIndicadorRed,
    obtenerUsoAlmacenamiento: obtenerUsoAlmacenamiento
  };
})(window);
