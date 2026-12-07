/**
 * ============================================================================
 * MÓDULO 3 (Integrante 3): Orquestador de Background Sync + Fallback Safari/iOS
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await (solo Promises).
 *
 * IMPORTANTE: este archivo también se carga dentro de sw.js con importScripts().
 * procesarOutbox() es la ÚNICA función que envía manifiestos (la usan 'sync' y 'online').
 * Nada de window/document en el nivel superior: solo dentro de funciones que corren en la página.
 */
(function (global) {
  'use strict';

  var sincronizando = null;
  var suscriptores = [];

  function soportaBackgroundSync() {
    return (typeof navigator !== 'undefined') && !!navigator.serviceWorker &&
      ('SyncManager' in global);
  }

  function enviarManifiesto(manifiesto, origen) {
    var folio = manifiesto && manifiesto.folioDonacion;
    if (!folio) {
      return Promise.resolve({ ok: false, folio: folio || '' });
    }

    return global.fetch(global.BAM_CONFIG.URLS.SYNC_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(manifiesto)
    }).then(function (respuesta) {
      if (!respuesta.ok) {
        throw new Error('HTTP ' + respuesta.status);
      }
      return respuesta.json().catch(function () {
        return { status: respuesta.status };
      });
    }).then(function (respuestaServidor) {
      return global.DBHelper.marcarManifiestoSincronizado(folio, {
        origen: origen,
        respuestaServidor: respuestaServidor
      }).then(function () {
        return { ok: true, folio: folio };
      });
    }).catch(function () {
      return { ok: false, folio: folio };
    });
  }

  // Cerrojo: si ya hay un envío en curso, todos los llamadores reciben la MISMA Promise.
  function procesarOutbox(origen) {
    if (sincronizando) {
      return sincronizando;
    }

    var origenEnvio = origen || 'manual';
    var promesa = global.DBHelper.obtenerPendientesOutbox()
      .then(function (manifiestos) {
        return Promise.all(manifiestos.map(function (manifiesto) {
          return enviarManifiesto(manifiesto, origenEnvio);
        }));
      })
      .then(function (resultados) {
        var sincronizados = [];
        var fallidos = [];
        resultados.forEach(function (resultado) {
          (resultado.ok ? sincronizados : fallidos).push(resultado.folio);
        });
        return { sincronizados: sincronizados, fallidos: fallidos };
      });

    sincronizando = promesa.then(function (resultado) {
      sincronizando = null;
      return resultado;
    }, function (error) {
      sincronizando = null;
      throw error;
    });

    return sincronizando;
  }

  function despachar(mensaje) {
    suscriptores.slice().forEach(function (callback) {
      try {
        callback(mensaje);
      } catch (error) {
        // Un error en la UI no debe romper la sincronización.
      }
    });
  }

  function suscribirEventosSync(callback) {
    if (typeof callback === 'function' && suscriptores.indexOf(callback) === -1) {
      suscriptores.push(callback);
    }
  }

  function ejecutarSincronizacionDirecta(origen) {
    var origenEnvio = origen || 'online';
    return procesarOutbox(origenEnvio).then(function (resultado) {
      despachar({
        tipo: 'SYNC_COMPLETE',
        origen: origenEnvio,
        sincronizados: resultado.sincronizados,
        fallidos: resultado.fallidos
      });
      return resultado;
    }, function (error) {
      despachar({
        tipo: 'SYNC_ERROR',
        origen: origenEnvio,
        error: error && error.message ? error.message : String(error)
      });
      throw error;
    });
  }

  function inicializarSync() {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) {
      return;
    }

    navigator.serviceWorker.addEventListener('message', function (evento) {
      var mensaje = evento && evento.data;
      if (mensaje && (mensaje.tipo === 'SYNC_COMPLETE' || mensaje.tipo === 'SYNC_ERROR')) {
        despachar(mensaje);
      }
    });

    // Safari/iOS no tiene SyncManager: el evento 'online' es el único respaldo.
    // Con SyncManager NO se registra para evitar la carrera sync vs. online.
    if (!soportaBackgroundSync()) {
      global.addEventListener('online', function () {
        ejecutarSincronizacionDirecta('online').catch(function () {
          // El error ya fue notificado a los suscriptores.
        });
      });
    }
  }

  function programarSincronizacion() {
    if (soportaBackgroundSync()) {
      return navigator.serviceWorker.ready.then(function (registration) {
        return registration.sync.register(global.BAM_CONFIG.SYNC_TAG);
      });
    }
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      return ejecutarSincronizacionDirecta('online');
    }
    return Promise.resolve({ sincronizados: [], fallidos: [] });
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
