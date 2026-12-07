/**
 * ============================================================================
 * MÓDULO 3 (Integrante 3): Hardware Ético de Cámara y Compresión (camera-helper.js)
 * ============================================================================
 * RESTRICCIONES: 100% Vanilla JS, CERO async/await, CERO permisos al cargar.
 *
 * RN-05: Pre-Permiso antes de getUserMedia(); el indicador de la cámara se apaga
 *        con track.stop() en cuanto se captura o se cancela.
 * RN-06: compresión con <canvas> a máx. 800 px de ancho, JPEG calidad 0.7.
 */
(function (global) {
  'use strict';

  var streamActivo = null;

  function detenerCamara() {
    if (streamActivo) {
      streamActivo.getTracks().forEach(function (track) {
        track.stop();
      });
      streamActivo = null;
    }
    var video = document.getElementById('video-camara');
    if (video) {
      video.srcObject = null;
    }
    var modal = document.getElementById('modal-camara');
    if (modal) {
      modal.hidden = true;
    }
  }

  function comprimirDataURL(dataURL, resolve, reject) {
    var imagen = new Image();

    imagen.onload = function () {
      try {
        var anchoOriginal = imagen.naturalWidth || imagen.width;
        var altoOriginal = imagen.naturalHeight || imagen.height;
        var anchoMaximo = global.BAM_CONFIG.RULES.FOTO_MAX_WIDTH_PX;
        var escala = anchoOriginal > anchoMaximo ? anchoMaximo / anchoOriginal : 1;
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(anchoOriginal * escala);
        canvas.height = Math.round(altoOriginal * escala);
        canvas.getContext('2d').drawImage(imagen, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', global.BAM_CONFIG.RULES.FOTO_JPEG_QUALITY));
      } catch (error) {
        reject(error);
      }
    };

    imagen.onerror = function () {
      reject(new Error('No se pudo procesar la imagen capturada'));
    };

    imagen.src = dataURL;
  }

  function comprimirArchivoImagen(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error('No se seleccionó ninguna imagen'));
        return;
      }
      if (typeof FileReader === 'undefined') {
        reject(new Error('Este navegador no puede leer archivos de imagen'));
        return;
      }

      var lector = new FileReader();
      lector.onload = function () {
        comprimirDataURL(String(lector.result), resolve, reject);
      };
      lector.onerror = function () {
        reject(lector.error || new Error('No se pudo leer el archivo de imagen'));
      };
      lector.readAsDataURL(file);
    });
  }

  function usarFallback() {
    return new Promise(function (resolve, reject) {
      var input = document.getElementById('inp-foto-fallback');
      if (!input) {
        reject(new Error('No hay una opción alternativa de foto en este dispositivo'));
        return;
      }

      var resuelta = false;

      function limpiar() {
        input.removeEventListener('change', alCambiar);
        input.value = '';
      }

      function alCambiar(evento) {
        var archivo = evento.target && evento.target.files && evento.target.files[0];
        if (!archivo || resuelta) {
          return;
        }
        resuelta = true;
        limpiar();
        comprimirArchivoImagen(archivo).then(resolve, reject);
      }

      input.addEventListener('change', alCambiar);
      input.click();
    });
  }

  function solicitarPrePermisoCamara() {
    return new Promise(function (resolve) {
      var modal = document.getElementById('modal-prepermiso-camara');
      var btnPermitir = document.getElementById('btn-camara-permitir');
      var btnCancelar = document.getElementById('btn-camara-cancelar');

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

  function capturarEvidenciaFotografica() {
    return new Promise(function (resolve, reject) {
      if (!global.navigator || !global.navigator.mediaDevices ||
          !global.navigator.mediaDevices.getUserMedia) {
        usarFallback().then(resolve, reject);
        return;
      }

      solicitarPrePermisoCamara().then(function (permitido) {
        if (!permitido) {
          reject(new Error('CANCELADO'));
          return;
        }

        global.navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false
        }).then(function (stream) {
          var video = document.getElementById('video-camara');
          var modal = document.getElementById('modal-camara');
          var canvas = document.getElementById('canvas-captura');
          var btnCapturar = document.getElementById('btn-capturar');
          var btnCerrar = document.getElementById('btn-cerrar-camara');

          if (!video || !modal || !canvas || !btnCapturar || !btnCerrar) {
            stream.getTracks().forEach(function (track) {
              track.stop();
            });
            usarFallback().then(resolve, reject);
            return;
          }

          streamActivo = stream;
          video.srcObject = stream;
          modal.hidden = false;
          var reproduccion = video.play();
          if (reproduccion && typeof reproduccion.catch === 'function') {
            reproduccion.catch(function () {
              // En algunos navegadores el autoplay se bloquea; el usuario ve el video igual.
            });
          }

          var terminada = false;

          function limpiar() {
            btnCapturar.removeEventListener('click', alCapturar);
            btnCerrar.removeEventListener('click', alCerrar);
          }

          function alCerrar() {
            if (terminada) {
              return;
            }
            terminada = true;
            limpiar();
            detenerCamara();
            reject(new Error('CANCELADO'));
          }

          function alCapturar() {
            if (terminada) {
              return;
            }
            terminada = true;
            limpiar();
            try {
              canvas.width = video.videoWidth || global.BAM_CONFIG.RULES.FOTO_MAX_WIDTH_PX;
              canvas.height = video.videoHeight || 600;
              canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
              var dataURL = canvas.toDataURL('image/jpeg', global.BAM_CONFIG.RULES.FOTO_JPEG_QUALITY);
              detenerCamara();
              comprimirDataURL(dataURL, resolve, reject);
            } catch (error) {
              detenerCamara();
              reject(error);
            }
          }

          btnCapturar.addEventListener('click', alCapturar);
          btnCerrar.addEventListener('click', alCerrar);
        }).catch(function () {
          detenerCamara();
          usarFallback().then(resolve, reject);
        });
      }).catch(reject);
    });
  }

  global.CameraHelper = {
    capturarEvidenciaFotografica: capturarEvidenciaFotografica,
    comprimirArchivoImagen: comprimirArchivoImagen,
    detenerCamara: detenerCamara
  };
})(window);
