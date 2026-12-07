/**
 * ============================================================================
 * MÓDULO 4 (Integrante 4): Motor de Reglas Sanitarias y Lógica de Negocio
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await.
 *
 * Reglas implementadas:
 *   - RN-01: Validación de ubicación (en_anden, fuera_rango con justificación,
 *     manual_anden con folio) — se revisa al cerrar el manifiesto.
 *   - RN-02: Semáforo sanitario automático (<0 días merma_descarte sin peso
 *     neto; 0-2 consumo_inmediato; >=3 apto).
 *   - RN-03: pesoNetoAprovechableKg = pesoBrutoKg - pesoMermaKg (bloquear
 *     merma > bruto o bruto <= 0; si es descarte, neto = 0).
 *   - RN-04: Validación obligatoria de cadena de frío en categorías con
 *     requiereRefrigeracion: true.
 *   - RN-05: Evidencia fotográfica obligatoria si merma > 15% del peso bruto
 *     o donación = 0 kg.
 *   - RN-06: Verificar formato JPEG comprimido antes de encolar.
 *   - RN-07: Agrupación multi-lote ('en_carga' -> 'pendiente' ->
 *     'sincronizado' inmutable).
 *
 * Los umbrales se leen de BAM_CONFIG.RULES (nadie los hardcodea).
 */
(function (global) {
  'use strict';

  // Umbrales de BAM_CONFIG con respaldo si el config no está cargado.
  function reglas() {
    var reglasConfig = (global.BAM_CONFIG && global.BAM_CONFIG.RULES) || {};
    return {
      diasInmediato: reglasConfig.CADUCIDAD_INMEDIATA_MAX_DIAS || 2,
      ratioFoto: reglasConfig.MERMA_FOTO_THRESHOLD_RATIO || 0.15
    };
  }

  function redondear2(num) {
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  }

  function generarFolioDonacion() {
    var hoy = new Date();
    var mes = String(hoy.getMonth() + 1);
    mes = mes.length < 2 ? '0' + mes : mes;
    var dia = String(hoy.getDate());
    dia = dia.length < 2 ? '0' + dia : dia;
    var aleatorio = Math.floor(1000 + Math.random() * 9000);
    return 'BAM-' + hoy.getFullYear() + mes + dia + '-' + aleatorio;
  }

  function evaluarCaducidad(fechaCaducidadStr) {
    var partes = String(fechaCaducidadStr || '').split('-');
    var anio = Number(partes[0]);
    var mes = Number(partes[1]);
    var dia = Number(partes[2]);
    // Se compara solo la fecha a medianoche local: nunca new Date('2026-12-08')
    // porque eso se interpreta en UTC y mueve el día.
    var fecha = new Date(anio, mes - 1, dia);
    if (partes.length !== 3 || isNaN(fecha.getTime()) ||
        fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 ||
        fecha.getDate() !== dia) {
      return { valida: false, diasRestantes: null, estadoSanitario: null, etiqueta: 'Fecha inválida', color: 'rojo' };
    }
    var hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    var diasRestantes = Math.round((fecha.getTime() - hoy.getTime()) / 86400000);
    if (diasRestantes < 0) {
      return { valida: true, diasRestantes: diasRestantes, estadoSanitario: 'merma_descarte', etiqueta: 'Descartar', color: 'rojo' };
    }
    if (diasRestantes <= reglas().diasInmediato) {
      return { valida: true, diasRestantes: diasRestantes, estadoSanitario: 'consumo_inmediato', etiqueta: 'Consumo inmediato', color: 'naranja' };
    }
    return { valida: true, diasRestantes: diasRestantes, estadoSanitario: 'apto', etiqueta: 'Apto', color: 'verde' };
  }

  function calcularPesosLote(pesoBrutoInput, pesoMermaInput, estadoSanitario) {
    var bruto = Number(pesoBrutoInput);
    var merma = Number(pesoMermaInput);
    var vacio = { valido: false, error: '', pesoBrutoKg: 0, pesoMermaKg: 0, pesoNetoAprovechableKg: 0 };
    if (isNaN(bruto) || bruto <= 0) {
      vacio.error = 'El peso bruto debe ser mayor que 0';
      return vacio;
    }
    if (isNaN(merma) || merma < 0) {
      vacio.error = 'La merma no puede ser negativa';
      return vacio;
    }
    if (merma > bruto) {
      vacio.error = 'La merma no puede ser mayor que el peso bruto';
      return vacio;
    }
    // Un lote descartado se registra como merma total: no suma peso neto.
    var mermaFinal = estadoSanitario === 'merma_descarte' ? redondear2(bruto) : redondear2(merma);
    var neto = estadoSanitario === 'merma_descarte' ? 0 : redondear2(bruto - merma);
    return {
      valido: true,
      error: '',
      pesoBrutoKg: redondear2(bruto),
      pesoMermaKg: mermaFinal,
      pesoNetoAprovechableKg: neto
    };
  }

  function validarYConstruirLote(datos, categoriaObj) {
    if (!datos || !categoriaObj || !categoriaObj.idCategoria) {
      return { ok: false, error: 'Categoría no válida' };
    }
    var descripcion = String(datos.descripcionProducto || '').trim();
    if (!descripcion) {
      return { ok: false, error: 'La descripción del producto es obligatoria' };
    }
    var cajas = Number(datos.cantidadCajas);
    if (isNaN(cajas) || cajas < 1 || Math.floor(cajas) !== cajas) {
      return { ok: false, error: 'La cantidad de cajas debe ser un número entero mayor que 0' };
    }
    var caducidad = evaluarCaducidad(datos.fechaCaducidad);
    if (!caducidad.valida) {
      return { ok: false, error: 'Fecha de caducidad inválida' };
    }
    var pesos = calcularPesosLote(datos.pesoBrutoKg, datos.pesoMermaKg, caducidad.estadoSanitario);
    if (!pesos.valido) {
      return { ok: false, error: pesos.error };
    }
    // RN-04: cadena de frío obligatoria si la categoría refrigera.
    if (categoriaObj.requiereRefrigeracion === true && datos.cadenaFrioVerificada !== true) {
      return { ok: false, error: 'Confirma la temperatura de transporte (cadena de frío)' };
    }
    var lote = {
      idLote: 'LOT-' + Date.now(),
      idCategoria: categoriaObj.idCategoria,
      nombreCategoria: categoriaObj.nombreCategoria,
      descripcionProducto: descripcion,
      cantidadCajas: cajas,
      pesoBrutoKg: pesos.pesoBrutoKg,
      pesoMermaKg: pesos.pesoMermaKg,
      pesoNetoAprovechableKg: pesos.pesoNetoAprovechableKg,
      fechaCaducidad: datos.fechaCaducidad,
      diasRestantes: caducidad.diasRestantes,
      estadoSanitario: caducidad.estadoSanitario,
      cadenaFrioVerificada: datos.cadenaFrioVerificada === true
    };
    return { ok: true, error: '', lote: lote };
  }

  function calcularTotalesManifiesto(lotes) {
    var lista = lotes || [];
    var totalCajas = 0;
    var totalBruto = 0;
    var totalMerma = 0;
    var totalNeto = 0;
    for (var i = 0; i < lista.length; i++) {
      totalCajas += Number(lista[i].cantidadCajas) || 0;
      totalBruto = redondear2(totalBruto + (Number(lista[i].pesoBrutoKg) || 0));
      totalMerma = redondear2(totalMerma + (Number(lista[i].pesoMermaKg) || 0));
      totalNeto = redondear2(totalNeto + (Number(lista[i].pesoNetoAprovechableKg) || 0));
    }
    var porcentajeMerma = totalBruto > 0 ? redondear2((totalMerma / totalBruto) * 100) : 0;
    // RN-05: foto obligatoria si la donación es de 0 kg o la merma supera el umbral.
    var umbralFoto = reglas().ratioFoto;
    var requiereFoto = false;
    var motivoFoto = '';
    if (totalBruto === 0) {
      requiereFoto = true;
      motivoFoto = 'La donación es de 0 kg';
    } else if (totalMerma / totalBruto > umbralFoto) {
      requiereFoto = true;
      motivoFoto = 'La merma supera el ' + Math.round(umbralFoto * 100) + '% del peso bruto';
    }
    return {
      totalCajas: totalCajas,
      totalBrutoKg: redondear2(totalBruto),
      totalMermaKg: redondear2(totalMerma),
      totalNetoKg: redondear2(totalNeto),
      porcentajeMerma: porcentajeMerma,
      requiereFotoObligatoria: requiereFoto,
      motivoFoto: motivoFoto
    };
  }

  function validarCierreManifiesto(manifiesto, datosCierre) {
    if (!manifiesto) {
      return { ok: false, error: 'Manifiesto no válido', totales: null };
    }
    // RN-07: solo se puede cerrar un manifiesto en_carga.
    if (manifiesto.estatusSync === 'sincronizado') {
      return { ok: false, error: 'El manifiesto ya está sincronizado y no se puede modificar', totales: null };
    }
    if (manifiesto.estatusSync !== 'en_carga') {
      return { ok: false, error: 'El manifiesto ya no está en carga', totales: null };
    }
    // RN-05: un manifiesto sin lotes (donación de 0 kg) SÍ se puede cerrar,
    // pero con foto obligatoria; eso ya lo exige calcularTotalesManifiesto([]).
    // RN-01: ubicación validada, con justificación o folio según el caso.
    var ubicacion = manifiesto.validacionUbicacion;
    if (ubicacion === 'fuera_rango') {
      if (!String(manifiesto.justificacionUbicacion || '').trim()) {
        return { ok: false, error: 'La justificación de ubicación es obligatoria', totales: null };
      }
    } else if (ubicacion === 'manual_anden') {
      if (!String(manifiesto.folioAccesoProveedor || '').trim()) {
        return { ok: false, error: 'El folio de acceso del proveedor es obligatorio', totales: null };
      }
    } else if (ubicacion !== 'en_anden') {
      return { ok: false, error: 'La ubicación no está validada', totales: null };
    }
    // RN-05: foto obligatoria según los totales del manifiesto.
    var totales = calcularTotalesManifiesto(manifiesto.lotes);
    var foto = (datosCierre && datosCierre.evidenciaFotoBase64) || manifiesto.evidenciaFotoBase64 || '';
    if (totales.requiereFotoObligatoria && !foto) {
      return { ok: false, error: 'La evidencia fotográfica es obligatoria: ' + totales.motivoFoto, totales: totales };
    }
    // RN-06: la evidencia debe ser una foto JPEG comprimida.
    if (foto && foto.indexOf('data:image/jpeg') !== 0) {
      return { ok: false, error: 'La evidencia debe ser una foto JPEG', totales: totales };
    }
    return { ok: true, error: '', totales: totales };
  }

  global.BusinessLogic = {
    redondear2: redondear2,
    generarFolioDonacion: generarFolioDonacion,
    evaluarCaducidad: evaluarCaducidad,
    calcularPesosLote: calcularPesosLote,
    validarYConstruirLote: validarYConstruirLote,
    calcularTotalesManifiesto: calcularTotalesManifiesto,
    validarCierreManifiesto: validarCierreManifiesto
  };
})(window);
