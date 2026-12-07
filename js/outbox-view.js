/**
 * ============================================================================
 * MÓDULO 2 (Integrante 2): Vista de Manifiestos / Outbox (outbox-view.js)
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await (solo Promises).
 *
 * Muestra en pantalla el contenido de 'outbox_donaciones' para que se vea el ciclo
 * en_carga -> pendiente -> sincronizado (RN-07) y la sincronización automática.
 * Solo LEE datos con DBHelper y pinta en #lista-outbox y #badge-pendientes.
 * No edita manifiestos ni sincroniza (eso es de los Módulos 2/3 y de app.js).
 */
(function (global) {
  'use strict';

  var ETIQUETAS_ESTADO = {
    en_carga: 'En carga',
    pendiente: 'Pendiente de envío',
    sincronizado: 'Sincronizado 🔒'
  };

  function mostrarMensaje(texto) {
    var mensaje = document.createElement('li');
    mensaje.className = 'vacio';
    mensaje.textContent = texto;
    document.getElementById('lista-outbox').replaceChildren(mensaje);
  }

  function renderizarLista(manifiestos) {
    if (manifiestos.length === 0) {
      mostrarMensaje('Aún no hay manifiestos.');
      return;
    }

    var contenido = document.createDocumentFragment();
    var ordenados = manifiestos.map(function (manifiesto) {
      return { manifiesto: manifiesto, llegada: Date.parse(manifiesto.timestampLlegada) };
    });

    ordenados.sort(function (a, b) {
      if (!Number.isFinite(a.llegada)) {
        return Number.isFinite(b.llegada) ? 1 : 0;
      }
      return Number.isFinite(b.llegada) ? b.llegada - a.llegada : -1;
    });

    ordenados.forEach(function (registro) {
      var manifiesto = registro.manifiesto;
      var lotes = manifiesto.lotes || [];
      var pesoNeto = lotes.reduce(function (total, lote) {
        var peso = Number(lote.pesoNetoAprovechableKg);
        return Number.isFinite(peso) ? total + peso : total;
      }, 0);
      var llegada = Number.isFinite(registro.llegada)
        ? new Date(registro.llegada).toLocaleString('es-MX')
        : 'Fecha no disponible';
      var estado = manifiesto.estatusSync;
      var estadoConocido = Object.prototype.hasOwnProperty.call(ETIQUETAS_ESTADO, estado);

      var item = document.createElement('li');
      item.className = 'item-lista';

      var datos = document.createElement('div');
      var folio = document.createElement('strong');
      folio.textContent = manifiesto.folioDonacion;
      var sucursal = document.createElement('div');
      sucursal.textContent = manifiesto.nombreSucursal || manifiesto.idSucursal || 'Sucursal sin identificar';
      var resumen = document.createElement('div');
      resumen.textContent = llegada + ' · ' + lotes.length + (lotes.length === 1 ? ' lote · ' : ' lotes · ')
        + pesoNeto.toFixed(2) + ' kg netos';
      datos.append(folio, sucursal, resumen);

      var chip = document.createElement('span');
      chip.className = estadoConocido ? 'chip chip-' + estado : 'chip';
      chip.textContent = estadoConocido ? ETIQUETAS_ESTADO[estado] : 'Estado desconocido';

      item.append(datos, chip);
      contenido.appendChild(item);
    });

    document.getElementById('lista-outbox').replaceChildren(contenido);
  }

  function actualizarContador(numero) {
    var contador = document.getElementById('badge-pendientes');
    contador.textContent = numero;
    contador.setAttribute('aria-label', 'Manifiestos pendientes por sincronizar: ' + numero);
  }

  function refrescar() {
    return global.DBHelper.obtenerTodos(global.DBHelper.STORES.OUTBOX).then(function (manifiestos) {
      renderizarLista(manifiestos);
      var pendientes = manifiestos.filter(function (manifiesto) {
        return manifiesto.estatusSync === 'pendiente';
      }).length;
      actualizarContador(pendientes);
      return { total: manifiestos.length, pendientes: pendientes };
    }).catch(function (error) {
      mostrarMensaje('No se pudo leer el Outbox');
      throw error;
    });
  }

  global.OutboxView = {
    renderizarLista: renderizarLista,
    actualizarContador: actualizarContador,
    refrescar: refrescar
  };
})(window);
