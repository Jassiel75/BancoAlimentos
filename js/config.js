/**
 * Configuración global de BancoAlimentos Morelos PWA
 * Compartida por todos los módulos (100% Vanilla JS, rutas relativas ./ para GitHub Pages)
 */
(function (global) {
  'use strict';

  var BAM_CONFIG = {
    APP_NAME: 'BancoAlimentos Morelos',
    APP_VERSION: '1.0.0',

    // Endpoints relativos para catálogos y manifiestos (GitHub Pages HTTPS)
    URLS: {
      CADENAS: './data/cadenas.json',
      CATEGORIAS: './data/categorias.json',
      RECOLECTORES: './data/recolectores.json',
      MANIFIESTOS_HISTORIAL: './data/manifiestos-historial.json',
      // API REST pública con CORS para validar sincronización real online/offline
      // Cuando el dispositivo está en Modo Avión, este POST falla y activa el Outbox + Background Sync.
      SYNC_ENDPOINT: 'https://jsonplaceholder.typicode.com/posts'
    },

    // Nombres de IndexedDB y Object Stores (Módulo 2)
    DB: {
      NAME: 'BancoAlimentosMorelosDB',
      VERSION: 1,
      STORES: {
        CADENAS: 'cadenas_tiendas',
        CATEGORIAS: 'categorias_alimento',
        OUTBOX: 'outbox_donaciones',
        BITACORA: 'bitacora_acopio'
      }
    },

    // Background Sync tag (Módulo 3)
    SYNC_TAG: 'sync-outbox-donaciones',

    // Reglas de negocio (Módulo 4)
    RULES: {
      GPS_MAX_ACCURACY_METERS: 50,
      GPS_MAX_DISTANCE_METERS: 150,
      MERMA_FOTO_THRESHOLD_RATIO: 0.15,
      CADUCIDAD_INMEDIATA_MAX_DIAS: 2,
      FOTO_MAX_WIDTH_PX: 800,
      FOTO_JPEG_QUALITY: 0.7,
      CACHE_TTL_MS: 24 * 60 * 60 * 1000, // 24 horas
      MAX_MANIFIESTOS_CACHE: 30          // Límite FIFO en Cache API
    }
  };

  global.BAM_CONFIG = BAM_CONFIG;
})(typeof self !== 'undefined' ? self : window);

