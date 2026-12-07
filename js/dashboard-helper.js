/**
 * ============================================================================
 * MÓDULO 4 (Integrante 4): Tablero de Acopio y Distribución Comunitaria
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await.
 *
 * - Solo cuentan los manifiestos con estatusSync 'pendiente' o 'sincronizado'
 *   (un borrador 'en_carga' todavía no es acopio).
 * - despensasTotales es el mínimo de despensas entre las categorías con
 *   producto: una despensa equitativa lleva una parte de cada categoría, así
 *   que la categoría más escasa limita cuántas despensas completas se arman.
 * - Se usa textContent, nunca innerHTML con datos del usuario.
 */
(function (global) {
  'use strict';

  function redondear2(num) {
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  }

  function numero(valor) {
    var n = Number(valor);
    return Number.isFinite(n) ? n : 0;
  }

  function esContado(manifiesto) {
    return manifiesto && (manifiesto.estatusSync === 'pendiente' || manifiesto.estatusSync === 'sincronizado');
  }

  function buscarCategoria(categorias, lote) {
    var i;
    for (i = 0; i < categorias.length; i++) {
      if (categorias[i].idCategoria && lote.idCategoria && categorias[i].idCategoria === lote.idCategoria) {
        return categorias[i];
      }
    }
    for (i = 0; i < categorias.length; i++) {
      if (categorias[i].nombreCategoria && lote.nombreCategoria && categorias[i].nombreCategoria === lote.nombreCategoria) {
        return categorias[i];
      }
    }
    return null;
  }

  function calcularMetricasAcopio(manifiestos, categorias) {
    var listaManifiestos = manifiestos || [];
    var listaCategorias = categorias || [];
    var totalBruto = 0;
    var totalNeto = 0;
    var totalMerma = 0;
    var porCategoria = {};
    var lotesUrgentes = [];
    var i;
    var j;

    for (i = 0; i < listaManifiestos.length; i++) {
      var manifiesto = listaManifiestos[i];
      if (!esContado(manifiesto)) {
        continue;
      }
      var lotes = manifiesto.lotes || [];
      for (j = 0; j < lotes.length; j++) {
        var lote = lotes[j];
        totalBruto += numero(lote.pesoBrutoKg);
        totalMerma += numero(lote.pesoMermaKg);
        totalNeto += numero(lote.pesoNetoAprovechableKg);

        var categoria = buscarCategoria(listaCategorias, lote);
        if (categoria) {
          var clave = categoria.idCategoria;
          if (!porCategoria[clave]) {
            porCategoria[clave] = {
              idCategoria: categoria.idCategoria,
              nombreCategoria: categoria.nombreCategoria,
              etiqueta: categoria.etiqueta || categoria.nombreCategoria,
              kgPorDespensa: numero(categoria.kgPorDespensa),
              kgNetoKg: 0,
              despensas: 0,
              porcentaje: 0
            };
          }
          porCategoria[clave].kgNetoKg += numero(lote.pesoNetoAprovechableKg);
        }

        if (lote.estadoSanitario === 'consumo_inmediato') {
          var dias = lote.diasRestantes;
          if (typeof dias !== 'number' && global.BusinessLogic && lote.fechaCaducidad) {
            var evaluacion = global.BusinessLogic.evaluarCaducidad(lote.fechaCaducidad);
            dias = evaluacion.valida ? evaluacion.diasRestantes : null;
          }
          lotesUrgentes.push({
            folioDonacion: manifiesto.folioDonacion,
            idLote: lote.idLote,
            descripcionProducto: lote.descripcionProducto,
            nombreCategoria: lote.nombreCategoria,
            fechaCaducidad: lote.fechaCaducidad,
            diasRestantes: typeof dias === 'number' ? dias : null,
            pesoNetoAprovechableKg: numero(lote.pesoNetoAprovechableKg)
          });
        }
      }
    }

    var conProducto = [];
    Object.keys(porCategoria).forEach(function (clave) {
      var entrada = porCategoria[clave];
      entrada.kgNetoKg = redondear2(entrada.kgNetoKg);
      entrada.despensas = entrada.kgPorDespensa > 0
        ? Math.floor(entrada.kgNetoKg / entrada.kgPorDespensa)
        : 0;
      if (entrada.kgNetoKg > 0) {
        conProducto.push(entrada);
      }
    });

    // La barra más larga es la categoría con más kg netos.
    conProducto.sort(function (a, b) {
      return b.kgNetoKg - a.kgNetoKg;
    });
    var maxNeto = conProducto.length > 0 ? conProducto[0].kgNetoKg : 0;
    conProducto.forEach(function (entrada) {
      entrada.porcentaje = maxNeto > 0 ? redondear2((entrada.kgNetoKg / maxNeto) * 100) : 0;
    });

    var despensasTotales = 0;
    if (conProducto.length > 0) {
      despensasTotales = conProducto[0].despensas;
      for (i = 1; i < conProducto.length; i++) {
        if (conProducto[i].despensas < despensasTotales) {
          despensasTotales = conProducto[i].despensas;
        }
      }
    }

    lotesUrgentes.sort(function (a, b) {
      return String(a.fechaCaducidad || '').localeCompare(String(b.fechaCaducidad || ''));
    });

    return {
      totalBrutoKg: redondear2(totalBruto),
      totalNetoKg: redondear2(totalNeto),
      totalMermaKg: redondear2(totalMerma),
      porcentajeAprovechamiento: totalBruto > 0 ? redondear2((totalNeto / totalBruto) * 100) : 0,
      despensasTotales: despensasTotales,
      categorias: conProducto,
      lotesUrgentes: lotesUrgentes
    };
  }

  function $(id) {
    return document.getElementById(id);
  }

  function textoKg(kg) {
    return redondear2(kg).toFixed(2) + ' kg';
  }

  function textoFecha(timestamp) {
    var fecha = new Date(timestamp);
    if (isNaN(fecha.getTime())) {
      return 'Fecha no disponible';
    }
    return fecha.toLocaleString('es-MX');
  }

  function renderizarTablero(manifiestos, categorias, bitacora) {
    var metricas = calcularMetricasAcopio(manifiestos, categorias);

    var kpiBruto = $('kpi-bruto');
    if (kpiBruto) {
      kpiBruto.textContent = textoKg(metricas.totalBrutoKg);
    }
    var kpiNeto = $('kpi-neto');
    if (kpiNeto) {
      kpiNeto.textContent = textoKg(metricas.totalNetoKg);
    }
    var kpiMerma = $('kpi-merma');
    if (kpiMerma) {
      kpiMerma.textContent = textoKg(metricas.totalMermaKg);
    }
    var kpiAprovechamiento = $('kpi-aprovechamiento');
    if (kpiAprovechamiento) {
      kpiAprovechamiento.textContent = metricas.porcentajeAprovechamiento.toFixed(1) + '%';
    }
    var kpiDespensas = $('kpi-despensas');
    if (kpiDespensas) {
      kpiDespensas.textContent = String(metricas.despensasTotales);
    }

    var contenedor = $('tablero-categorias');
    if (contenedor) {
      contenedor.replaceChildren();
      if (metricas.categorias.length === 0) {
        var sinDatos = document.createElement('p');
        sinDatos.textContent = 'Aún no hay acopio registrado.';
        contenedor.appendChild(sinDatos);
      } else {
        metricas.categorias.forEach(function (entrada) {
          var fila = document.createElement('div');
          var etiqueta = document.createElement('div');
          etiqueta.textContent = entrada.etiqueta + ' · ' + textoKg(entrada.kgNetoKg) + ' · ' + entrada.despensas + ' despensas';
          var barra = document.createElement('div');
          barra.className = 'barra';
          var relleno = document.createElement('div');
          relleno.className = 'barra-relleno';
          relleno.style.width = entrada.porcentaje + '%';
          barra.appendChild(relleno);
          fila.appendChild(etiqueta);
          fila.appendChild(barra);
          contenedor.appendChild(fila);
        });
      }
    }

    var listaUrgentes = $('lista-urgentes');
    if (listaUrgentes) {
      listaUrgentes.replaceChildren();
      if (metricas.lotesUrgentes.length === 0) {
        var sinUrgentes = document.createElement('li');
        sinUrgentes.className = 'vacio';
        sinUrgentes.textContent = 'No hay lotes urgentes.';
        listaUrgentes.appendChild(sinUrgentes);
      } else {
        metricas.lotesUrgentes.forEach(function (lote) {
          var item = document.createElement('li');
          item.className = 'item-lista';
          var dias = '';
          if (typeof lote.diasRestantes === 'number') {
            dias = ' · caduca en ' + lote.diasRestantes + (lote.diasRestantes === 1 ? ' día' : ' días');
          }
          item.textContent = lote.descripcionProducto + ' · ' + (lote.nombreCategoria || '') +
            ' · ' + (lote.fechaCaducidad || '') + dias + ' · ' + textoKg(lote.pesoNetoAprovechableKg) +
            ' (' + lote.folioDonacion + ')';
          listaUrgentes.appendChild(item);
        });
      }
    }

    var listaBitacora = $('lista-bitacora');
    if (listaBitacora) {
      listaBitacora.replaceChildren();
      var registros = (bitacora || []).slice();
      registros.sort(function (a, b) {
        var fechaA = Date.parse(a.timestamp) || 0;
        var fechaB = Date.parse(b.timestamp) || 0;
        if (fechaB !== fechaA) {
          return fechaB - fechaA;
        }
        return (b.idRegistro || 0) - (a.idRegistro || 0);
      });
      if (registros.length === 0) {
        var sinBitacora = document.createElement('li');
        sinBitacora.className = 'vacio';
        sinBitacora.textContent = 'Sin movimientos registrados.';
        listaBitacora.appendChild(sinBitacora);
      } else {
        registros.forEach(function (registro) {
          var item = document.createElement('li');
          item.className = 'item-lista';
          item.textContent = textoFecha(registro.timestamp) + ' · ' + registro.folioDonacion +
            ' · ' + registro.accion + ' (' + registro.origen + ')';
          listaBitacora.appendChild(item);
        });
      }
    }
  }

  global.DashboardHelper = {
    calcularMetricasAcopio: calcularMetricasAcopio,
    renderizarTablero: renderizarTablero
  };
})(window);
