/* =============================================
    SERVICIO: HABILITAR SERVICE (Individual o Masivo)
============================================= */
window.HabilitarService = (() => {

    const abrirIframeDetalle = (response, options = {}) => {
        if (typeof CrearVentanaIframe !== 'function') return;

        CrearVentanaIframe(
            options.tituloIframe || 'información del proceso',
            options.urlIframe || '../components/informacion.php',
            options.anchoIframe || '620px',
            true,
            true,
            function (iframeElement) {
                if ($.messenger && typeof $.messenger.send === 'function') {
                    $.messenger.send(iframeElement, 'informacion', response);
                }
            }
        );
    };

    const ejecutar = async (url, accion, ids, options = {}) => {
        try {
            // 1. Normalizar los IDs a un arreglo plano y limpio
            let idsArray = [];
            if (Array.isArray(ids)) {
                idsArray = ids
                    .flat(Infinity)
                    .filter(id => id !== null && id !== undefined && String(id).trim() !== '');
            } else if (ids !== null && ids !== undefined && String(ids).trim() !== '') {
                idsArray = [ids];
            }

            if (idsArray.length === 0) {
                if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje('No se han seleccionado elementos para habilitar.', false, false, false);
                }
                return { ok: false, mensaje: 'Sin elementos seleccionados' };
            }

            const total = idsArray.length;
            const esMasivo = total > 1;

            const tituloConfirmacion = options.titulo || 'Confirmar habilitación';
            const mensajeConfirmacion = options.mensaje || (!esMasivo
                ? '¿Deseas habilitar este elemento seleccionado?'
                : `¿Deseas habilitar los ${total} elementos seleccionados?`);

            // 2. Confirmación con MostrarPregunta
            const confirmado = await MostrarPregunta({
                titulo: tituloConfirmacion,
                texto: mensajeConfirmacion,
                icono: options.icono || 'vf-ic_fluent_checkmark_circle_24_filled',
                confirmarText: options.confirmarText || 'Sí, habilitar',
                cancelarText: options.cancelarText || 'Cancelar',
                colorConfirmar: options.colorConfirmar || 'btn-primary',
                altura: options.altura || 350
            });

            if (!confirmado) {
                return { ok: false, mensaje: 'Acción cancelada por el usuario' };
            }

            // 3. Mostrar indicador/modal de carga
            const textoCargando = options.textoCargando || (esMasivo ? 'Habilitando registros...' : 'Habilitando registro...');
            const transparenciaCarga = options.transparenciaCarga ?? false;
            if (typeof MostrarCargando === 'function') {
                MostrarCargando(textoCargando, transparenciaCarga);
            }

            // 4. Preparar payload
            const payload = Object.assign({}, options.extraData || {}, {
                accion: accion,
                ids: idsArray,
                id: !esMasivo ? idsArray[0] : null,
                es_masivo: esMasivo ? 1 : 0
            });

            // 5. Ejecutar petición AJAX
            const ajaxCall = window.AjaxService && typeof window.AjaxService.enviar === 'function'
                ? window.AjaxService.enviar(url, payload)
                : $.ajax({ url: url, method: 'POST', data: payload, dataType: 'json' });

            const response = await ajaxCall;

            // 6. Ocultar carga
            if (typeof OcultarCargando === 'function') {
                OcultarCargando();
            }

            if (response && response.ok) {
                if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(response.mensaje || 'Elementos habilitados correctamente.', true, false, false);
                }

                if (typeof options.onSuccess === 'function') {
                    options.onSuccess(response);
                }

                const debeMostrarIframe = options.mostrarIframe ?? esMasivo;

                if (debeMostrarIframe && typeof CrearVentanaIframe === 'function') {
                    // Si hay un modal abierto (como el de pregunta), cerrarlo primero y abrir el iframe al terminar
                    if (typeof ModalAPI !== 'undefined' && typeof ModalAPI.estaAbierto === 'function' && ModalAPI.estaAbierto()) {
                        ModalAPI.cerrar(() => {
                            setTimeout(() => abrirIframeDetalle(response, options), 120);
                        });
                    } else {
                        setTimeout(() => abrirIframeDetalle(response, options), 150);
                    }
                } else if (typeof ModalAPI !== 'undefined' && typeof ModalAPI.cerrar === 'function') {
                    ModalAPI.cerrar();
                }

                return response;
            } else {
                const errorMsg = response?.mensaje || 'No se pudieron completar los cambios.';
                if (typeof MostrarAlerta === 'function') {
                    MostrarAlerta(errorMsg, 250, false);
                } else if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(errorMsg, false, false, false);
                }
                throw response;
            }

        } catch (error) {
            if (typeof OcultarCargando === 'function') {
                OcultarCargando();
            }

            const errorMsg = error?.mensaje || error?.responseText || 'Ocurrió un error inesperado en el servidor.';

            if (typeof MostrarAlerta === 'function') {
                MostrarAlerta(errorMsg, 250, false);
            } else if (typeof MostrarMensaje === 'function') {
                MostrarMensaje(errorMsg, false, false, false);
            }

            throw error;
        }
    };

    return { ejecutar };

})();