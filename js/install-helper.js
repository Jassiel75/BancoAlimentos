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

  global.InstallHelper = {
    esIOS: esIOS,
    estaEnModoStandalone: estaEnModoStandalone,
    inicializarInstalabilidad: inicializarInstalabilidad,
    registrarServiceWorker: registrarServiceWorker
  };
})(window);
