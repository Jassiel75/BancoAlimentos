/**
 * ============================================================================
 * MÓDULO 3 (Integrante 3): Hardware Ético de Geolocalización (geo-helper.js)
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await, CERO permisos al cargar.
 *
 * RN-01: solo se pide la ubicación después del Pre-Permiso de la tarjeta.
 *   * accuracy <= 50 m y distancia <= 150 m -> 'en_anden'
 *   * accuracy <= 50 m y distancia >  150 m -> 'fuera_rango' (justificación)
 *   * TIMEOUT / error / permiso negado / baja precisión -> Plan B 'manual_anden'
 *     (folio de acceso de proveedores; nunca se queda colgado).
 */
(function (global) {
  'use strict';

  var RADIO_TIERRA_METROS = 6371000;

  function calcularDistanciaMetros(lat1, lng1, lat2, lng2) {
    var rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad;
    var dLng = (lng2 - lng1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return RADIO_TIERRA_METROS * c;
  }

  function solicitarPrePermisoGPS() {
    return new Promise(function (resolve) {
      var modal = document.getElementById('modal-prepermiso-gps');
      var btnPermitir = document.getElementById('btn-gps-permitir');
      var btnCancelar = document.getElementById('btn-gps-cancelar');

      if (!modal || !btnPermitir || !btnCancelar) {
        resolve(false);
        return;
      }

      var resuelta = false;

      function cerrar(valor) {
        if (resuelta) {
          return;
        }
        resuelta = true;
        btnPermitir.removeEventListener('click', alPermitir);
        btnCancelar.removeEventListener('click', alCancelar);
        modal.hidden = true;
        resolve(valor);
      }

      function alPermitir() {
        cerrar(true);
      }

      function alCancelar() {
        cerrar(false);
      }

      btnPermitir.addEventListener('click', alPermitir);
      btnCancelar.addEventListener('click', alCancelar);
      modal.hidden = false;
    });
  }

  function resultado(validacion, coordenadas, distancia, justificacion, folioProveedor, motivo) {
    return {
      validacionUbicacion: validacion,
      coordenadasAnden: coordenadas || null,
      distanciaMetros: (distancia === null || distancia === undefined) ? null : distancia,
      requiereJustificacion: !!justificacion,
      requiereFolioProveedor: !!folioProveedor,
      motivo: motivo
    };
  }

  function validarPresenciaEnAnden(sucursal) {
    return new Promise(function (resolve) {
      var latAnden = sucursal && sucursal.latitudAnden;
      var lngAnden = sucursal && sucursal.longitudAnden;

      function planB(motivo) {
        resolve(resultado('manual_anden', null, null, false, true, motivo));
      }

      if (typeof latAnden !== 'number' || typeof lngAnden !== 'number') {
        planB('La sucursal no tiene coordenadas de andén registradas');
        return;
      }
      if (!global.navigator || !global.navigator.geolocation) {
        planB('Este dispositivo no ofrece geolocalización');
        return;
      }

      solicitarPrePermisoGPS().then(function (permitido) {
        if (!permitido) {
          planB('El recolector no autorizó usar la ubicación');
          return;
        }

        global.navigator.geolocation.getCurrentPosition(function (posicion) {
          var coords = posicion && posicion.coords;
          var precision = coords && coords.accuracy;
          var precisionMaxima = global.BAM_CONFIG.RULES.GPS_MAX_ACCURACY_METERS;

          if (typeof precision !== 'number' || precision > precisionMaxima) {
            planB('Precisión GPS insuficiente en el andén (' +
              (typeof precision === 'number' ? precision + ' m' : 'desconocida') + ')');
            return;
          }

          var distancia = Math.round(calcularDistanciaMetros(
            latAnden, lngAnden, coords.latitude, coords.longitude
          ));
          var coordenadas = {
            lat: coords.latitude,
            lng: coords.longitude,
            precisionMetros: precision
          };

          if (distancia <= global.BAM_CONFIG.RULES.GPS_MAX_DISTANCE_METERS) {
            resolve(resultado('en_anden', coordenadas, distancia, false, false,
              'Ubicación verificada dentro del andén'));
          } else {
            resolve(resultado('fuera_rango', coordenadas, distancia, true, false,
              'La unidad está fuera del radio permitido (' + distancia + ' m)'));
          }
        }, function (error) {
          var motivo;
          if (error && error.code === 1) {
            motivo = 'Permiso de ubicación negado por el navegador';
          } else if (error && error.code === 2) {
            motivo = 'Posición no disponible (sin señal GPS)';
          } else if (error && error.code === 3) {
            motivo = 'Tiempo de espera agotado al obtener la ubicación';
          } else {
            motivo = 'No se pudo obtener la ubicación';
          }
          planB(motivo);
        }, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0
        });
      }).catch(function () {
        planB('No se pudo mostrar el pre-permiso de GPS');
      });
    });
  }

  global.GeoHelper = {
    calcularDistanciaMetros: calcularDistanciaMetros,
    solicitarPrePermisoGPS: solicitarPrePermisoGPS,
    validarPresenciaEnAnden: validarPresenciaEnAnden
  };
})(window);
