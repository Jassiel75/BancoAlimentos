/**
 * ============================================================================
 * MÓDULO 2 (Integrante 2): Motor de Persistencia IndexedDB + Patrón Outbox
 * ============================================================================
 * RESTRICCIONES:
 *   - 100% JavaScript Vanilla (PROHIBIDO Dexie, idb, PouchDB).
 *   - CERO async/await: usar exclusivamente new Promise(), .then(), .catch(), Promise.all().
 *   - Manejar onupgradeneeded, tx.oncomplete, tx.onerror y tx.onabort.
 *
 * OBJECT STORES OBLIGATORIOS (ver BAM_CONFIG.DB.STORES):
 *   1. cadenas_tiendas      (keyPath: 'idSucursal')
 *   2. categorias_alimento  (keyPath: 'idCategoria')
 *   3. outbox_donaciones    (keyPath: 'folioDonacion', índices: estatusSync, idSucursal)
 *                           estatusSync: 'en_carga' | 'pendiente' | 'sincronizado'
 *   4. bitacora_acopio      (keyPath: 'idRegistro', autoIncrement: true, índice: folioDonacion)
 *
 * IMPORTANTE: este archivo también se carga dentro de sw.js con importScripts().
 * PROHIBIDO usar window, document o cualquier API del DOM aquí.
 */
(function (global) {
  'use strict';

  var CONFIG_DB = global.BAM_CONFIG.DB;
  var STORES = CONFIG_DB.STORES;
  var conexion;
  var apertura;

  function prepararStore(db, tx, nombre, opciones, indices) {
    var store = db.objectStoreNames.contains(nombre)
      ? tx.objectStore(nombre)
      : db.createObjectStore(nombre, opciones);

    indices.forEach(function (indice) {
      if (!store.indexNames.contains(indice)) {
        store.createIndex(indice, indice);
      }
    });
  }

  function abrirDB() {
    if (conexion) {
      return Promise.resolve(conexion);
    }
    if (apertura) {
      return apertura;
    }

    apertura = new Promise(function (resolve, reject) {
      var solicitud = global.indexedDB.open(CONFIG_DB.NAME, CONFIG_DB.VERSION);
      var bloqueada = false;

      solicitud.onupgradeneeded = function () {
        var db = solicitud.result;
        var tx = solicitud.transaction;
        prepararStore(db, tx, STORES.CADENAS, { keyPath: 'idSucursal' }, ['nombreCadena']);
        prepararStore(db, tx, STORES.CATEGORIAS, { keyPath: 'idCategoria' }, ['nombreCategoria']);
        prepararStore(db, tx, STORES.OUTBOX, { keyPath: 'folioDonacion' }, ['estatusSync', 'idSucursal']);
        prepararStore(db, tx, STORES.BITACORA, { keyPath: 'idRegistro', autoIncrement: true }, ['folioDonacion']);
      };
      solicitud.onblocked = function () {
        bloqueada = true;
        reject(new Error('Cierra las otras pestañas para actualizar la base de datos'));
      };
      solicitud.onerror = function () {
        reject(solicitud.error);
      };
      solicitud.onsuccess = function () {
        var db = solicitud.result;
        if (bloqueada) {
          db.close();
          return;
        }
        db.onclose = function () {
          if (conexion === db) {
            conexion = null;
          }
        };
        db.onversionchange = function () {
          db.onclose();
          db.close();
        };
        conexion = db;
        resolve(db);
      };
    }).then(function (db) {
      apertura = null;
      return db;
    }, function (error) {
      apertura = null;
      throw error;
    });

    return apertura;
  }

  function transaccion(stores, modo, trabajo) {
    return abrirDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(stores, modo);
        var resultado;
        var errorTrabajo;

        function guardarResultado(valor) {
          resultado = valor;
        }

        function ejecutar(operacion) {
          try {
            operacion();
          } catch (error) {
            errorTrabajo = error;
            tx.abort();
          }
        }

        function alLeer(solicitud, continuar) {
          solicitud.onsuccess = function () {
            ejecutar(function () {
              continuar(solicitud.result);
            });
          };
        }

        tx.oncomplete = function () {
          resolve(resultado);
        };
        tx.onerror = function (evento) {
          reject(errorTrabajo || tx.error || evento.target.error);
        };
        tx.onabort = function () {
          reject(errorTrabajo || tx.error || new Error('Transacción cancelada'));
        };

        ejecutar(function () {
          trabajo(tx, guardarResultado, alLeer);
        });
      });
    });
  }

  function guardarCatalogoMasivo(storeName, registros) {
    return transaccion(storeName, 'readwrite', function (tx, guardarResultado) {
      var store = tx.objectStore(storeName);
      registros.forEach(function (registro) {
        store.put(registro);
      });
      guardarResultado(registros.length);
    });
  }

  function obtenerTodos(storeName) {
    return transaccion(storeName, 'readonly', function (tx, guardarResultado, alLeer) {
      alLeer(tx.objectStore(storeName).getAll(), guardarResultado);
    });
  }

  function obtenerPorClave(storeName, key) {
    return transaccion(storeName, 'readonly', function (tx, guardarResultado, alLeer) {
      alLeer(tx.objectStore(storeName).get(key), guardarResultado);
    });
  }

  function obtenerPorIndice(storeName, indexName, valor) {
    return transaccion(storeName, 'readonly', function (tx, guardarResultado, alLeer) {
      alLeer(tx.objectStore(storeName).index(indexName).getAll(valor), guardarResultado);
    });
  }

  function modificarBorrador(folioDonacion, modificar) {
    return transaccion(STORES.OUTBOX, 'readwrite', function (tx, guardarResultado, alLeer) {
      var store = tx.objectStore(STORES.OUTBOX);
      alLeer(store.get(folioDonacion), function (manifiesto) {
        if (!manifiesto || manifiesto.estatusSync !== 'en_carga') {
          throw new Error('El manifiesto debe estar en carga para editarlo');
        }
        modificar(manifiesto);
        store.put(manifiesto);
        guardarResultado(manifiesto);
      });
    });
  }

  function guardarBorradorManifiesto(manifiesto) {
    return transaccion(STORES.OUTBOX, 'readwrite', function (tx, guardarResultado, alLeer) {
      var store = tx.objectStore(STORES.OUTBOX);
      alLeer(store.get(manifiesto.folioDonacion), function (existente) {
        if (existente && existente.estatusSync === 'sincronizado') {
          throw new Error('Manifiesto sincronizado: inmutable');
        }
        if (existente && existente.estatusSync === 'pendiente') {
          throw new Error('El manifiesto pendiente ya está cerrado');
        }
        var borrador = Object.assign({}, manifiesto, {
          estatusSync: manifiesto.estatusSync || 'en_carga'
        });
        store.put(borrador);
        guardarResultado(borrador);
      });
    });
  }

  function agregarLoteAManifiesto(folioDonacion, nuevoLote) {
    return modificarBorrador(folioDonacion, function (manifiesto) {
      manifiesto.lotes = (manifiesto.lotes || []).concat([nuevoLote]);
    });
  }

  function eliminarLoteDeManifiesto(folioDonacion, idLote) {
    return modificarBorrador(folioDonacion, function (manifiesto) {
      manifiesto.lotes = (manifiesto.lotes || []).filter(function (lote) {
        return lote.idLote !== idLote;
      });
    });
  }

  function cerrarManifiestoEnOutbox(folioDonacion, datosCierre) {
    return modificarBorrador(folioDonacion, function (manifiesto) {
      ['observacionesRecoleccion', 'evidenciaFotoBase64', 'timestampCierre'].forEach(function (campo) {
        if (Object.prototype.hasOwnProperty.call(datosCierre, campo)) {
          manifiesto[campo] = datosCierre[campo];
        }
      });
      manifiesto.estatusSync = 'pendiente';
    });
  }

  function obtenerPendientesOutbox() {
    return obtenerPorIndice(STORES.OUTBOX, 'estatusSync', 'pendiente');
  }

  function marcarManifiestoSincronizado(folioDonacion, metaSync) {
    return transaccion([STORES.OUTBOX, STORES.BITACORA], 'readwrite', function (tx, guardarResultado, alLeer) {
      var outbox = tx.objectStore(STORES.OUTBOX);
      alLeer(outbox.get(folioDonacion), function (manifiesto) {
        if (manifiesto && manifiesto.estatusSync === 'sincronizado') {
          guardarResultado({ actualizado: false });
          return;
        }
        if (!manifiesto || manifiesto.estatusSync !== 'pendiente') {
          throw new Error('El manifiesto debe estar pendiente para sincronizarlo');
        }

        var respuesta = metaSync.respuestaServidor;
        var detalle = typeof respuesta === 'string' ? respuesta : JSON.stringify(respuesta);
        manifiesto.estatusSync = 'sincronizado';
        outbox.put(manifiesto);
        tx.objectStore(STORES.BITACORA).add({
          folioDonacion: folioDonacion,
          accion: 'SINCRONIZADO',
          origen: metaSync.origen,
          timestamp: new Date().toISOString(),
          detalle: detalle || ''
        });
        guardarResultado({ actualizado: true });
      });
    });
  }

  function fusionarHistorialRemoto(manifiestosRemotos) {
    return transaccion(STORES.OUTBOX, 'readwrite', function (tx, guardarResultado, alLeer) {
      var store = tx.objectStore(STORES.OUTBOX);
      var posicion = 0;
      var insertados = 0;

      function revisarSiguiente() {
        if (posicion === manifiestosRemotos.length) {
          guardarResultado(insertados);
          return;
        }
        var remoto = manifiestosRemotos[posicion];
        posicion += 1;
        alLeer(store.getKey(remoto.folioDonacion), function (claveExistente) {
          if (claveExistente === undefined) {
            store.add(remoto);
            insertados += 1;
          }
          revisarSiguiente();
        });
      }

      revisarSiguiente();
    });
  }

  function contarRegistros(storeName) {
    return transaccion(storeName, 'readonly', function (tx, guardarResultado, alLeer) {
      alLeer(tx.objectStore(storeName).count(), guardarResultado);
    });
  }

  function contarEstadosOutbox() {
    return transaccion(STORES.OUTBOX, 'readonly', function (tx, guardarResultado, alLeer) {
      var indice = tx.objectStore(STORES.OUTBOX).index('estatusSync');
      var cantidades = {};
      var estados = { enCarga: 'en_carga', pendientes: 'pendiente', sincronizados: 'sincronizado' };
      Object.keys(estados).forEach(function (campo) {
        alLeer(indice.count(estados[campo]), function (cantidad) {
          cantidades[campo] = cantidad;
        });
      });
      guardarResultado(cantidades);
    });
  }

  function obtenerEstadisticasDB() {
    return Promise.all([
      contarRegistros(STORES.CADENAS),
      contarRegistros(STORES.CATEGORIAS),
      contarEstadosOutbox(),
      contarRegistros(STORES.BITACORA)
    ]).then(function (resultados) {
      return {
        cadenas: resultados[0],
        categorias: resultados[1],
        enCarga: resultados[2].enCarga,
        pendientes: resultados[2].pendientes,
        sincronizados: resultados[2].sincronizados,
        bitacora: resultados[3]
      };
    });
  }

  global.DBHelper = {
    STORES: STORES,
    abrirDB: abrirDB,
    guardarCatalogoMasivo: guardarCatalogoMasivo,
    obtenerTodos: obtenerTodos,
    obtenerPorClave: obtenerPorClave,
    obtenerPorIndice: obtenerPorIndice,
    guardarBorradorManifiesto: guardarBorradorManifiesto,
    agregarLoteAManifiesto: agregarLoteAManifiesto,
    eliminarLoteDeManifiesto: eliminarLoteDeManifiesto,
    cerrarManifiestoEnOutbox: cerrarManifiestoEnOutbox,
    obtenerPendientesOutbox: obtenerPendientesOutbox,
    marcarManifiestoSincronizado: marcarManifiestoSincronizado,
    fusionarHistorialRemoto: fusionarHistorialRemoto,
    obtenerEstadisticasDB: obtenerEstadisticasDB
  };
})(self);
