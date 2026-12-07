# AGENTS.md — Reglas y contratos del proyecto (léelo ANTES de escribir código)

Este archivo es para el equipo **y para cualquier IA** (Copilot, Claude, Cursor, ChatGPT) que use un integrante.
Si una IA propone algo que contradice este archivo, **está mal** y se rechaza en el Pull Request.

## 1. Reglas no negociables (si se rompen, el PR se rechaza)

1. **100% JavaScript Vanilla.** Prohibido: React, Vue, Angular, jQuery, Workbox, Dexie, idb, PouchDB, Bootstrap, Tailwind, CDNs, `npm install`. No existe `package.json` en este proyecto.
2. **CERO `async` / `await`.** Ni una sola vez, ni en `sw.js`. Solo `new Promise()`, `.then()`, `.catch()`, `Promise.all()`.
3. **Rutas relativas con `./`** (`./js/app.js`, `./data/cadenas.json`). Nunca `/js/...` ni `http://localhost`. Si no, GitHub Pages falla.
4. **Sin `import` / `export` ni `type="module"`.** Cada archivo es un IIFE `(function (global) { ... })(self);` o `(window)` que expone UN objeto global (`DBHelper`, `GeoHelper`, ...). Se respeta el estilo de los archivos existentes (`var`/`function`, `'use strict'`).
5. **Cero permisos al cargar.** GPS y cámara solo se piden después de que el usuario pulse "Permitir" en la tarjeta de Pre-Permiso.
6. **Solo edita los archivos de tu módulo** (tabla de abajo). Si necesitas algo de otro módulo, usa la función del contrato; si falta, se pide en el Issue de ese compañero, no se reescribe su archivo.
7. **No cambies los nombres** de funciones, objetos globales, IDs del HTML ni campos de datos de este archivo. Puedes AGREGAR funciones internas, no renombrar las públicas.
8. `js/config.js` es compartido: **nadie hardcodea** nombres de stores, URLs, tag de sync ni umbrales. Siempre `BAM_CONFIG.*`.
9. Comentarios y textos de la interfaz **en español**.
10. VS Code a veces sugiere *"This may be converted to an async function"*: **IGNÓRALO siempre**. No aceptes ese Quick Fix.
11. Todos los botones del HTML son `type="button"` (no envían formularios ni recargan la página): escucha `click`, no `submit`.
12. **Si cambias algo y lo subes a GitHub Pages, sube `VERSION_CACHE` en `sw.js`** (`v1` → `v2`…); si no, el teléfono sigue usando la versión vieja. En la compu: DevTools → Application → Service Workers → *Update on reload*.

## 2. Dueños de archivos

| Módulo | Integrante (GitHub) | Archivos que SOLO esa persona edita |
| --- | --- | --- |
| 1 – Arquitectura, Cache API e Instalabilidad | **@Jassiel75** | `index.html`, `css/styles.css`, `manifest.json`, `icons/`, `js/install-helper.js`, `sw.js` (sección Módulo 1: install/activate/fetch) |
| 2 – IndexedDB + Outbox Multi-Store | **@Aldahir9812** | `js/db-helper.js`, `js/outbox-view.js`, sección "Esquema de Object Stores" del `README.md` |
| 3 – Background Sync y Hardware | **@IgnacioValera** | `js/geo-helper.js`, `js/camera-helper.js`, `js/sync-helper.js`, `sw.js` (sección Módulo 3: evento `sync`) |
| 4 – Reglas de negocio y Tablero | **@jozefRS** | `js/business-logic.js`, `js/dashboard-helper.js`, `js/app.js` |

Archivos de datos (`data/*.json`) y `config.js`: cambios solo acordados en un Issue.

## 3. Flujo de trabajo Git

1. `git pull origin main`
2. `git checkout -b feat/modN-descripcion` (ej. `feat/mod2-indexeddb`)
3. Commits pequeños y frecuentes con prefijo: `feat(mod2): abrirDB con onupgradeneeded`. **Cada quien hace sus propios commits desde su cuenta** (el profe evalúa el historial).
4. `git push -u origin feat/modN-...` → Pull Request a `main` con `Closes #N` en la descripción.
5. Antes de abrir el PR, este comando debe salir vacío (detecta `async`/`await` en código): `grep -rnE "async (function|\()|await [a-zA-Z_]" js sw.js`

## 4. Modelo de datos (nombres EXACTOS)

```js
// Manifiesto (store outbox_donaciones, keyPath 'folioDonacion')
{
  folioDonacion: 'BAM-20261206-4821',      // BusinessLogic.generarFolioDonacion()
  idSucursal: 'SUC-MOR-001', nombreSucursal: 'Supermercado Norte — Cuernavaca Centro',
  idRecolector: 'REC-01',    nombreRecolector: 'Carlos Mendoza Ríos',
  timestampLlegada: '2026-12-06T08:15:00.000Z',   // ISO
  timestampCierre: null,                          // ISO al cerrar
  coordenadasAnden: { lat: 18.92, lng: -99.23, precisionMetros: 18 }, // null en cada campo si no hubo GPS
  distanciaMetros: 35,                            // null si no hubo GPS
  validacionUbicacion: 'en_anden',                // 'en_anden' | 'fuera_rango' | 'manual_anden'
  justificacionUbicacion: '',                     // obligatoria si 'fuera_rango'
  folioAccesoProveedor: '',                       // obligatorio si 'manual_anden'
  lotes: [ /* Lote */ ],
  observacionesRecoleccion: '',
  evidenciaFotoBase64: '',                        // 'data:image/jpeg;base64,...' (RN-06)
  estatusSync: 'en_carga'                         // 'en_carga' -> 'pendiente' -> 'sincronizado' (inmutable)
}

// Lote (dentro de manifiesto.lotes[])
{
  idLote: 'LOT-1733480000000', idCategoria: 'CAT-LAC', nombreCategoria: 'lacteos',
  descripcionProducto: 'Yogurt 1L', cantidadCajas: 6,
  pesoBrutoKg: 48, pesoMermaKg: 3, pesoNetoAprovechableKg: 45,
  fechaCaducidad: '2026-12-08',                   // 'YYYY-MM-DD'
  diasRestantes: 2,
  estadoSanitario: 'consumo_inmediato',           // 'apto' | 'consumo_inmediato' | 'merma_descarte'
  cadenaFrioVerificada: true
}

// Registro de bitacora_acopio (keyPath 'idRegistro', autoIncrement)
{ idRegistro: 1, folioDonacion: 'BAM-...', accion: 'SINCRONIZADO', origen: 'sync', timestamp: 'ISO', detalle: '' }
// origen: 'sync' (Background Sync) | 'online' (respaldo Safari/iOS) | 'manual'
```

Catálogos: ver `data/cadenas.json`, `data/categorias.json`, `data/recolectores.json` (los arreglos vienen en `.cadenas`, `.categorias`, `.recolectores`).

## 5. API pública de cada módulo (firmas EXACTAS)

Todas las funciones que dicen `Promise` deben devolver una Promise (nunca `undefined`).

### Módulo 1 — `InstallHelper` (`js/install-helper.js`, solo página)
- `esIOS()` → `boolean`
- `estaEnModoStandalone()` → `boolean`
- `inicializarInstalabilidad()` → conecta `beforeinstallprompt` a `#btn-instalar`; en iOS sin standalone muestra `#btn-guia-ios` que abre `#modal-guia-ios`.
- `registrarServiceWorker()` → `Promise<{ soportado, registration }>` (registra `./sw.js` con `{ scope: './' }`)
- `inicializarIndicadorRed()` → actualiza `#estado-red` con eventos `online`/`offline`.
- `obtenerUsoAlmacenamiento()` → `Promise<{ usadoMB, cuotaMB, porcentaje }>` (`navigator.storage.estimate()`; ceros si no existe).

### Módulo 2 — `DBHelper` (`js/db-helper.js`, página **y** `sw.js` → nada de DOM)
- `abrirDB()` → `Promise<IDBDatabase>` (reusar conexión abierta)
- `guardarCatalogoMasivo(storeName, registros)` → `Promise<number>` (todos en UNA transacción)
- `obtenerTodos(storeName)` → `Promise<Array>`
- `obtenerPorClave(storeName, key)` → `Promise<objeto | undefined>`
- `obtenerPorIndice(storeName, indexName, valor)` → `Promise<Array>`
- `guardarBorradorManifiesto(manifiesto)` → `Promise<manifiesto>` (rechaza si ya existe y está `sincronizado`)
- `agregarLoteAManifiesto(folio, lote)` → `Promise<manifiesto>` (get+put en UNA transacción readwrite; rechaza si no es `en_carga`)
- `eliminarLoteDeManifiesto(folio, idLote)` → `Promise<manifiesto>` (igual)
- `cerrarManifiestoEnOutbox(folio, { observacionesRecoleccion, evidenciaFotoBase64, timestampCierre })` → `Promise<manifiesto>` (`en_carga` → `pendiente`)
- `obtenerPendientesOutbox()` → `Promise<Array>` (`estatusSync === 'pendiente'`)
- `marcarManifiestoSincronizado(folio, { origen, respuestaServidor })` → `Promise<{ actualizado: boolean }>`; UNA transacción sobre `[outbox_donaciones, bitacora_acopio]`. Si ya estaba `sincronizado` resuelve `{ actualizado: false }` y NO escribe bitácora (anti-duplicados).
- `fusionarHistorialRemoto(manifiestos)` → `Promise<number>` (solo inserta folios que no existen localmente)
- `obtenerEstadisticasDB()` → `Promise<{ cadenas, categorias, enCarga, pendientes, sincronizados, bitacora }>` (con `Promise.all`)

### Módulo 2 — `OutboxView` (`js/outbox-view.js`, solo página; solo LEE, no modifica datos)
- `OutboxView.renderizarLista(manifiestos)` → pinta `#lista-outbox` (más reciente primero; `<li class="vacio">` si no hay)
- `OutboxView.actualizarContador(numero)` → texto de `#badge-pendientes`
- `OutboxView.refrescar()` → `Promise<{ total, pendientes }>`: lee `outbox_donaciones` con `DBHelper`, pinta lista y contador.
  **`app.js` la llama:** al arrancar, después de cerrar un manifiesto y al recibir `SYNC_COMPLETE`.

### Módulo 3 — `GeoHelper`, `CameraHelper`, `SyncHelper`
- `GeoHelper.calcularDistanciaMetros(lat1, lng1, lat2, lng2)` → `number` (Haversine)
- `GeoHelper.solicitarPrePermisoGPS()` → `Promise<boolean>` (muestra `#modal-prepermiso-gps`)
- `GeoHelper.validarPresenciaEnAnden(sucursal)` → **siempre resuelve** (nunca rechaza):
  `{ validacionUbicacion, coordenadasAnden: { lat, lng, precisionMetros }, distanciaMetros, requiereJustificacion, requiereFolioProveedor, motivo }`
- `CameraHelper.capturarEvidenciaFotografica()` → `Promise<string>` con `'data:image/jpeg;base64,...'` ≤ 800 px de ancho, calidad 0.7. Rechaza con `Error('CANCELADO')` si el usuario cancela.
- `CameraHelper.comprimirArchivoImagen(file)` → `Promise<string>` (mismo formato; respaldo con `#inp-foto-fallback`)
- `CameraHelper.detenerCamara()` → `track.stop()` de todos los tracks
- `SyncHelper.soportaBackgroundSync()` → `boolean`
- `SyncHelper.procesarOutbox(origen)` → `Promise<{ sincronizados: [folios], fallidos: [folios] }>` (página y `sw.js`; cerrojo para no correr dos veces a la vez)
- `SyncHelper.inicializarSync()` → escucha `message` del SW; si NO hay `SyncManager`, escucha `online`.
- `SyncHelper.suscribirEventosSync(callback)` → `callback(mensaje)` con el formato de postMessage de abajo
- `SyncHelper.programarSincronizacion()` → `Promise` (`registration.sync.register(BAM_CONFIG.SYNC_TAG)`; sin SyncManager y online → `procesarOutbox('online')`)
- `SyncHelper.ejecutarSincronizacionDirecta(origen)` → `Promise` (envoltorio de `procesarOutbox` que además notifica a los suscriptores)

Mensaje SW → página (`client.postMessage`):
```js
{ tipo: 'SYNC_COMPLETE', origen: 'sync', sincronizados: ['BAM-...'], fallidos: [] }
{ tipo: 'SYNC_ERROR',    origen: 'sync', error: 'mensaje' }
```

### Módulo 4 — `BusinessLogic`, `DashboardHelper` (puras: sin DOM, sin IndexedDB)
- `BusinessLogic.redondear2(n)`, `generarFolioDonacion()` → `'BAM-YYYYMMDD-XXXX'`
- `BusinessLogic.evaluarCaducidad('YYYY-MM-DD')` → `{ valida, diasRestantes, estadoSanitario, etiqueta, color }` (`color`: `'verde' | 'naranja' | 'rojo'`)
- `BusinessLogic.calcularPesosLote(bruto, merma, estadoSanitario)` → `{ valido, error, pesoBrutoKg, pesoMermaKg, pesoNetoAprovechableKg }`
- `BusinessLogic.validarYConstruirLote(datos, categoriaObj)` → `{ ok, error, lote }`
- `BusinessLogic.calcularTotalesManifiesto(lotes)` → `{ totalCajas, totalBrutoKg, totalMermaKg, totalNetoKg, porcentajeMerma, requiereFotoObligatoria, motivoFoto }`
- `BusinessLogic.validarCierreManifiesto(manifiesto, datosCierre)` → `{ ok, error, totales }`
- `DashboardHelper.calcularMetricasAcopio(manifiestos, categorias)` / `renderizarTablero(manifiestos, categorias, bitacora)`

## 6. Contrato de IDs del HTML (Módulo 1 los crea, Módulos 3 y 4 los usan)

Convención: vistas y modales se ocultan con el atributo `hidden` (mostrar = `el.hidden = false`).

| Zona | IDs |
| --- | --- |
| Header | `#estado-red`, `#badge-pendientes`, `#btn-instalar` (hidden), `#btn-guia-ios` (hidden) |
| Navegación inferior | `<button data-vista="recoleccion\|outbox\|tablero\|sistema">` |
| Vistas | `#vista-recoleccion`, `#vista-outbox`, `#vista-tablero`, `#vista-sistema` (clase `vista`) |
| Inicio de recolección | `#form-inicio`, `#sel-sucursal`, `#sel-recolector`, `#btn-iniciar-recoleccion` |
| Ubicación (RN-01) | `#panel-ubicacion`, `#txt-resultado-gps`, `#grupo-justificacion` (hidden) + `#inp-justificacion`, `#grupo-folio-proveedor` (hidden) + `#inp-folio-proveedor` |
| Captura de lote | `#form-lote`, `#sel-categoria`, `#inp-descripcion`, `#inp-cajas`, `#inp-peso-bruto`, `#inp-peso-merma`, `#inp-caducidad` (`type="date"`), `#grupo-cadena-frio` (hidden) + `#chk-cadena-frio`, `#semaforo-lote`, `#txt-peso-neto`, `#btn-agregar-lote` |
| Borrador | `#panel-borrador`, `#txt-folio-actual`, `#lista-lotes`, `#resumen-manifiesto`, `#inp-observaciones`, `#aviso-foto-obligatoria`, `#btn-tomar-foto`, `#preview-foto` (`<img>`), `#btn-cerrar-manifiesto` ("Cerrar y Firmar Manifiesto"), `#btn-descartar-borrador` |
| Outbox | `#lista-outbox` |
| Tablero | `#kpi-bruto`, `#kpi-neto`, `#kpi-merma`, `#kpi-aprovechamiento`, `#kpi-despensas`, `#tablero-categorias`, `#lista-urgentes`, `#lista-bitacora` |
| Sistema | `#info-sw`, `#info-almacenamiento`, `#info-db`, `#info-plataforma` |
| Modal GPS | `#modal-prepermiso-gps`, `#btn-gps-permitir`, `#btn-gps-cancelar` |
| Modal cámara (pre-permiso) | `#modal-prepermiso-camara`, `#btn-camara-permitir`, `#btn-camara-cancelar` |
| Modal cámara (visor) | `#modal-camara`, `<video id="video-camara" autoplay playsinline muted>`, `<canvas id="canvas-captura" hidden>`, `#btn-capturar`, `#btn-cerrar-camara`, `<input type="file" id="inp-foto-fallback" accept="image/*" capture="environment" hidden>` |
| Guía iOS | `#modal-guia-ios`, `#btn-cerrar-guia-ios` |
| Avisos | `#toast` |

**Estado inicial:** visibles solo `#vista-recoleccion` y `#form-inicio`. Empiezan con `hidden`: las otras 3 vistas, `#panel-ubicacion`, `#form-lote`, `#panel-borrador`, `#grupo-*`, `#aviso-foto-obligatoria`, `#preview-foto`, botones de instalación, modales y `#toast`. La pestaña activa de la navegación lleva `aria-current="page"`.

Clases CSS listas para usar (Módulo 1 las define; NO crees estilos nuevos en JS):
- Semáforo: `.semaforo` + `.semaforo-verde` | `.semaforo-naranja` | `.semaforo-rojo`
- Estatus de manifiesto: `.chip` + `.chip-en_carga` | `.chip-pendiente` | `.chip-sincronizado`
- Listas: `<li class="lote">` o `<li class="item-lista">`; lista vacía: `<li class="vacio">`
- Barras del tablero: `<div class="barra"><div class="barra-relleno" style="width:40%"></div></div>`
- Toast: `#toast` + `.toast-ok` | `.toast-error`. Botones: `.btn` + `.btn-primario` | `.btn-secundario` | `.btn-peligro` | `.btn-chico`
