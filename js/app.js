/**
 * ============================================================================
 * Orquestador Principal de la Aplicación (app.js) - Módulo 4 / Integración
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await (solo Promises).
 *
 * - Al arrancar: registra el Service Worker, la instalabilidad, el indicador
 *   de red y la sincronización. NUNCA pide GPS ni cámara al cargar la página
 *   (esos permisos solo se piden desde su tarjeta de Pre-Permiso, al iniciar
 *   la recolección o al tomar la foto).
 * - Las funciones de otros módulos pueden rechazar con "TODO" mientras no
 *   estén terminadas: cada llamada lleva su .catch() que muestra el error
 *   en #toast, para que la app nunca se quede colgada en silencio.
 * - Un manifiesto 'sincronizado' es inmutable: DBHelper rechaza editarlo y
 *   esta app solo edita el manifiesto 'en_carga' actual.
 */
(function (global) {
  'use strict';

  var ETIQUETAS_ESTADO = {
    apto: 'Apto',
    consumo_inmediato: 'Consumo inmediato',
    merma_descarte: 'Descartar'
  };

  var COLORES_ESTADO = {
    apto: 'verde',
    consumo_inmediato: 'naranja',
    merma_descarte: 'rojo'
  };

  var catalogos = { cadenas: [], categorias: [], recolectores: [] };
  var manifiestoActual = null;
  var fotoActual = '';
  var registroSW = null;
  var temporizadorToast = null;

  /* ---------------------------- Utilidades ---------------------------- */

  function $(id) {
    return document.getElementById(id);
  }

  function mostrar(elemento, visible) {
    if (elemento) {
      elemento.hidden = !visible;
    }
  }

  function mensajeError(error) {
    if (error && error.message) {
      return error.message;
    }
    return String(error);
  }

  function mostrarToast(mensaje, tipo) {
    var toast = $('toast');
    if (!toast) {
      return;
    }
    if (temporizadorToast) {
      clearTimeout(temporizadorToast);
      temporizadorToast = null;
    }
    toast.textContent = mensaje;
    toast.className = 'toast' + (tipo === 'ok' ? ' toast-ok' : tipo === 'error' ? ' toast-error' : '');
    toast.hidden = false;
    temporizadorToast = setTimeout(function () {
      toast.hidden = true;
      temporizadorToast = null;
    }, 4000);
  }

  /* ---------------------------- Vistas ---------------------------- */

  function mostrarVista(nombre) {
    var vistas = document.querySelectorAll('.vista');
    var i;
    for (i = 0; i < vistas.length; i++) {
      vistas[i].hidden = true;
    }
    var destino = $('vista-' + nombre);
    mostrar(destino, true);
    var botones = document.querySelectorAll('[data-vista]');
    for (i = 0; i < botones.length; i++) {
      if (botones[i].getAttribute('data-vista') === nombre) {
        botones[i].setAttribute('aria-current', 'page');
      } else {
        botones[i].removeAttribute('aria-current');
      }
    }
    if (nombre === 'tablero') {
      refrescarTablero();
    } else if (nombre === 'outbox') {
      refrescarOutbox();
    } else if (nombre === 'sistema') {
      refrescarSistema();
    }
  }

  function conectarNavegacion() {
    var botones = document.querySelectorAll('[data-vista]');
    var i;
    for (i = 0; i < botones.length; i++) {
      botones[i].addEventListener('click', function (evento) {
        mostrarVista(evento.currentTarget.getAttribute('data-vista'));
      });
    }
  }

  /* ---------------------------- Catálogos ---------------------------- */

  function llenarSelect(select, items, textoOpcion, textoVacio) {
    if (!select) {
      return;
    }
    select.replaceChildren();
    var vacio = document.createElement('option');
    vacio.value = '';
    vacio.textContent = textoVacio;
    select.appendChild(vacio);
    items.forEach(function (item) {
      var opcion = document.createElement('option');
      opcion.value = item.valor;
      opcion.textContent = textoOpcion(item);
      select.appendChild(opcion);
    });
  }

  function llenarSelects() {
    llenarSelect($('sel-sucursal'), catalogos.cadenas.map(function (cadena) {
      return {
        valor: cadena.idSucursal,
        texto: cadena.nombreCadena + ' — ' + cadena.sucursal
      };
    }), function (item) {
      return item.texto;
    }, 'Selecciona la sucursal…');
    llenarSelect($('sel-recolector'), catalogos.recolectores.map(function (recolector) {
      return { valor: recolector.idRecolector, texto: recolector.nombreCompleto };
    }), function (item) {
      return item.texto;
    }, 'Selecciona el recolector…');
    llenarSelect($('sel-categoria'), catalogos.categorias.map(function (categoria) {
      return { valor: categoria.idCategoria, texto: categoria.etiqueta };
    }), function (item) {
      return item.texto;
    }, 'Selecciona la categoría…');
  }

  function fetchJSON(url) {
    return fetch(url).then(function (respuesta) {
      if (!respuesta.ok) {
        throw new Error('HTTP ' + respuesta.status + ' en ' + url);
      }
      return respuesta.json();
    });
  }

  function guardarCatalogos(cadenas, categorias, recolectores) {
    // Los recolectores NO van en IndexedDB: el esquema solo tiene 4 stores
    // (ver BAM_CONFIG.DB.STORES); se sirven desde recolectores.json en caché.
    return Promise.all([
      global.DBHelper.guardarCatalogoMasivo(global.DBHelper.STORES.CADENAS, cadenas),
      global.DBHelper.guardarCatalogoMasivo(global.DBHelper.STORES.CATEGORIAS, categorias)
    ]).then(function () {
      catalogos.cadenas = cadenas;
      catalogos.categorias = categorias;
      catalogos.recolectores = recolectores;
      llenarSelects();
    });
  }

  function cargarCatalogosDesdeDB() {
    return Promise.all([
      global.DBHelper.obtenerTodos(global.DBHelper.STORES.CADENAS),
      global.DBHelper.obtenerTodos(global.DBHelper.STORES.CATEGORIAS),
      // Recolectores desde JSON (no existe store en IndexedDB): sin red
      // también funciona porque el Service Worker lo tiene en caché.
      fetchJSON(global.BAM_CONFIG.URLS.RECOLECTORES).then(function (j) { return j.recolectores || []; })
    ]).then(function (resultados) {
      if (resultados[0].length === 0 && resultados[1].length === 0 && resultados[2].length === 0) {
        throw new Error('Catálogos vacíos');
      }
      catalogos.cadenas = resultados[0];
      catalogos.categorias = resultados[1];
      catalogos.recolectores = resultados[2];
      llenarSelects();
    });
  }

  function cargarCatalogos() {
    return Promise.all([
      fetchJSON(global.BAM_CONFIG.URLS.CADENAS),
      fetchJSON(global.BAM_CONFIG.URLS.CATEGORIAS),
      fetchJSON(global.BAM_CONFIG.URLS.RECOLECTORES)
    ]).then(function (resultados) {
      return guardarCatalogos(
        resultados[0].cadenas || [],
        resultados[1].categorias || [],
        resultados[2].recolectores || []
      );
    }).catch(function () {
      // Sin red (Modo Avión): los catálogos ya guardados en IndexedDB.
      return cargarCatalogosDesdeDB().catch(function (error) {
        mostrarToast('No se pudieron cargar los catálogos: ' + mensajeError(error), 'error');
      });
    });
  }

  /* ---------------------------- Historial remoto ---------------------------- */

  function cargarHistorial() {
    return fetchJSON(global.BAM_CONFIG.URLS.MANIFIESTOS_HISTORIAL)
      .then(function (datos) {
        return global.DBHelper.fusionarHistorialRemoto(datos.manifiestos || []);
      })
      .then(function (insertados) {
        console.info('[BancoAlimentos] Historial remoto: ' + insertados + ' manifiesto(s) nuevo(s).');
      })
      .catch(function (error) {
        // Sin red no hay historial fresco; el outbox local sigue funcionando.
        console.warn('[BancoAlimentos] No se pudo cargar el historial remoto:', mensajeError(error));
      });
  }

  /* ---------------------------- Outbox, Tablero y Sistema ---------------------------- */

  function refrescarOutbox() {
    return global.OutboxView.refrescar().catch(function (error) {
      mostrarToast('No se pudo leer el Outbox: ' + mensajeError(error), 'error');
    });
  }

  function refrescarTablero() {
    return Promise.all([
      global.DBHelper.obtenerTodos(global.DBHelper.STORES.OUTBOX),
      global.DBHelper.obtenerTodos(global.DBHelper.STORES.CATEGORIAS),
      global.DBHelper.obtenerTodos(global.DBHelper.STORES.BITACORA)
    ]).then(function (resultados) {
      global.DashboardHelper.renderizarTablero(resultados[0], resultados[1], resultados[2]);
    }).catch(function (error) {
      mostrarToast('No se pudo cargar el tablero: ' + mensajeError(error), 'error');
    });
  }

  function refrescarSistema() {
    var infoSW = $('info-sw');
    if (infoSW) {
      infoSW.textContent = registroSW
        ? 'Registrado (' + registroSW.scope + ')'
        : 'No registrado';
    }
    var infoPlataforma = $('info-plataforma');
    if (infoPlataforma) {
      var plataforma = global.InstallHelper.esIOS() ? 'iOS / Safari' : 'Android / Chrome u otro navegador';
      if (global.InstallHelper.estaEnModoStandalone()) {
        plataforma += ' · instalada';
      }
      infoPlataforma.textContent = plataforma;
    }
    global.InstallHelper.obtenerUsoAlmacenamiento().then(function (uso) {
      var info = $('info-almacenamiento');
      if (info) {
        info.textContent = uso.cuotaMB > 0
          ? uso.usadoMB.toFixed(2) + ' MB de ' + uso.cuotaMB.toFixed(2) + ' MB (' + uso.porcentaje + '%)'
          : 'No disponible en este navegador';
      }
    }).catch(function () {
      var info = $('info-almacenamiento');
      if (info) {
        info.textContent = 'No disponible en este navegador';
      }
    });
    global.DBHelper.obtenerEstadisticasDB().then(function (estadisticas) {
      var info = $('info-db');
      if (info) {
        info.textContent = 'Cadenas: ' + estadisticas.cadenas + ' · Categorías: ' + estadisticas.categorias +
          ' · En carga: ' + estadisticas.enCarga + ' · Pendientes: ' + estadisticas.pendientes +
          ' · Sincronizados: ' + estadisticas.sincronizados + ' · Bitácora: ' + estadisticas.bitacora;
      }
    }).catch(function (error) {
      var info = $('info-db');
      if (info) {
        info.textContent = 'No se pudo leer la base de datos: ' + mensajeError(error);
      }
    });
  }

  function refrescarUI(mensaje) {
    if (!mensaje) {
      return;
    }
    if (mensaje.tipo === 'SYNC_COMPLETE') {
      refrescarOutbox();
      refrescarTablero();
      var texto = 'Sincronización completa: ' + mensaje.sincronizados.length + ' manifiesto(s) enviado(s).';
      if (mensaje.fallidos && mensaje.fallidos.length > 0) {
        texto += ' ' + mensaje.fallidos.length + ' fallido(s), se reintentará.';
      }
      mostrarToast(texto, 'ok');
    } else if (mensaje.tipo === 'SYNC_ERROR') {
      mostrarToast('Error de sincronización: ' + (mensaje.error || 'desconocido'), 'error');
    }
  }

  /* ---------------------------- Borrador (manifiesto en carga) ---------------------------- */

  function actualizarResumenBorrador() {
    if (!manifiestoActual) {
      return;
    }
    var folio = $('txt-folio-actual');
    if (folio) {
      folio.textContent = manifiestoActual.folioDonacion;
    }

    var lista = $('lista-lotes');
    if (lista) {
      lista.replaceChildren();
      var lotes = manifiestoActual.lotes || [];
      if (lotes.length === 0) {
        var vacio = document.createElement('li');
        vacio.className = 'vacio';
        vacio.textContent = 'Aún no hay lotes en este manifiesto.';
        lista.appendChild(vacio);
      } else {
        lotes.forEach(function (lote) {
          var item = document.createElement('li');
          item.className = 'lote';
          item.textContent = lote.descripcionProducto + ' · ' + lote.cantidadCajas + ' cajas · ' +
            global.BusinessLogic.redondear2(lote.pesoBrutoKg).toFixed(2) + ' kg brutos · neto ' +
            global.BusinessLogic.redondear2(lote.pesoNetoAprovechableKg).toFixed(2) + ' kg';
          var semaforo = document.createElement('span');
          semaforo.className = 'semaforo semaforo-' + (COLORES_ESTADO[lote.estadoSanitario] || 'rojo');
          semaforo.textContent = ETIQUETAS_ESTADO[lote.estadoSanitario] || lote.estadoSanitario;
          item.appendChild(document.createTextNode(' '));
          item.appendChild(semaforo);
          lista.appendChild(item);
        });
      }
    }

    var totales = global.BusinessLogic.calcularTotalesManifiesto(manifiestoActual.lotes || []);
    var resumen = $('resumen-manifiesto');
    if (resumen) {
      resumen.textContent = (manifiestoActual.lotes || []).length + ' lote(s) · ' +
        totales.totalBrutoKg.toFixed(2) + ' kg brutos · ' +
        totales.totalNetoKg.toFixed(2) + ' kg netos · merma ' +
        totales.porcentajeMerma.toFixed(1) + '%';
    }
    var aviso = $('aviso-foto-obligatoria');
    if (aviso) {
      if (totales.requiereFotoObligatoria) {
        aviso.textContent = 'Foto obligatoria: ' + totales.motivoFoto;
        aviso.hidden = false;
      } else {
        aviso.hidden = true;
      }
    }
    var preview = $('preview-foto');
    if (preview) {
      if (fotoActual) {
        preview.src = fotoActual;
        preview.hidden = false;
      } else {
        preview.hidden = true;
      }
    }
  }

  function mostrarPanelesBorrador() {
    mostrar($('form-inicio'), false);
    mostrar($('panel-ubicacion'), true);
    mostrar($('form-lote'), true);
    mostrar($('panel-borrador'), true);
  }

  function limpiarFormularioLote() {
    var descripcion = $('inp-descripcion');
    if (descripcion) {
      descripcion.value = '';
    }
    var cajas = $('inp-cajas');
    if (cajas) {
      cajas.value = '';
    }
    var caducidad = $('inp-caducidad');
    if (caducidad) {
      caducidad.value = '';
    }
    var bruto = $('inp-peso-bruto');
    if (bruto) {
      bruto.value = '';
    }
    var merma = $('inp-peso-merma');
    if (merma) {
      merma.value = '0';
    }
    var chk = $('chk-cadena-frio');
    if (chk) {
      chk.checked = false;
    }
    mostrar($('grupo-cadena-frio'), false);
    actualizarPreviewLote();
  }

  function resetRecoleccion() {
    manifiestoActual = null;
    fotoActual = '';
    mostrar($('form-inicio'), true);
    mostrar($('panel-ubicacion'), false);
    mostrar($('form-lote'), false);
    mostrar($('panel-borrador'), false);
    mostrar($('grupo-justificacion'), false);
    mostrar($('grupo-folio-proveedor'), false);
    var justificacion = $('inp-justificacion');
    if (justificacion) {
      justificacion.value = '';
    }
    var folioProveedor = $('inp-folio-proveedor');
    if (folioProveedor) {
      folioProveedor.value = '';
    }
    var observaciones = $('inp-observaciones');
    if (observaciones) {
      observaciones.value = '';
    }
    var folio = $('txt-folio-actual');
    if (folio) {
      folio.textContent = '';
    }
    var lista = $('lista-lotes');
    if (lista) {
      lista.replaceChildren();
    }
    var resumen = $('resumen-manifiesto');
    if (resumen) {
      resumen.textContent = '';
    }
    mostrar($('aviso-foto-obligatoria'), false);
    mostrar($('preview-foto'), false);
    limpiarFormularioLote();
    var btn = $('btn-iniciar-recoleccion');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Llegué al andén: iniciar';
    }
  }

  function reanudarBorrador() {
    return global.DBHelper.obtenerPorIndice(global.DBHelper.STORES.OUTBOX, 'estatusSync', 'en_carga')
      .then(function (borradores) {
        if (!borradores || borradores.length === 0) {
          return;
        }
        borradores.sort(function (a, b) {
          return Date.parse(b.timestampLlegada || '') - Date.parse(a.timestampLlegada || '');
        });
        manifiestoActual = borradores[0];
        fotoActual = manifiestoActual.evidenciaFotoBase64 || '';
        mostrarPanelesBorrador();
        var resultado = $('txt-resultado-gps');
        if (resultado) {
          var textoUbicacion = 'En andén';
          if (manifiestoActual.validacionUbicacion === 'fuera_rango') {
            textoUbicacion = 'Fuera de rango' + (manifiestoActual.distanciaMetros !== null && manifiestoActual.distanciaMetros !== undefined ? ' (' + manifiestoActual.distanciaMetros + ' m)' : '');
          } else if (manifiestoActual.validacionUbicacion === 'manual_anden') {
            textoUbicacion = 'Plan B manual (folio de proveedor)';
          }
          resultado.textContent = textoUbicacion;
        }
        mostrar($('grupo-justificacion'), manifiestoActual.validacionUbicacion === 'fuera_rango');
        mostrar($('grupo-folio-proveedor'), manifiestoActual.validacionUbicacion === 'manual_anden');
        var justificacion = $('inp-justificacion');
        if (justificacion) {
          justificacion.value = manifiestoActual.justificacionUbicacion || '';
        }
        var folioProveedor = $('inp-folio-proveedor');
        if (folioProveedor) {
          folioProveedor.value = manifiestoActual.folioAccesoProveedor || '';
        }
        var observaciones = $('inp-observaciones');
        if (observaciones) {
          observaciones.value = manifiestoActual.observacionesRecoleccion || '';
        }
        actualizarResumenBorrador();
        mostrarToast('Se reanudó el manifiesto ' + manifiestoActual.folioDonacion + '.', 'ok');
      })
      .catch(function (error) {
        mostrarToast('No se pudo reanudar el borrador: ' + mensajeError(error), 'error');
      });
  }

  /* ---------------------------- Flujo de recolección ---------------------------- */

  function buscarEnCatalogo(lista, campo, valor) {
    for (var i = 0; i < lista.length; i++) {
      if (lista[i][campo] === valor) {
        return lista[i];
      }
    }
    return null;
  }

  function iniciarRecoleccion() {
    var selSucursal = $('sel-sucursal');
    var selRecolector = $('sel-recolector');
    var btn = $('btn-iniciar-recoleccion');
    if (!selSucursal || !selRecolector) {
      return;
    }
    var idSucursal = selSucursal.value;
    var idRecolector = selRecolector.value;
    if (!idSucursal || !idRecolector) {
      mostrarToast('Selecciona la sucursal y el recolector.', 'error');
      return;
    }
    if (manifiestoActual) {
      mostrarToast('Ya tienes un manifiesto en carga: ' + manifiestoActual.folioDonacion + '.', 'error');
      return;
    }
    var sucursal = buscarEnCatalogo(catalogos.cadenas, 'idSucursal', idSucursal);
    var recolector = buscarEnCatalogo(catalogos.recolectores, 'idRecolector', idRecolector);
    if (!sucursal || !recolector) {
      mostrarToast('No se encontró la sucursal o el recolector en los catálogos.', 'error');
      return;
    }
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Validando ubicación…';
    }
    global.GeoHelper.validarPresenciaEnAnden(sucursal).then(function (resultado) {
      var manifiesto = {
        folioDonacion: global.BusinessLogic.generarFolioDonacion(),
        idSucursal: sucursal.idSucursal,
        nombreSucursal: sucursal.nombreCadena + ' — ' + sucursal.sucursal,
        idRecolector: recolector.idRecolector,
        nombreRecolector: recolector.nombreCompleto,
        timestampLlegada: new Date().toISOString(),
        timestampCierre: null,
        coordenadasAnden: resultado.coordenadasAnden || { lat: null, lng: null, precisionMetros: null },
        distanciaMetros: (resultado.distanciaMetros === undefined ? null : resultado.distanciaMetros),
        validacionUbicacion: resultado.validacionUbicacion,
        justificacionUbicacion: '',
        folioAccesoProveedor: '',
        lotes: [],
        observacionesRecoleccion: '',
        evidenciaFotoBase64: '',
        estatusSync: 'en_carga'
      };
      global.DBHelper.guardarBorradorManifiesto(manifiesto).then(function (guardado) {
        manifiestoActual = guardado;
        fotoActual = '';
        mostrarPanelesBorrador();
        var textoGPS = $('txt-resultado-gps');
        if (textoGPS) {
          textoGPS.textContent = resultado.motivo +
            (resultado.distanciaMetros !== null && resultado.distanciaMetros !== undefined
              ? ' (' + resultado.distanciaMetros + ' m)' : '');
        }
        mostrar($('grupo-justificacion'), !!resultado.requiereJustificacion);
        mostrar($('grupo-folio-proveedor'), !!resultado.requiereFolioProveedor);
        actualizarResumenBorrador();
        mostrarToast('Manifiesto ' + guardado.folioDonacion + ' iniciado.', 'ok');
      }).catch(function (error) {
        mostrarToast('No se pudo guardar el manifiesto: ' + mensajeError(error), 'error');
      }).then(function () {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Llegué al andén: iniciar';
        }
      });
    }).catch(function (error) {
      mostrarToast('No se pudo validar la ubicación: ' + mensajeError(error), 'error');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Llegué al andén: iniciar';
      }
    });
  }

  function actualizarPreviewLote() {
    var semaforo = $('semaforo-lote');
    var txtNeto = $('txt-peso-neto');
    var fecha = $('inp-caducidad');
    var bruto = $('inp-peso-bruto');
    var merma = $('inp-peso-merma');
    var estado = 'apto';
    if (semaforo) {
      if (!fecha || !fecha.value) {
        semaforo.textContent = 'Sin fecha';
        semaforo.className = 'semaforo';
      } else {
        var evaluacion = global.BusinessLogic.evaluarCaducidad(fecha.value);
        if (!evaluacion.valida) {
          semaforo.textContent = 'Fecha inválida';
          semaforo.className = 'semaforo semaforo-rojo';
        } else {
          estado = evaluacion.estadoSanitario;
          semaforo.textContent = evaluacion.etiqueta + ' (' + evaluacion.diasRestantes + (evaluacion.diasRestantes === 1 ? ' día' : ' días') + ')';
          semaforo.className = 'semaforo semaforo-' + evaluacion.color;
        }
      }
    }
    if (txtNeto) {
      if (!bruto || bruto.value === '') {
        txtNeto.textContent = '0.00 kg';
        return;
      }
      var pesos = global.BusinessLogic.calcularPesosLote(bruto.value, merma ? merma.value : 0, estado);
      txtNeto.textContent = pesos.valido
        ? pesos.pesoNetoAprovechableKg.toFixed(2) + ' kg'
        : 'Revisa los pesos';
    }
  }

  function agregarLote() {
    if (!manifiestoActual) {
      mostrarToast('Inicia primero una recolección.', 'error');
      return;
    }
    var selCategoria = $('sel-categoria');
    if (!selCategoria || !selCategoria.value) {
      mostrarToast('Selecciona la categoría del lote.', 'error');
      return;
    }
    var categoria = buscarEnCatalogo(catalogos.categorias, 'idCategoria', selCategoria.value);
    if (!categoria) {
      mostrarToast('No se encontró la categoría en el catálogo.', 'error');
      return;
    }
    var datos = {
      descripcionProducto: $('inp-descripcion') ? $('inp-descripcion').value : '',
      cantidadCajas: $('inp-cajas') ? $('inp-cajas').value : '',
      pesoBrutoKg: $('inp-peso-bruto') ? $('inp-peso-bruto').value : '',
      pesoMermaKg: $('inp-peso-merma') ? $('inp-peso-merma').value : '',
      fechaCaducidad: $('inp-caducidad') ? $('inp-caducidad').value : '',
      cadenaFrioVerificada: $('chk-cadena-frio') ? $('chk-cadena-frio').checked : false
    };
    var validacion = global.BusinessLogic.validarYConstruirLote(datos, categoria);
    if (!validacion.ok) {
      mostrarToast(validacion.error, 'error');
      return;
    }
    global.DBHelper.agregarLoteAManifiesto(manifiestoActual.folioDonacion, validacion.lote)
      .then(function (actualizado) {
        manifiestoActual = actualizado;
        actualizarResumenBorrador();
        limpiarFormularioLote();
        mostrarToast('Lote agregado al manifiesto.', 'ok');
      })
      .catch(function (error) {
        mostrarToast('No se pudo agregar el lote: ' + mensajeError(error), 'error');
      });
  }

  function tomarFoto() {
    if (!manifiestoActual) {
      mostrarToast('Inicia primero una recolección.', 'error');
      return;
    }
    global.CameraHelper.capturarEvidenciaFotografica().then(function (dataURL) {
      fotoActual = dataURL;
      manifiestoActual.evidenciaFotoBase64 = dataURL;
      // Se guarda en el borrador para que la foto no se pierda si se cierra la app.
      global.DBHelper.guardarBorradorManifiesto(manifiestoActual).then(function (guardado) {
        manifiestoActual = guardado;
      }).catch(function (error) {
        console.warn('[BancoAlimentos] No se pudo guardar la foto en el borrador:', mensajeError(error));
      });
      actualizarResumenBorrador();
      mostrarToast('Foto guardada en el manifiesto.', 'ok');
    }).catch(function (error) {
      if (error && error.message === 'CANCELADO') {
        mostrarToast('Captura de foto cancelada.', '');
      } else {
        mostrarToast('No se pudo tomar la foto: ' + mensajeError(error), 'error');
      }
    });
  }

  function cerrarManifiesto() {
    if (!manifiestoActual) {
      mostrarToast('No hay un manifiesto en carga.', 'error');
      return;
    }
    var justificacion = $('inp-justificacion');
    var folioProveedor = $('inp-folio-proveedor');
    var observaciones = $('inp-observaciones');
    manifiestoActual.justificacionUbicacion = justificacion ? justificacion.value.trim() : '';
    manifiestoActual.folioAccesoProveedor = folioProveedor ? folioProveedor.value.trim() : '';
    var datosCierre = {
      observacionesRecoleccion: observaciones ? observaciones.value.trim() : '',
      evidenciaFotoBase64: fotoActual || manifiestoActual.evidenciaFotoBase64 || '',
      timestampCierre: new Date().toISOString()
    };
    var validacion = global.BusinessLogic.validarCierreManifiesto(manifiestoActual, datosCierre);
    if (!validacion.ok) {
      mostrarToast(validacion.error, 'error');
      return;
    }
    var folio = manifiestoActual.folioDonacion;
    // Primero se guarda la justificación/folio (cerrarManifiestoEnOutbox solo
    // copia observaciones, foto y cierre); luego se cierra el manifiesto.
    global.DBHelper.guardarBorradorManifiesto(manifiestoActual)
      .then(function () {
        return global.DBHelper.cerrarManifiestoEnOutbox(folio, datosCierre);
      })
      .then(function () {
        mostrarToast('Manifiesto ' + folio + ' cerrado y en cola de envío.', 'ok');
        resetRecoleccion();
        refrescarOutbox();
        global.SyncHelper.programarSincronizacion().catch(function (error) {
          mostrarToast('No se pudo programar la sincronización: ' + mensajeError(error), 'error');
        });
      })
      .catch(function (error) {
        mostrarToast('No se pudo cerrar el manifiesto: ' + mensajeError(error), 'error');
      });
  }

  function descartarBorrador() {
    if (!manifiestoActual) {
      return;
    }
    var folio = manifiestoActual.folioDonacion;
    resetRecoleccion();
    // No existe una función para borrar un manifiesto en DBHelper (Módulo 2):
    // el borrador sigue guardado y se reanudará al abrir la app.
    mostrarToast('Borrador ' + folio + ' oculto. Sigue guardado en el dispositivo y se reanudará al abrir la app.', '');
  }

  function conectarEventos() {
    var btnIniciar = $('btn-iniciar-recoleccion');
    if (btnIniciar) {
      btnIniciar.addEventListener('click', iniciarRecoleccion);
    }
    var selCategoria = $('sel-categoria');
    if (selCategoria) {
      selCategoria.addEventListener('change', function () {
        var categoria = buscarEnCatalogo(catalogos.categorias, 'idCategoria', selCategoria.value);
        mostrar($('grupo-cadena-frio'), !!(categoria && categoria.requiereRefrigeracion));
        actualizarPreviewLote();
      });
    }
    ['inp-caducidad', 'inp-peso-bruto', 'inp-peso-merma'].forEach(function (id) {
      var campo = $(id);
      if (campo) {
        campo.addEventListener('input', actualizarPreviewLote);
      }
    });
    var btnAgregar = $('btn-agregar-lote');
    if (btnAgregar) {
      btnAgregar.addEventListener('click', agregarLote);
    }
    var btnFoto = $('btn-tomar-foto');
    if (btnFoto) {
      btnFoto.addEventListener('click', tomarFoto);
    }
    var btnCerrar = $('btn-cerrar-manifiesto');
    if (btnCerrar) {
      btnCerrar.addEventListener('click', cerrarManifiesto);
    }
    var btnDescartar = $('btn-descartar-borrador');
    if (btnDescartar) {
      btnDescartar.addEventListener('click', descartarBorrador);
    }
  }

  /* ---------------------------- Arranque ---------------------------- */

  function iniciarAplicacion() {
    console.info('[BancoAlimentos] Iniciando:', global.BAM_CONFIG.APP_NAME, global.BAM_CONFIG.APP_VERSION);
    conectarNavegacion();
    conectarEventos();

    // Módulo 1: sin esto la app no se instala (ver Issue #4).
    global.InstallHelper.registrarServiceWorker().then(function (resultado) {
      registroSW = resultado.registration || null;
      if (resultado.error) {
        console.warn('[BancoAlimentos] Service Worker sin registrar:', mensajeError(resultado.error));
      }
      refrescarSistema();
    }).catch(function (error) {
      console.warn('[BancoAlimentos] No se pudo registrar el Service Worker:', mensajeError(error));
    });
    global.InstallHelper.inicializarInstalabilidad();
    global.InstallHelper.inicializarIndicadorRed();

    // Módulo 3: escucha de eventos de sincronización (sin pedir permisos).
    global.SyncHelper.inicializarSync();
    // En Safari/iOS no hay Background Sync y el evento 'online' no se
    // dispara si la app se abre ya con internet: sincronizar al abrir.
    global.SyncHelper.programarSincronizacion().catch(function (error) {
      console.warn('[BancoAlimentos] No se pudo programar la sincronización:', mensajeError(error));
    });
    global.SyncHelper.suscribirEventosSync(refrescarUI);

    cargarCatalogos();
    cargarHistorial();
    reanudarBorrador();
    refrescarOutbox();
    refrescarSistema();
  }

  document.addEventListener('DOMContentLoaded', iniciarAplicacion);
})(window);
