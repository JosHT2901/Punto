(function (window, $) {
    'use strict';

    const jq = $ || window.jQuery;
    const Svc = window.EnviarCorreoService = window.EnviarCorreoService || {};
    const CAMPOS_DEST = ['para', 'cc', 'cco', 'replyTo'];

    Object.assign(Svc, {
        obtenerComposer() {
            const borr = window.BorradoresCorreoService;
            if (borr && typeof borr.obtenerComposer === 'function') {
                const c = borr.obtenerComposer();
                if (c) return c;
            }
            if (window.correoComposer && typeof window.correoComposer === 'object') return window.correoComposer;
            if (window.composer && typeof window.composer === 'object') return window.composer;

            // Búsqueda costosa: se ejecuta solo si no hay referencia directa y se cachea el resultado.
            for (const key of Object.keys(window)) {
                try {
                    const val = window[key];
                    const porClase = typeof CorreoComposerService === 'function' && val instanceof CorreoComposerService;
                    const porForma = val && typeof val === 'object' && val.state &&
                        Array.isArray(val.state.adjuntos) && typeof val._renderAdjuntos === 'function';
                    if (porClase || porForma) {
                        window.correoComposer = val;
                        return val;
                    }
                } catch (e) {}
            }
            return null;
        },

        _limpiarExcluidos() {
            if (!this.config.limpiarExcluidosAlEnviar) return;

            const composer = this.obtenerComposer();
            if (composer && typeof composer.limpiarExcluidos === 'function') {
                composer.limpiarExcluidos();
            } else {
                if (composer && composer.state) {
                    composer.state.correosSeleccionados = [];
                    composer.state.excluidos = [];
                    composer.state.correosExcluidos = [];
                    if (composer.state.recipients) {
                        CAMPOS_DEST.forEach((c) => { composer.state.recipients[c] = []; });
                    }
                }
                if (window.__gcRecipientsFallback) {
                    CAMPOS_DEST.forEach((c) => { window.__gcRecipientsFallback[c] = []; });
                }
                window.CorreosSeleccionadosActuales = [];
                window.CorreosExcluidosActuales = [];
                window.correosExcluidos = [];
                window.__gcExcluidos = [];
            }

            [window.ContactosChipsService, window.BorradoresCorreoService].forEach((svc) => {
                if (!svc) return;
                if (typeof svc.limpiarExcluidos === 'function') svc.limpiarExcluidos();
                else if (typeof svc.resetExcluidos === 'function') svc.resetExcluidos();
                else if (Array.isArray(svc.excluidos)) svc.excluidos.length = 0;
                else if (svc.excluidos instanceof Set) svc.excluidos.clear();
            });

            jq('#gcListaExcluidos, #gcExcluidos, [data-excluidos], .gc-chip-excluido, .gc-excluido').each(function () {
                const $el = jq(this);
                if ($el.is('.gc-chip-excluido, .gc-excluido')) $el.remove();
                else $el.empty();
            });

            this._log('Excluidos y destinatarios limpiados', { correosExcluidos: window.CorreosExcluidosActuales });
        },

        _establecerEstadoEnviando(activo) {
            const $botones = jq('#gcBtnSend, #gcBtnEnviar, [data-accion="enviar-correo"], [data-action="send"]');
            const $indicador = jq('#gcEstadoEnvio, #gcLoaderEnvio, [data-estado-envio]');
            const textoCarga = this.config.textoEnviando || 'Enviando correo...';

            if (activo) {
                this._estadoBotones = [];
                $botones.each((idx, el) => {
                    const $btn = jq(el);
                    this._estadoBotones.push({ el, html: $btn.html(), disabled: Boolean($btn.prop('disabled')) });
                    $btn.prop('disabled', true).addClass('is-loading');

                    const $spanTexto = $btn.find('.gc-btn-text, .btn-text').first();
                    if ($spanTexto.length) $spanTexto.text(textoCarga);
                    else if (!$btn.children().length) $btn.text(textoCarga);
                });
                if ($indicador.length) $indicador.text(textoCarga).removeClass('d-none').show();
            } else {
                this._estadoBotones.forEach((item) => {
                    jq(item.el).html(item.html).prop('disabled', item.disabled).removeClass('is-loading');
                });
                this._estadoBotones = [];
                if ($indicador.length) $indicador.text('').addClass('d-none').hide();
            }
        },

        _registrarUnload() {
            if (this._beforeUnloadBound) return;
            this._beforeUnloadBound = true;

            const self = this;
            window.addEventListener('beforeunload', function (e) {
                if (!self._enviando) return;
                const mensaje = self.config.textoEnviando || 'Enviando correo...';
                e.preventDefault();
                e.returnValue = mensaje;
                return mensaje;
            });
        },

        obtenerDatosDesdeComposer() {
            const service = window.BorradoresCorreoService;
            const archivosBinarios = this._extraerArchivosBinarios([], true);
            const adjuntosGuardados = this._extraerAdjuntosGuardados([], true);
            const clave = (f) => `${f.name}|${f.size}|${f.lastModified || 0}`;

            if (service && typeof service.construirPayload === 'function') {
                const payload = service.construirPayload() || {};
                const rec = payload.recipients || {};

                if (Array.isArray(payload.adjuntos)) {
                    const existentes = new Set(archivosBinarios.map(clave));
                    this._extraerArchivosBinarios(payload.adjuntos, false).forEach((f) => {
                        if (!existentes.has(clave(f))) archivosBinarios.push(f);
                    });
                }

                if (!adjuntosGuardados.length && Array.isArray(payload.adjuntos)) {
                    adjuntosGuardados.push(...this._extraerAdjuntosGuardados(payload.adjuntos.filter((a) => a && a.guardado), false));
                }

                return {
                    borrador_id: payload.borrador_id || '',
                    asunto: payload.asunto || '',
                    cuerpo_html: this._sanitizarHtmlParaEnvio(payload.cuerpo_html || ''),
                    recipients: {
                        para: this._normalizarSoloCorreos(rec.para),
                        cc: this._normalizarSoloCorreos(rec.cc),
                        cco: this._normalizarSoloCorreos(rec.cco)
                    },
                    adjuntosGuardados,
                    archivosBinarios,
                    origen: 'composer'
                };
            }

            const $aside = jq('#gcComposerAside').last();
            const $scope = $aside.length ? $aside : jq(document);
            const asunto = String($scope.find('#gcAsunto, [name="asunto"], #asuntoCorreo').first().val() || '').trim();
            const $editor = $scope.find('#gcCuerpo, .gc-rich-editor, #gcCuerpoHtml, #gcEditorCorreo, [contenteditable="true"]').first();
            const cuerpoHtml = $editor.length
                ? this._sanitizarHtmlParaEnvio(String($editor.is('textarea, input') ? ($editor.val() || '') : ($editor.html() || '')))
                : '';
            const borradorId = String($scope.find('#gcBorradorId, [name="borrador_id"]').first().val() || '').trim();
            const fallback = window.__gcRecipientsFallback || {};

            return {
                borrador_id: borradorId,
                asunto,
                cuerpo_html: cuerpoHtml,
                recipients: {
                    para: this._normalizarSoloCorreos(fallback.para),
                    cc: this._normalizarSoloCorreos(fallback.cc),
                    cco: this._normalizarSoloCorreos(fallback.cco)
                },
                adjuntosGuardados,
                archivosBinarios,
                origen: 'composer'
            };
        }
    });
})(window, window.jQuery);
