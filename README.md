# BancoAlimentos Morelos – Plataforma PWA de Trazabilidad de Recolección Perecedera y Control de Mermas

**Asignatura:** Desarrollo de Aplicaciones Web Progresivas (PWA)  
**Modalidad:** Equipo de 4 Integrantes (Desarrollo Integral Offline-First)

**Despliegue en vivo (GitHub Pages):** https://jassiel75.github.io/BancoAlimentos/

---

## Restricciones Arquitectónicas No Negociables

1. **100% JavaScript Vanilla:** Prohibido usar frameworks (React, Angular, Vue) y librerías externas para PWA o base de datos (`Workbox`, `Dexie`, `PouchDB`, `idb`).
2. **Cero `async / await`:** Toda la asincronía debe construirse con `new Promise()`, `.then()`, `.catch()` y `Promise.all()`.
3. **Producción en GitHub Pages:** Despliegue bajo HTTPS con rutas relativas (`./`), verificable en computadora y dispositivos móviles (Android e iOS).

---

## Estructura del Repositorio y División en 4 Módulos

```text
BancoAlimentos/
├── index.html                  # [Módulo 1] App Shell mobile-first de alto contraste
├── manifest.json               # [Módulo 1] Manifiesto PWA (rutas ./ e iconos 192/512)
├── sw.js                       # [Módulo 1] Cache API (TTL/FIFO) + [Módulo 3] Background Sync
├── css/
│   └── styles.css              # [Módulo 1] Estilos de alto contraste para andenes
├── icons/                      # [Módulo 1] icon-192.png, icon-512.png, apple-touch-icon.png
├── data/                       # Catálogos base JSON compartidos
│   ├── cadenas.json
│   ├── categorias.json
│   ├── recolectores.json
│   └── manifiestos-historial.json
└── js/
    ├── config.js               # Constantes y contratos compartidos (DB, URLs, reglas)
    ├── install-helper.js       # [Módulo 1] beforeinstallprompt, guía iOS y registro SW
    ├── db-helper.js            # [Módulo 2] IndexedDB Multi-Store y patrón Outbox
    ├── outbox-view.js          # [Módulo 2] Vista de Manifiestos (estados del Outbox en pantalla)
    ├── geo-helper.js           # [Módulo 3] GPS ético (Pre-Permiso + RN-01 + Plan B)
    ├── camera-helper.js        # [Módulo 3] Cámara ética + compresión <canvas> (RN-06)
    ├── sync-helper.js          # [Módulo 3] Background Sync + respaldo online Safari/iOS
    ├── business-logic.js       # [Módulo 4] Reglas de negocio obligatorias (RN-01..RN-07)
    ├── dashboard-helper.js     # [Módulo 4] Tablero de Acopio y distribución comunitaria
    └── app.js                  # [Módulo 4] Orquestador de vistas e integración
```

### Responsabilidades por Integrante

| Integrante | Módulo | Archivos Asignados |
| --- | --- | --- |
| **Integrante 1** (@Jassiel75) | Arquitectura Base, Cache API e Instalabilidad | `index.html`, `css/styles.css`, `manifest.json`, `icons/`, `js/install-helper.js`, `sw.js` (Caché) |
| **Integrante 2** (@Aldahir9812) | Motor de Persistencia (`IndexedDB` + Outbox Multi-Store) | `js/db-helper.js`, `js/outbox-view.js`, documentación de stores en `README.md` |
| **Integrante 3** (@IgnacioValera) | Sincronización en Segundo Plano y Módulos de Hardware | `js/geo-helper.js`, `js/camera-helper.js`, `js/sync-helper.js`, `sw.js` (Background Sync) |
| **Integrante 4** (@jozefRS) | Lógica de Negocio, Clasificador de Perecederos y Tablero | `js/business-logic.js`, `js/dashboard-helper.js`, `js/app.js` |

---

## Flujo de Trabajo Colaborativo (Issues, Ramas y Pull Requests)

> **Antes de programar (y antes de pedirle algo a tu IA) lee [`AGENTS.md`](./AGENTS.md):** reglas, dueños de archivos, modelo de datos, firmas de funciones e IDs del HTML. Es el contrato entre los 4 módulos.

1. Acepta la invitación de colaborador al repositorio y revisa tu **Issue asignado** en la pestaña **Issues**.
2. Crea tu rama vinculada al Issue (ej. `feat/mod1-app-shell`, `feat/mod2-indexeddb`, `feat/mod3-sync-hardware`, `feat/mod4-reglas-tablero`).
3. Desarrolla respetando los contratos de `AGENTS.md` y `js/config.js` y las restricciones (Vanilla JS, **cero `async/await`**, rutas `./`).
4. Realiza commits descriptivos en tu rama y abre un **Pull Request** hacia `main` referenciando tu Issue (`Closes #N`).

---

## Backend simulado (API REST)

- **Lectura:** los catálogos (`data/cadenas.json`, `data/categorias.json`, `data/recolectores.json`) y el historial consolidado (`data/manifiestos-historial.json`) se sirven como JSON estáticos desde GitHub Pages.
- **Envío:** cada manifiesto pendiente se manda con `POST` a `https://jsonplaceholder.typicode.com/posts` (`BAM_CONFIG.URLS.SYNC_ENDPOINT`); con respuesta `2xx` se marca como `sincronizado`.
- **Base de datos:** IndexedDB en el propio dispositivo (ver abajo). No hay login: el recolector se elige del catálogo `Recolectores` y queda registrado en cada manifiesto.

---

## Esquema de Object Stores (IndexedDB) — Módulo 2

`BancoAlimentosMorelosDB` (versión 1) se abre desde la página y el service worker con la misma configuración.

| Object store | Clave primaria | Índices |
| --- | --- | --- |
| `cadenas_tiendas` | `idSucursal` | `nombreCadena` |
| `categorias_alimento` | `idCategoria` | `nombreCategoria` |
| `outbox_donaciones` | `folioDonacion` | `estatusSync`, `idSucursal` |
| `bitacora_acopio` | `idRegistro` (autoincremental) | `folioDonacion` |

```text
en_carga ── cierre del manifiesto ──▶ pendiente ── confirmación de envío ──▶ sincronizado
```

- **En carga.** Se guarda el borrador local y se pueden agregar o eliminar lotes.
- **Pendiente.** El cierre congela el manifiesto y lo deja en la cola de envío.
- **Sincronizado.** El manifiesto queda inmutable. La confirmación de envío y su entrada en bitácora se guardan en una sola transacción. Si se repite la confirmación, se devuelve `{ actualizado: false }` y se conserva la entrada original.

Las escrituras se confirman cuando termina la transacción. La importación de historial remoto inserta únicamente folios nuevos y conserva los manifiestos locales.

---

## Estrategias de Caché (`sw.js`) — Módulo 1

| Recurso | Caché | Estrategia | Detalle |
| --- | --- | --- | --- |
| App Shell: `index.html`, `css/`, `icons/`, los 10 `js/`, `manifest.json` | `bam-shell-vN` | **Cache First** | Precacheado en `install` (con `cache: 'reload'` para no copiar versiones viejas de la caché HTTP). Una navegación sin red ni copia devuelve `index.html`. |
| `data/cadenas.json`, `data/categorias.json`, `data/recolectores.json` | `bam-catalogos-vN` | **Cache First con TTL 24h** | Cada copia se guarda con la cabecera propia **`x-sw-timestamp`** (`Date.now()`). Si `Date.now() - x-sw-timestamp > 24h` se pide a la red; si no hay red se entrega la copia vieja. También se precachean en `install`. |
| `data/manifiestos*` (historial consolidado) | `bam-manifiestos-vN` | **Network First + fallback** | Siempre intenta la red primero (dato fresco para coordinación). Si falla, entrega la última copia; si no hay copia, responde JSON vacío con `503`. Se guarda una primera copia en `install` para que funcione en Modo Avión desde la primera apertura. |
| `POST` de sincronización y otros orígenes | — | Sin intervenir | El SW no toca peticiones que no son `GET` ni de otro dominio. |

**Gestión de cuota con expulsión FIFO:** después de cada respuesta guardada en `bam-manifiestos-vN`, `limitarCacheFIFO()` revisa `cache.keys()` (que vienen en orden de inserción; un `cache.put` sobre una URL existente la mueve al final) y borra las más antiguas hasta dejar **30** (`BAM_CONFIG.RULES.MAX_MANIFIESTOS_CACHE`). El uso real de almacenamiento se consulta con `navigator.storage.estimate()` (`InstallHelper.obtenerUsoAlmacenamiento()`).

**Ciclo de vida:** `install` → precache (App Shell, catálogos e historial) + `skipWaiting()`; `activate` → borra las cachés `bam-*` que no sean de la versión actual + `clients.claim()`.

> **Al subir cambios a GitHub Pages hay que incrementar `VERSION_CACHE` en `sw.js`**; si no, los teléfonos siguen mostrando la versión cacheada. En la compu, durante el desarrollo: DevTools → Application → Service Workers → marcar *Update on reload*.

---

## Protocolo de Background Sync, Pre-Permisos y prevención de condiciones de carrera (Módulo 3)

### Pre-Permisos (GPS y cámara)

Ningún permiso de hardware se solicita al cargar la app. `GeoHelper` y `CameraHelper` muestran primero una tarjeta de **Pre-Permiso** (`#modal-prepermiso-gps` / `#modal-prepermiso-camara`):

1. **Aceptar** → recién ahí se llama a `navigator.geolocation.getCurrentPosition()` o `navigator.mediaDevices.getUserMedia()`.
2. **Cancelar** → no se invoca la API sensible; GPS activa el Plan B y cámara rechaza con `Error('CANCELADO')`.
3. Los listeners se eliminan y el modal se oculta al terminar, así que no se acumulan listeners duplicados.

**RN-01 (andén):** con `enableHighAccuracy: true`, `timeout: 10000` y `maximumAge: 0`, se calcula Haversine (radio 6 371 000 m) contra `latitudAnden` / `longitudAnden` de la sucursal.

| Resultado | Condición | Efecto en el manifiesto |
| --- | --- | --- |
| `en_anden` | `accuracy ≤ 50 m` y `distancia ≤ 150 m` | Coordenadas guardadas; no pide nada extra |
| `fuera_rango` | `accuracy ≤ 50 m` y `distancia > 150 m` | `requiereJustificacion: true` |
| `manual_anden` (Plan B) | timeout, error, permiso negado, cancelación, sin `navigator.geolocation` o `accuracy > 50 m` | `requiereFolioProveedor: true`; se guarda `coordenadasAnden: { lat: null, lng: null, precisionMetros: null }` y `distanciaMetros: null` |

`validarPresenciaEnAnden()` **siempre resuelve**: el Plan B evita que el recolector se quede colgado en un andén subterráneo sin señal.

**RN-05 / RN-06 (cámara):** el `<video>` usa `autoplay playsinline muted` para iOS; al capturar se dibuja el frame en `#canvas-captura`, se llama a `detenerCamara()` de inmediato (`track.stop()` en todos los tracks y `srcObject = null`) y la imagen se reescala en `<canvas>` a **≤ 800 px** de ancho, JPEG calidad **0.7** (`data:image/jpeg;base64,...`). Si no hay `getUserMedia` o el navegador niega el permiso, se usa `#inp-foto-fallback` con el mismo helper de compresión.

### Cola de sincronización e idempotencia

`SyncHelper.procesarOutbox(origen)` es la **única** función que envía. Lee `DBHelper.obtenerPendientesOutbox()`, hace un `POST` por manifiesto a `BAM_CONFIG.URLS.SYNC_ENDPOINT` con `Promise.all` y, si `res.ok`, llama a `DBHelper.marcarManifiestoSincronizado(folio, { origen, respuestaServidor })`. Esa marca es **idempotente**: un reintento sobre el mismo folio devuelve `{ actualizado: false }` y no duplica la bitácora. Devuelve `{ sincronizados: [folios], fallidos: [folios] }`.

### Condiciones de carrera

Se evitan con tres mecanismos:

1. **Cerrojo (`sincronizando`):** si `sync` y `online` llegan al mismo tiempo, el segundo recibe la *misma* Promise; no hay dos envíos paralelos.
2. **Registro condicional de `online`:** `inicializarSync()` solo escucha `online` cuando **no** existe `SyncManager` (Safari/iOS). Con Background Sync disponible, el navegador dispara `sync` y no se registra `online`, eliminando la carrera.
3. **Marcado idempotente:** aunque se repita un evento, el manifiesto ya `sincronizado` no se reenvía ni se vuelve a escribir en bitácora.

El service worker escucha `event.tag === BAM_CONFIG.SYNC_TAG` y usa `event.waitUntil(...)`. Si `fallidos` no está vacío, **rechaza** la Promise para que el navegador reintente más tarde. Notifica a las pestañas abiertas con `clients.matchAll({ includeUncontrolled: true, type: 'window' })` + `client.postMessage()`:

```js
{ tipo: 'SYNC_COMPLETE', origen: 'sync', sincronizados: ['BAM-...'], fallidos: [] }
{ tipo: 'SYNC_ERROR',    origen: 'sync', error: 'mensaje' }
```

`app.js` se suscribe con `SyncHelper.suscribirEventosSync(cb)` y refresca el outbox al recibir `SYNC_COMPLETE`.

> **Importante:** `sync-helper.js` se importa dentro de `sw.js` con `importScripts()`. Por eso no usa `window`/`document` en el nivel superior y conserva `})(self);`.

---

## Reglas Sanitarias (RN-01 a RN-07) y Tablero de Acopio — Módulo 4

`js/business-logic.js` concentra las reglas puras (sin DOM ni IndexedDB, probables en consola); `js/dashboard-helper.js` calcula y pinta el tablero; `js/app.js` orquesta los 4 módulos.

### Las 7 reglas

| Regla | Qué hace |
| --- | --- |
| **RN-01 — Validación de ubicación** | Al iniciar la recolección, `GeoHelper.validarPresenciaEnAnden()` clasifica la llegada: `en_anden` (accuracy ≤ 50 m y distancia ≤ 150 m), `fuera_rango` (distancia > 150 m, exige justificación) o `manual_anden` (Plan B: sin GPS o sin permiso, exige folio de acceso de proveedores). Al cerrar, el manifiesto sin su justificación o folio no se cierra. |
| **RN-02 — Semáforo sanitario** | `evaluarCaducidad('YYYY-MM-DD')` compara solo fechas a medianoche local (nunca `new Date('2026-12-08')`, que es UTC): `< 0` días → `merma_descarte` (rojo), `0–2` días → `consumo_inmediato` (naranja), `≥ 3` días → `apto` (verde). |
| **RN-03 — Pesos del lote** | `neto = bruto − merma`. Se bloquea `bruto ≤ 0`, `merma < 0` o `merma > bruto`. Un lote descartado se registra con `neto = 0`: no suma al aprovechable. |
| **RN-04 — Cadena de frío** | Si la categoría tiene `requiereRefrigeracion: true` (lácteos y cárnicos), el recolector debe confirmar la temperatura de transporte; sin esa palomita el lote no se guarda. |
| **RN-05 — Foto obligatoria** | La evidencia fotográfica es obligatoria si la merma supera el 15% del peso bruto (`BAM_CONFIG.RULES.MERMA_FOTO_THRESHOLD_RATIO`) o si la donación es de 0 kg. |
| **RN-06 — Formato de la evidencia** | Antes de encolar, la foto debe ser `data:image/jpeg` (la cámara comprime a ≤ 800 px, calidad 0.7). |
| **RN-07 — Estados del manifiesto** | `en_carga → pendiente → sincronizado`. Solo un manifiesto `en_carga` se puede editar o cerrar; uno `sincronizado` es inmutable. El cierre se valida en orden RN-07 → RN-01 → RN-05 → RN-06. |

### Tablero de Acopio

`DashboardHelper.calcularMetricasAcopio(manifiestos, categorias)` solo cuenta manifiestos `pendiente` y `sincronizado` (un borrador `en_carga` todavía no es acopio) y devuelve kg brutos, netos y merma, `% aprovechamiento = neto / bruto × 100`, kg netos y despensas por categoría (`Math.floor(neto / kgPorDespensa)`) y `lotesUrgentes` (lotes en `consumo_inmediato`, 0–2 días).

**Despensas equitativas:** `despensasTotales` es el **mínimo** de despensas entre las categorías con producto. Una despensa lleva una parte de cada categoría, así que la categoría más escasa limita cuántas despensas completas se arman (ej.: 30 de lácteos, 28 de frutas, 31 de abarrotes y 15 de panadería → 15 despensas).

`renderizarTablero(...)` llena los KPIs (`#kpi-bruto`, `#kpi-neto`, `#kpi-merma`, `#kpi-aprovechamiento`, `#kpi-despensas`), las barras por categoría (`#tablero-categorias`, con `<div class="barra">` y `width:%`), los urgentes (`#lista-urgentes`) y la bitácora de auditoría (`#lista-bitacora`, más reciente primero). Todo se construye con `textContent`, sin `innerHTML` con datos del usuario.

### Integración (`app.js`)

Al cargar (`DOMContentLoaded`): registra el Service Worker, la instalabilidad y el indicador de red, suscribe los eventos de sync, envía los manifiestos pendientes si hay red (respaldo para iOS, donde no existe Background Sync) y carga catálogos (`Promise.all` + respaldo a IndexedDB; los recolectores vienen de la Cache API) e historial remoto. Si existe un manifiesto `en_carga`, lo reanuda (el brigadista pudo cerrar la app a media carga). El flujo es: iniciar recolección → validar GPS en andén → crear manifiesto → agregar lotes (con vista previa de semáforo y neto) → foto → cerrar → `SyncHelper.programarSincronizacion()`. GPS y cámara nunca se piden al cargar: solo aparece su tarjeta de Pre-Permiso cuando el usuario inicia la recolección o toma la foto. La navegación por `data-vista` refresca el Outbox (`OutboxView.refrescar()`), el Tablero y la vista Sistema al entrar a cada sección.

---

## Instalabilidad

- **Android / Chrome:** se captura `beforeinstallprompt`, se guarda el evento y se muestra el botón **Instalar** (`#btn-instalar`).
- **iOS / Safari:** no existe ese evento; se detecta iPhone/iPad (incluido iPadOS que se reporta como `MacIntel` con pantalla táctil) y se muestra una guía visual: *Compartir → Agregar a inicio*. Se incluyen `apple-touch-icon` (180×180) y las metas `apple-mobile-web-app-*`.
- Si la app ya corre en modo `standalone`, no se ofrece instalar.
- `manifest.json`: `display: standalone`, `start_url: ./index.html`, `scope: ./`, iconos PNG exactos de 192×192 y 512×512 (`any` y `maskable`).

