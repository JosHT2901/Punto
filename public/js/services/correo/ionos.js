/* =============================================
    SERVICIO: CORREO IONOS (Solo Conexión)
============================================= */
window.CorreoIonosService = (function (window, $) {
    'use strict';

    const CONFIG = {
        urlEndpoint: '../../../src/controllers/php/controllers/correo.php',
        timeoutListarMs: 30000,            // listar es solo BD: debe responder rápido
        timeoutObtenerMs: 30000,           // detalle de mensaje
        timeoutAdjuntoMs: 60000,           // descarga/consulta de adjunto
        timeoutSincronizarMs: 180000,      // sincronizar habla con IMAP: puede tardar
        timeoutSincronizarTodasMs: 300000, // varias carpetas en una sola petición
        limiteDefecto: 30,
        limiteMax: 200
    };

    const CARPETA_DEFECTO = 'inbox';

    /* ---------- Utilidades ---------- */

    function configurar(nuevaUrl) {
        if (typeof nuevaUrl === 'string' && nuevaUrl.trim() !== '') {
            CONFIG.urlEndpoint = nuevaUrl.trim();
        }
    }

    function crearError(mensaje, extra = {}) {
        return Object.assign({ ok: false, mensaje: mensaje, data: null }, extra);
    }

    function crearErrorAbortado() {
        return crearError('La petición fue cancelada.', { abortada: true });
    }

    /** Permite a la UI ignorar errores provocados por una cancelación intencional. */
    function esAbortado(err) {
        return Boolean(err && err.abortada === true);
    }

    function normalizarCarpeta(valor) {
        const carpeta = String(valor ?? '').trim().toLowerCase();
        return carpeta !== '' ? carpeta : CARPETA_DEFECTO;
    }

    function normalizarLimite(valor) {
        const n = Math.floor(Number(valor ?? CONFIG.limiteDefecto));
        if (!Number.isFinite(n) || n <= 0) return CONFIG.limiteDefecto;
        return Math.min(n, CONFIG.limiteMax);
    }

    function obtenerUsuarioId(usuarioId = null) {
        if (usuarioId !== null && usuarioId !== undefined && usuarioId !== '') {
            const numExplicito = Number(usuarioId);
            if (Number.isFinite(numExplicito) && numExplicito > 0) {
                return numExplicito;
            }
        }

        const id = window.GC_USUARIO_ID ?? document.body?.dataset?.usuarioId ?? null;
        if (id === null || id === undefined || id === '') return null;

        const num = Number(id);
        return Number.isFinite(num) && num > 0 ? num : null;
    }

    /* ---------- Respuestas y errores ---------- */

    function validarRespuesta(resp) {
        if (resp && typeof resp === 'object' && (resp.ok === false || resp.success === false)) {
            return Promise.reject(crearError(
                resp.mensaje || resp.message || 'La operación no se completó correctamente.',
                { data: resp.data || null }
            ));
        }
        return Promise.resolve(resp);
    }

    /** Convierte un jqXHR fallido en un error uniforme. */
    function normalizarErrorXhr(xhr, textStatus) {
        if (textStatus === 'abort') {
            return crearErrorAbortado();
        }
        if (textStatus === 'timeout') {
            return crearError('El servidor tardó demasiado en responder.', { status: 0, timeout: true });
        }
        if (textStatus === 'parsererror') {
            return crearError('El servidor devolvió una respuesta no válida.', {
                status: xhr?.status ?? 0,
                detalle: String(xhr?.responseText ?? '').slice(0, 300)
            });
        }

        let mensaje = 'Error en la petición';
        let data = null;

        try {
            const res = JSON.parse(xhr?.responseText ?? '');
            mensaje = res?.mensaje || res?.message || mensaje;
            data = res?.data || null;
            console.log(data)
        } catch (_) {
            if (Number(xhr?.status) === 0) {
                mensaje = 'No se pudo conectar con el servidor.';
            } else {
                mensaje = xhr?.statusText || mensaje;
            }
        }

        return crearError(mensaje, { status: xhr?.status ?? 0, data: data });
    }

    /** Normaliza lo que rechace AjaxService (puede ser un xhr, un objeto o un string). */
    function normalizarErrorGenerico(err) {
        if (err && typeof err === 'object') {
            if (err.abortada === true || typeof err.mensaje === 'string') return err;
            if ('responseText' in err || 'status' in err) {
                return normalizarErrorXhr(err, err.statusText);
            }
            if (typeof err.message === 'string') return crearError(err.message);
        }
        return crearError(typeof err === 'string' && err !== '' ? err : 'Error en la petición');
    }

    /* ---------- Envío ---------- */

    /**
     * @param {string} accion
     * @param {Object} payload
     * @param {string|Object|null} opciones  URL (compatibilidad) u objeto { url, signal, timeout }
     */
    function enviarPeticion(accion, payload = {}, opciones = null) {
        const opts = (typeof opciones === 'string' || opciones === null || opciones === undefined)
            ? { url: opciones }
            : opciones;

        const destino = (typeof opts.url === 'string' && opts.url.trim() !== '')
            ? opts.url.trim()
            : CONFIG.urlEndpoint;
        const signal = opts.signal || null;
        const timeout = Number(opts.timeout) > 0 ? Number(opts.timeout) : 0;

        if (signal && signal.aborted) {
            return Promise.reject(crearErrorAbortado());
        }

        const datos = Object.assign({}, payload, { accion: accion });
        const uid = obtenerUsuarioId(payload.usuario_id);
        if (uid !== null) {
            datos.usuario_id = uid;
        } else {
            delete datos.usuario_id;
        }

        if (window.AjaxService && typeof window.AjaxService.enviar === 'function') {
            return enviarConAjaxService(destino, datos, signal, timeout);
        }

        return enviarConJquery(destino, datos, signal, timeout);
    }

    function enviarConAjaxService(destino, datos, signal, timeout) {
        return new Promise((resolve, reject) => {
            let temporizador = null;
            let finalizado = false;

            const limpiar = () => {
                if (temporizador) {
                    clearTimeout(temporizador);
                    temporizador = null;
                }
                if (signal) {
                    signal.removeEventListener('abort', alAbortar);
                }
            };

            const resolverUnaVez = (val) => {
                if (finalizado) return;
                finalizado = true;
                limpiar();
                resolve(val);
            };

            const rechazarUnaVez = (err) => {
                if (finalizado) return;
                finalizado = true;
                limpiar();
                reject(err);
            };

            const alAbortar = () => {
                rechazarUnaVez(crearErrorAbortado());
            };

            if (signal) {
                signal.addEventListener('abort', alAbortar, { once: true });
            }

            if (timeout > 0) {
                temporizador = setTimeout(() => {
                    rechazarUnaVez(crearError('El servidor tardó demasiado en responder.', { timeout: true }));
                }, timeout);
            }

            Promise.resolve(window.AjaxService.enviar(destino, datos, false))
                .then((resp) => {
                    console.log(resp)
                    if (finalizado) return;
                    return validarRespuesta(resp).then(resolverUnaVez, rechazarUnaVez);
                })
                .catch((err) => {
                    rechazarUnaVez(normalizarErrorGenerico(err));
                });
        });
    }

    function enviarConJquery(destino, datos, signal, timeout) {
        if (!$ || typeof $.ajax !== 'function') {
            return Promise.reject(crearError('jQuery no está disponible para realizar la petición.'));
        }

        return new Promise((resolve, reject) => {
            let finalizado = false;

            const xhr = $.ajax({
                url: destino,
                method: 'POST',
                data: datos,
                dataType: 'json',
                timeout: timeout
            });

            const alAbortar = () => {
                if (!finalizado) {
                    xhr.abort();
                }
            };

            if (signal) {
                signal.addEventListener('abort', alAbortar, { once: true });
            }

            xhr
                .done((resp) => {
                    if (finalizado) return;
                    validarRespuesta(resp).then(
                        (val) => {
                            finalizado = true;
                            resolve(val);
                        },
                        (err) => {
                            finalizado = true;
                            reject(err);
                        }
                    );
                })
                .fail((jqXHR, textStatus) => {
                    if (finalizado) return;
                    finalizado = true;
                    reject(normalizarErrorXhr(jqXHR, textStatus));
                })
                .always(() => {
                    if (signal) {
                        signal.removeEventListener('abort', alAbortar);
                    }
                });
        });
    }

    /* ---------- API pública ---------- */

    /**
     * @param {Object} params  { carpeta, buscar, pagina, limite, usuario_id, signal, timeout }
     */
    function listar(params = {}, urlOverride = null) {
        return enviarPeticion('listar_ionos', {
            carpeta: normalizarCarpeta(params.carpeta),
            buscar: String(params.buscar ?? '').trim(),
            pagina: Math.max(1, parseInt(params.pagina ?? 1, 10) || 1),
            limite: normalizarLimite(params.limite),
            usuario_id: params.usuario_id
        }, {
            url: urlOverride,
            signal: params.signal,
            timeout: params.timeout ?? CONFIG.timeoutListarMs
        });
    }

    /**
     * @param {Object} params  { id, usuario_id, signal, timeout }
     */
    function obtener(params = {}, urlOverride = null) {
        return enviarPeticion('obtener_ionos', {
            id: params.id,
            usuario_id: params.usuario_id
        }, {
            url: urlOverride,
            signal: params.signal,
            timeout: params.timeout ?? CONFIG.timeoutObtenerMs
        });
    }

    /**
     * @param {Object} params  { mensaje_id, id, adjunto_id, indice, nombre, usuario_id, signal, timeout }
     */
    function obtenerAdjunto(params = {}, urlOverride = null) {
        return enviarPeticion('descargar_adjunto_ionos', {
            mensaje_id: params.mensaje_id,
            id: params.id,
            adjunto_id: params.adjunto_id,
            indice: params.indice,
            nombre: params.nombre,
            usuario_id: params.usuario_id
        }, {
            url: urlOverride,
            signal: params.signal,
            timeout: params.timeout ?? CONFIG.timeoutAdjuntoMs
        });
    }

    /**
     * @param {Object} params  { carpeta, limite, forzar, usuario_id, signal, timeout }
     */
    function sincronizar(params = {}, urlOverride = null) {
        return enviarPeticion('sincronizar_ionos', {
            carpeta: normalizarCarpeta(params.carpeta),
            limite: normalizarLimite(params.limite),
            forzar: params.forzar ? 1 : 0,
            usuario_id: params.usuario_id
        }, {
            url: urlOverride,
            signal: params.signal,
            timeout: params.timeout ?? CONFIG.timeoutSincronizarMs
        });
    }

    /**
     * @param {Object} params  { limite, forzar, usuario_id, signal, timeout }
     */
    function sincronizarTodas(params = {}, urlOverride = null) {
        return enviarPeticion('sincronizar_todas', {
            limite: normalizarLimite(params.limite),
            forzar: params.forzar ? 1 : 0,
            usuario_id: params.usuario_id
        }, {
            url: urlOverride,
            signal: params.signal,
            timeout: params.timeout ?? CONFIG.timeoutSincronizarTodasMs
        });
    }

    return {
        configurar,
        enviarPeticion,
        listar,
        obtener,
        obtenerAdjunto,
        sincronizar,
        sincronizarTodas,
        esAbortado
    };

})(window, jQuery);