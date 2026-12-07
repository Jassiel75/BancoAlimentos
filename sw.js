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
   Estrategias:
     * App Shell (HTML, CSS, iconos, JS)  -> Cache First (precacheado en 'install').
     * Catálogos (cadenas, categorías, recolectores) -> Cache First con TTL 24h:
         cada respuesta se guarda con la cabecera propia 'x-sw-timestamp' (Date.now());
         si al leerla ya pasó BAM_CONFIG.RULES.CACHE_TTL_MS se vuelve a pedir a la red
         (y si no hay red se entrega la copia vieja: mejor dato viejo que nada en el andén).
     * Historial de manifiestos (./data/manifiestos*) -> Network First con fallback a caché
         y expulsión FIFO: la caché dinámica conserva solo las últimas
         BAM_CONFIG.RULES.MAX_MANIFIESTOS_CACHE (30) respuestas; se borran las más antiguas.
     * Peticiones que no son GET (el POST de sincronización) o de otro origen: NO se tocan.

   ⚠️ IMPORTANTE PARA EL EQUIPO: cada vez que se suba un cambio de HTML/CSS/JS a GitHub Pages,
   incrementar VERSION_CACHE para que los teléfonos descarguen la versión nueva.
*/

var VERSION_CACHE = 'v6';
var CACHE_SHELL = 'bam-shell-' + VERSION_CACHE;
var CACHE_CATALOGOS = 'bam-catalogos-' + VERSION_CACHE;
var CACHE_MANIFIESTOS = 'bam-manifiestos-' + VERSION_CACHE;
var CACHES_VIGENTES = [CACHE_SHELL, CACHE_CATALOGOS, CACHE_MANIFIESTOS];
var CABECERA_TIMESTAMP = 'x-sw-timestamp';

var APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './js/config.js',
  './js/install-helper.js',
  './js/db-helper.js',
  './js/outbox-view.js',
  './js/geo-helper.js',
  './js/camera-helper.js',
  './js/sync-helper.js',
  './js/business-logic.js',
  './js/dashboard-helper.js',
  './js/app.js'
];

var CATALOGOS = [
  BAM_CONFIG.URLS.CADENAS,
  BAM_CONFIG.URLS.CATEGORIAS,
  BAM_CONFIG.URLS.RECOLECTORES
];

/* ----------------------------- Utilidades ----------------------------- */

function urlAbsoluta(rutaRelativa) {
  return new URL(rutaRelativa, self.location.href).href;
}

var URLS_CATALOGOS = CATALOGOS.map(urlAbsoluta);
var PREFIJO_MANIFIESTOS = urlAbsoluta('./data/manifiestos');

function esCatalogo(url) {
  return URLS_CATALOGOS.indexOf(url.origin + url.pathname) !== -1;
}

function esHistorialManifiestos(url) {
  return (url.origin + url.pathname).indexOf(PREFIJO_MANIFIESTOS) === 0;
}

// Pide a la red saltándose la caché HTTP del navegador (evita guardar versiones viejas).
function pedirSinCacheHTTP(url) {
  return fetch(new Request(url, { cache: 'reload' }));
}

// Pide a la red revalidando con el servidor (GitHub Pages manda max-age=600: sin esto
// el navegador podría devolver su propia copia HTTP y no sería un Network First real).
function pedirRevalidando(request) {
  return fetch(request, { cache: 'no-cache' });
}

// Copia la respuesta agregando la cabecera x-sw-timestamp y la guarda en la caché.
function guardarConTimestamp(cache, request, respuesta) {
  return respuesta.clone().blob().then(function (cuerpo) {
    var cabeceras = new Headers(respuesta.headers);
    cabeceras.set(CABECERA_TIMESTAMP, String(Date.now()));
    var copiaConFecha = new Response(cuerpo, {
      status: respuesta.status,
      statusText: respuesta.statusText,
      headers: cabeceras
    });
    return cache.put(request, copiaConFecha);
  });
}

function estaExpirada(respuesta) {
  var guardadaEn = Number(respuesta.headers.get(CABECERA_TIMESTAMP));
  if (!guardadaEn) {
    return true;
  }
  return Date.now() - guardadaEn > BAM_CONFIG.RULES.CACHE_TTL_MS;
}

// Expulsión FIFO: cache.keys() devuelve las entradas en orden de inserción
// (cache.put sobre una URL existente la mueve al final), así que las primeras son las más viejas.
function limitarCacheFIFO(nombreCache, maximo) {
  return caches.open(nombreCache).then(function (cache) {
    return cache.keys().then(function (claves) {
      if (claves.length <= maximo) {
        return 0;
      }
      var sobrantes = claves.slice(0, claves.length - maximo);
      return Promise.all(sobrantes.map(function (clave) {
        return cache.delete(clave);
      })).then(function () {
        return sobrantes.length;
      });
    });
  });
}

/* ----------------------------- Estrategias ----------------------------- */

// App Shell: Cache First. Si es una navegación y no hay red ni caché, se entrega index.html.
function cacheFirst(request) {
  var esNavegacion = request.mode === 'navigate';
  return caches.open(CACHE_SHELL).then(function (cache) {
    return cache.match(request, { ignoreSearch: esNavegacion }).then(function (enCache) {
      if (enCache) {
        return enCache;
      }
      return fetch(request)
        .then(function (respuesta) {
          if (respuesta && respuesta.ok && respuesta.type === 'basic') {
            return cache.put(request, respuesta.clone()).then(function () {
              return respuesta;
            });
          }
          return respuesta;
        })
        .catch(function (error) {
          if (esNavegacion) {
            return cache.match('./index.html');
          }
          // Sin red: último intento ignorando la query (?v=2, ?utm=...).
          return cache.match(request, { ignoreSearch: true }).then(function (sinQuery) {
            if (sinQuery) {
              return sinQuery;
            }
            throw error;
          });
        });
    });
  });
}

// Catálogos: Cache First con TTL 24h (cabecera x-sw-timestamp).
function cacheFirstConTTL(request) {
  return caches.open(CACHE_CATALOGOS).then(function (cache) {
    return cache.match(request).then(function (enCache) {
      if (enCache && !estaExpirada(enCache)) {
        return enCache;
      }
      return pedirRevalidando(request)
        .then(function (respuesta) {
          if (!respuesta.ok) {
            return enCache || respuesta;
          }
          return guardarConTimestamp(cache, request, respuesta).then(function () {
            return respuesta;
          });
        })
        .catch(function (error) {
          if (enCache) {
            return enCache; // copia expirada, pero sirve sin conexión
          }
          throw error;
        });
    });
  });
}

// Historial de manifiestos: Network First con fallback a caché + FIFO 30.
function networkFirstConFIFO(request) {
  return caches.open(CACHE_MANIFIESTOS).then(function (cache) {
    return pedirRevalidando(request)
      .then(function (respuesta) {
        if (!respuesta.ok) {
          throw new Error('HTTP ' + respuesta.status);
        }
        return guardarConTimestamp(cache, request, respuesta)
          .then(function () {
            return limitarCacheFIFO(CACHE_MANIFIESTOS, BAM_CONFIG.RULES.MAX_MANIFIESTOS_CACHE);
          })
          .then(function () {
            return respuesta;
          });
      })
      .catch(function () {
        return cache.match(request).then(function (enCache) {
          if (enCache) {
            return enCache;
          }
          // Sin red y sin copia: JSON vacío con 503 para que la app no truene.
          return new Response(JSON.stringify({ actualizado: null, manifiestos: [], offline: true }), {
            status: 503,
            statusText: 'Sin conexion',
            headers: { 'Content-Type': 'application/json' }
          });
        });
      });
  });
}

/* ----------------------------- Ciclo de vida ----------------------------- */

function precachearCatalogos() {
  return caches.open(CACHE_CATALOGOS).then(function (cache) {
    return Promise.all(CATALOGOS.map(function (ruta) {
      var request = new Request(urlAbsoluta(ruta));
      return pedirSinCacheHTTP(request.url)
        .then(function (respuesta) {
          if (respuesta.ok) {
            return guardarConTimestamp(cache, request, respuesta);
          }
        })
        .catch(function () {
          // No bloquea la instalación: el catálogo se pedirá en el primer fetch.
        });
    }));
  });
}

// Primera copia del historial: así funciona sin red aunque la app se abra
// en Modo Avión justo después de instalarla (luego sigue siendo Network First).
function precachearHistorial() {
  return caches.open(CACHE_MANIFIESTOS).then(function (cache) {
    var request = new Request(urlAbsoluta(BAM_CONFIG.URLS.MANIFIESTOS_HISTORIAL));
    return pedirSinCacheHTTP(request.url)
      .then(function (respuesta) {
        if (respuesta.ok) {
          return guardarConTimestamp(cache, request, respuesta);
        }
      })
      .catch(function () {
        // No bloquea la instalación.
      });
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_SHELL)
      .then(function (cache) {
        return Promise.all(APP_SHELL.map(function (ruta) {
          return pedirSinCacheHTTP(urlAbsoluta(ruta)).then(function (respuesta) {
            if (!respuesta.ok) {
              throw new Error('No se pudo precachear ' + ruta + ' (HTTP ' + respuesta.status + ')');
            }
            return cache.put(urlAbsoluta(ruta), respuesta);
          });
        }));
      })
      .then(precachearCatalogos)
      .then(precachearHistorial)
      .then(function () {
        return self.skipWaiting(); // la versión nueva toma el control sin esperar
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (nombres) {
        return Promise.all(nombres.map(function (nombre) {
          var esDeEstaApp = nombre.indexOf('bam-') === 0;
          if (esDeEstaApp && CACHES_VIGENTES.indexOf(nombre) === -1) {
            return caches.delete(nombre);
          }
        }));
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;

  // El POST de sincronización (Módulo 3) y cualquier otro método van directo a la red.
  if (request.method !== 'GET') {
    return;
  }

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (esCatalogo(url)) {
    event.respondWith(cacheFirstConTTL(request));
    return;
  }

  if (esHistorialManifiestos(url)) {
    event.respondWith(networkFirstConFIFO(request));
    return;
  }

  event.respondWith(cacheFirst(request));
});

/* ============================================================================
   SECCIÓN MÓDULO 3 (Integrante 3): Background Sync API y postMessage
   ============================================================================
   El evento 'sync' delega el envío a SyncHelper.procesarOutbox('sync') (la única
   función que envía). Si quedan folios fallidos se rechaza la Promise para que
   el navegador programe un reintento. Los clientes reciben SYNC_COMPLETE o
   SYNC_ERROR mediante postMessage para refrescar la interfaz.
*/

function notificarClientes(mensaje) {
  return self.clients.matchAll({ includeUncontrolled: true, type: 'window' })
    .then(function (clientes) {
      clientes.forEach(function (cliente) {
        cliente.postMessage(mensaje);
      });
    });
}

self.addEventListener('sync', function (event) {
  if (event.tag !== BAM_CONFIG.SYNC_TAG) {
    return;
  }

  var notificado = false;

  function notificar(mensaje) {
    notificado = true;
    return notificarClientes(mensaje);
  }

  event.waitUntil(
    SyncHelper.procesarOutbox('sync').then(function (resultado) {
      return notificar({
        tipo: 'SYNC_COMPLETE',
        origen: 'sync',
        sincronizados: resultado.sincronizados,
        fallidos: resultado.fallidos
      }).then(function () {
        if (resultado.fallidos.length) {
          throw new Error('Quedaron manifiestos pendientes: ' + resultado.fallidos.join(', '));
        }
      });
    }).catch(function (error) {
      var aviso = notificado
        ? Promise.resolve()
        : notificar({
          tipo: 'SYNC_ERROR',
          origen: 'sync',
          error: error && error.message ? error.message : String(error)
        });
      return aviso.then(function () {
        throw error; // el navegador reintenta el sync
      });
    })
  );
});
