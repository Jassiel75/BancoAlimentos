/**
 * ============================================================================
 * MÓDULO 1 (Integrante 1): Instalabilidad Multiplataforma y Registro de SW
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await (solo Promises).
 *
 * - Android / Chrome: captura 'beforeinstallprompt' y lo dispara desde #btn-instalar.
 * - iOS / Safari: no existe 'beforeinstallprompt'; se detecta la plataforma y se
 *   muestra #btn-guia-ios, que abre la guía manual (Compartir -> Agregar a inicio).
 * - Registra ./sw.js con scope ./ (rutas relativas para GitHub Pages).
 * - No pide ningún permiso al usuario.
 */
(function (global) {
  'use strict';

  var eventoInstalacionDiferido = null;

  function $(id) {
    return document.getElementById(id);
  }

  function mostrar(elemento, visible) {
    if (elemento) {
      elemento.hidden = !visible;
    }
  }

  function redondear2(numero) {
    return Math.round((Number(numero) + Number.EPSILON) * 100) / 100;
  }

  function esIOS() {
    var ua = navigator.userAgent || '';
    var esIPhoneIPadIPod = /iphone|ipad|ipod/i.test(ua);
    // iPadOS 13+ se identifica como Mac ('MacIntel'), pero tiene pantalla táctil.
    var esIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return esIPhoneIPadIPod || esIPadOS;
  }

  function estaEnModoStandalone() {
    var porMediaQuery = !!(global.matchMedia && global.matchMedia('(display-mode: standalone)').matches);
    var porSafari = navigator.standalone === true; // propiedad propietaria de iOS
    return porMediaQuery || porSafari;
  }

  /* ---------------------------- Guía manual iOS ---------------------------- */

  function abrirGuiaIOS() {
    var modal = $('modal-guia-ios');
    mostrar(modal, true);
    var btnCerrar = $('btn-cerrar-guia-ios');
    if (btnCerrar) {
      btnCerrar.focus();
    }
  }

  function cerrarGuiaIOS() {
    mostrar($('modal-guia-ios'), false);
    var btnGuia = $('btn-guia-ios');
    if (btnGuia && !btnGuia.hidden) {
      btnGuia.focus();
    }
  }

  function conectarGuiaIOS() {
    var btnGuia = $('btn-guia-ios');
    var modal = $('modal-guia-ios');
    var btnCerrar = $('btn-cerrar-guia-ios');

    mostrar(btnGuia, true);
    if (btnGuia) {
      btnGuia.addEventListener('click', abrirGuiaIOS);
    }
    if (btnCerrar) {
      btnCerrar.addEventListener('click', cerrarGuiaIOS);
    }
    if (modal) {
      // Tocar fuera de la tarjeta cierra la guía.
      modal.addEventListener('click', function (evento) {
        if (evento.target === modal) {
          cerrarGuiaIOS();
        }
      });
    }
    document.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape' && modal && !modal.hidden) {
        cerrarGuiaIOS();
      }
    });
  }

  /* ---------------------------- Instalación Android ---------------------------- */

  function conectarInstalacionAndroid() {
    var btnInstalar = $('btn-instalar');

    global.addEventListener('beforeinstallprompt', function (evento) {
      // Evita el mini-banner automático y guarda el evento para usarlo con nuestro botón.
      evento.preventDefault();
      eventoInstalacionDiferido = evento;
      mostrar(btnInstalar, true);
    });

    if (btnInstalar) {
      btnInstalar.addEventListener('click', function () {
        if (!eventoInstalacionDiferido) {
          return;
        }
        var evento = eventoInstalacionDiferido;
        eventoInstalacionDiferido = null; // el evento solo se puede usar una vez
        mostrar(btnInstalar, false);
        evento.prompt();
        evento.userChoice
          .then(function (eleccion) {
            console.info('[InstallHelper] Resultado de instalación:', eleccion.outcome);
          })
          .catch(function (error) {
            console.warn('[InstallHelper] No se pudo mostrar el diálogo de instalación:', error);
          });
      });
    }

    global.addEventListener('appinstalled', function () {
      eventoInstalacionDiferido = null;
      mostrar(btnInstalar, false);
      console.info('[InstallHelper] PWA instalada.');
    });
  }

  function inicializarInstalabilidad() {
    if (estaEnModoStandalone()) {
      // Ya corre como app instalada: no se ofrece instalar de nuevo.
      mostrar($('btn-instalar'), false);
      mostrar($('btn-guia-ios'), false);
      return;
    }
    if (esIOS()) {
      conectarGuiaIOS();
    } else {
      conectarInstalacionAndroid();
    }
  }

  /* ---------------------------- Service Worker ---------------------------- */

  function registrarServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return Promise.resolve({ soportado: false, registration: null });
    }
    return navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then(function (registration) {
        console.info('[InstallHelper] Service Worker registrado. Scope:', registration.scope);
        return { soportado: true, registration: registration };
      })
      .catch(function (error) {
        console.error('[InstallHelper] Error al registrar el Service Worker:', error);
        return { soportado: true, registration: null, error: error };
      });
  }

  /* ---------------------------- Indicador de red ---------------------------- */

  function actualizarIndicadorRed() {
    var pill = $('estado-red');
    if (!pill) {
      return;
    }
    var enLinea = navigator.onLine;
    pill.textContent = enLinea ? 'En línea' : 'Sin conexión';
    pill.classList.toggle('pill-online', enLinea);
    pill.classList.toggle('pill-offline', !enLinea);
  }

  function inicializarIndicadorRed() {
    actualizarIndicadorRed();
    global.addEventListener('online', actualizarIndicadorRed);
    global.addEventListener('offline', actualizarIndicadorRed);
  }

  /* ---------------------------- Cuota de almacenamiento ---------------------------- */

  function obtenerUsoAlmacenamiento() {
    var vacio = { usadoMB: 0, cuotaMB: 0, porcentaje: 0 };
    if (!(navigator.storage && navigator.storage.estimate)) {
      return Promise.resolve(vacio);
    }
    return navigator.storage
      .estimate()
      .then(function (estimacion) {
        var usado = (estimacion.usage || 0) / (1024 * 1024);
        var cuota = (estimacion.quota || 0) / (1024 * 1024);
        return {
          usadoMB: redondear2(usado),
          cuotaMB: redondear2(cuota),
          porcentaje: cuota > 0 ? redondear2((usado / cuota) * 100) : 0
        };
      })
      .catch(function () {
        return vacio;
      });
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
