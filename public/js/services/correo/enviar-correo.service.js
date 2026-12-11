(function (window, $) {
    'use strict';

    const jq = $ || window.jQuery;
    const Svc = window.EnviarCorreoService = window.EnviarCorreoService || {};

    Object.assign(Svc, {
        _peticionPost(postObj, archivosBinarios = []) {
            const url = this.config.urlEnviar;

            if (Array.isArray(archivosBinarios) && archivosBinarios.length > 0) {
                const fd = this._construirFormData(postObj, archivosBinarios);
                return new Promise((resolve, reject) => {
                    jq.ajax({ url, method: 'POST', data: fd, processData: false, contentType: false, dataType: 'json' })
                        .done(resolve).fail(reject);
                });
            }

            if (window.AjaxService && typeof window.AjaxService.enviar === 'function') {
                // Promise.resolve garantiza .catch/.finally aunque AjaxService devuelva un thenable de jQuery.
                return Promise.resolve(window.AjaxService.enviar(url, postObj, false));
            }

            return new Promise((resolve, reject) => {
                jq.ajax({ url, method: 'POST', data: postObj, dataType: 'json' }).done(resolve).fail(reject);
            });
        },

        validarEnvio(datos) {
            const para = (datos.recipients && datos.recipients.para) || [];
            if (!para.length) {
                return { valido: false, mensaje: 'Agrega al menos un correo en "Para".' };
            }
            if (para.some((correo) => !this._esCorreoValido(correo))) {
                return { valido: false, mensaje: 'Hay uno o más correos inválidos en "Para".' };
            }
            return { valido: true };
        },

        enviar(opciones = {}) {
            const self = this;
            if (this._enviando) {
                const msg = 'Ya hay un envío en proceso.';
                self._log('Bloqueado por envío en proceso', msg);
                return Promise.reject({ ok: false, mensaje: msg });
            }

            const origen = opciones._origen || 'directo';
            const raw = opciones.recipients || {};

            const recipients = {
                para: this._normalizarSoloCorreos(raw.para ?? opciones.para ?? opciones.to ?? opciones.destinatarios ?? opciones.destinatario_email ?? []),
                cc: this._normalizarSoloCorreos(raw.cc ?? opciones.cc ?? []),
                cco: this._normalizarSoloCorreos(raw.cco ?? opciones.cco ?? opciones.bcc ?? [])
            };

            const entradaAdjuntos = opciones.adjuntos || opciones.archivos || [];
            const archivosBinarios = this._extraerArchivosBinarios(entradaAdjuntos, false);
            const adjuntosGuardados = [
                ...this._extraerAdjuntosGuardados(Array.isArray(opciones.adjuntosGuardados) ? opciones.adjuntosGuardados : [], false),
                ...this._extraerAdjuntosGuardados(entradaAdjuntos, false)
            ];

            const htmlBruto = String(opciones.cuerpo_html ?? opciones.cuerpoHtml ?? opciones.cuerpo ?? opciones.html ?? '');

            const datos = {
                borrador_id: opciones.borrador_id != null ? String(opciones.borrador_id).trim() : '',
                asunto: String(opciones.asunto ?? opciones.subject ?? '').trim(),
                cuerpo_html: this._sanitizarHtmlParaEnvio(htmlBruto),
                recipients,
                variables: opciones.variables && typeof opciones.variables === 'object' ? opciones.variables : null,
                adjuntosGuardados,
                archivosBinarios,
                origen
            };

            self._log('Preparando envío', {
                origen,
                url: this.config.urlEnviar,
                borrador_id: datos.borrador_id,
                asunto: datos.asunto,
                recipients: datos.recipients,
                archivosBinarios: datos.archivosBinarios.map((f) => ({ name: f.name, size: f.size, type: f.type })),
                adjuntosGuardados: datos.adjuntosGuardados
            });

            const validacion = this.validarEnvio(datos);
            if (!validacion.valido) {
                const errValidacion = { ok: false, validacion: true, mensaje: validacion.mensaje };
                self._log('Validación fallida', errValidacion);
                self._mostrarAlerta(errValidacion.mensaje, 'warning');
                jq(document).trigger('gc:correo:error', [errValidacion, datos]);
                return Promise.reject(errValidacion);
            }

            const accion = opciones.accion || this.config.accionEnviar;
            const postObj = {
                accion,
                ejecutar: accion,
                borrador_id: datos.borrador_id,
                asunto: datos.asunto,
                cuerpo_html: datos.cuerpo_html,
                cuerpoHtml: datos.cuerpo_html,
                recipients_para: JSON.stringify(datos.recipients.para),
                recipients_cc: JSON.stringify(datos.recipients.cc),
                recipients_cco: JSON.stringify(datos.recipients.cco),
                adjuntos_guardados: JSON.stringify(datos.adjuntosGuardados)
            };
            if (datos.variables) postObj.variables = JSON.stringify(datos.variables);

            this._enviando = true;
            this._registrarUnload();
            this._establecerEstadoEnviando(true);
            jq(document).trigger('gc:correo:enviando', [datos]);

            return this._peticionPost(postObj, datos.archivosBinarios)
                .then(function (resp) {
                    self._log('Respuesta del servidor', resp);
                    const diag = (resp && resp.data && resp.data.diag_prueba) || (resp && resp.diag_prueba);
                    if (diag) self._log('Diagnóstico PHP (diag_prueba)', diag);

                    if (resp && (resp.ok === false || resp.status === false)) {
                        return Promise.reject(resp);
                    }

                    self._limpiarExcluidos();
                    self._limpiarVariablesAdjuntos();

                    const borr = window.BorradoresCorreoService;
                    if (borr && typeof borr.cancelarAutoGuardado === 'function') borr.cancelarAutoGuardado();

                    const mensajeResp = (resp && (resp.mensaje || resp.message))
                        ? String(resp.mensaje || resp.message)
                        : (datos.recipients.para.length > 1 ? self.config.textoEnviados : self.config.textoEnviado);

                    self._mostrarAlerta(mensajeResp, 'success');
                    jq(document).trigger('gc:correo:enviado', [resp, datos]);
                    return resp;
                })
                .catch(function (err) {
                    self._log('Error en envío', err);
                    self._mostrarAlerta(self._mensajeError(err), 'error');
                    jq(document).trigger('gc:correo:error', [err, datos]);
                    return Promise.reject(err);
                })
                .finally(function () {
                    self._enviando = false;
                    self._establecerEstadoEnviando(false);
                });
        },

        enviarDesdeComposer(extra = {}) {
            const borr = window.BorradoresCorreoService;
            if (borr && typeof borr.cancelarAutoGuardado === 'function') borr.cancelarAutoGuardado();

            const desdeComposer = this.obtenerDatosDesdeComposer();
            const entrada = extra.adjuntos || extra.archivos || [];
            const archivosExtra = this._extraerArchivosBinarios(entrada, false);
            const guardadosExtra = [
                ...(Array.isArray(extra.adjuntosGuardados) ? extra.adjuntosGuardados : []),
                ...this._extraerAdjuntosGuardados(entrada, false)
            ];

            const merged = Object.assign({}, desdeComposer, extra, {
                recipients: Object.assign({}, desdeComposer.recipients, extra.recipients || {}),
                adjuntos: archivosExtra.length ? archivosExtra : desdeComposer.archivosBinarios,
                adjuntosGuardados: guardadosExtra.length ? guardadosExtra : desdeComposer.adjuntosGuardados,
                _origen: 'composer'
            });

            this._log('Datos obtenidos del composer', merged);
            return this.enviar(merged);
        },

        enviarDirecto(opciones = {}) {
            return this.enviar(Object.assign({}, opciones, { _origen: 'directo' }));
        },

        iniciar(configCustom = {}) {
            const self = this;
            jq.extend(true, this.config, configCustom || {});
            this._registrarUnload();

            jq(document)
                .off('click.gcEnviarCorreoBtn')
                .on('click.gcEnviarCorreoBtn', '#gcBtnSend, #gcBtnEnviar, [data-accion="enviar-correo"], [data-action="send"]', function (e) {
                    e.preventDefault();
                    self.enviarDesdeComposer().catch(function (err) {
                        console.error('[EnviarCorreoService] Error al enviar el correo:', err);
                    });
                });
        },

        pruebas: {
            ejecutar(opciones = {}) {
                const svc = window.EnviarCorreoService;
                const resultados = [];
                const assert = (nombre, condicion, detalle = '') => {
                    resultados.push({ prueba: nombre, ok: Boolean(condicion), detalle });
                };

                assert('Validar sin "Para" rechaza', svc.validarEnvio({ recipients: { para: [] } }).valido === false);

                const correosNorm = svc._normalizarSoloCorreos([
                    'Juan <JUAN@ejemplo.com>',
                    { email: 'juan@ejemplo.com' },
                    { email: 'invalido@excluido.com', excluido: true },
                    'ana@ejemplo.com'
                ]);
                assert('Normalizar correos deduplica y omite excluidos',
                    correosNorm.length === 2 && correosNorm[0] === 'JUAN@ejemplo.com' && correosNorm[1] === 'ana@ejemplo.com',
                    JSON.stringify(correosNorm));

                const htmlSaneado = svc._sanitizarHtmlParaEnvio(
                    '<div class="gc-inline-img-wrap is-align-center"><div class="gc-img-toolbar"><button data-img-size="small">P</button><button data-img-size="medium">M</button><button data-img-size="original">G</button></div><img src="data:image/png;base64,AA==" class="gc-img-small"></div>'
                );
                assert('Sanitizar HTML elimina toolbar y botones P/M/G',
                    !htmlSaneado.includes('gc-img-toolbar') && !htmlSaneado.includes('data-img-size'), htmlSaneado);

                const archivoPrueba = typeof File !== 'undefined'
                    ? new File(['contenido prueba'], 'prueba.txt', { type: 'text/plain' })
                    : null;
                const binarios = svc._extraerArchivosBinarios([{ file: archivoPrueba }, archivoPrueba], false);
                assert('Extraer binarios deduplica File', !archivoPrueba || binarios.length === 1);

                const guardados = svc._extraerAdjuntosGuardados([
                    { nombre: 'doc.pdf', ruta_relativa: 'storage/borradores/1/2/adjuntos/doc.pdf', guardado: true },
                    { nombre: 'nuevo.pdf', guardado: false }
                ], false);
                assert('Extraer guardados conserva ruta relativa',
                    guardados.length === 1 && guardados[0].ruta_relativa === 'storage/borradores/1/2/adjuntos/doc.pdf');

                const fd = svc._construirFormData(
                    { accion: 'enviar_correo', asunto: 'Test', recipients_para: '["a@b.com"]' },
                    archivoPrueba ? [archivoPrueba] : []
                );
                const entriesAdj = typeof fd.getAll === 'function' ? fd.getAll('adjuntos[]') : [];
                assert('FormData incluye adjuntos[]',
                    typeof fd.getAll !== 'function' || entriesAdj.length === (archivoPrueba ? 1 : 0));

                const datosComposer = svc.obtenerDatosDesdeComposer();
                assert('obtenerDatosDesdeComposer devuelve estructura válida', Boolean(datosComposer && datosComposer.recipients));

                console.table(resultados);

                if (opciones.enviarReal && opciones.para) {
                    return svc.enviarDirecto({
                        para: opciones.para,
                        asunto: opciones.asunto || 'Prueba EnviarCorreoService',
                        cuerpo_html: opciones.cuerpo_html || '<p>Correo de prueba automático.</p>',
                        adjuntos: opciones.adjuntos || (archivoPrueba ? [archivoPrueba] : []),
                        adjuntosGuardados: opciones.adjuntosGuardados || []
                    }).then((resp) => ({ resultados, envioReal: resp }));
                }

                return { ok: resultados.every((r) => r.ok), resultados };
            }
        }
    });
})(window, window.jQuery);
