(function (window, $) {
    'use strict';

    window.__gcArchivosAdjuntos = Array.isArray(window.__gcArchivosAdjuntos) ? window.__gcArchivosAdjuntos : [];
    window.__gcImagenesAdjuntas = Array.isArray(window.__gcImagenesAdjuntas) ? window.__gcImagenesAdjuntas : [];

    const esBinario = (obj) => Boolean(obj) && (
        (typeof File !== 'undefined' && obj instanceof File) ||
        (typeof Blob !== 'undefined' && obj instanceof Blob && typeof obj.size === 'number')
    );

    const BorradoresCorreoService = {
        config: {
            urlBorradores: '../../../src/controllers/php/controllers/borradores.php',
            debounceMs: 1200,
            autoGuardar: true
        },

        _timerAutoGuardar: null,
        _peticionActivaId: 0,   // se incrementa solo al reiniciar el estado local
        _guardando: false,
        _ultimoSnapshot: '',
        _cola: Promise.resolve(),
        _adjuntosCargados: false,

        obtenerComposer() {
            if (window.correoComposer && typeof window.correoComposer === 'object') {
                return window.correoComposer;
            }
            if (window.composer && typeof window.composer === 'object') {
                return window.composer;
            }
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

        _obtenerContenedorComposer() {
            const composer = this.obtenerComposer();
            if (composer && composer.$aside && composer.$aside.length) {
                return composer.$aside;
            }
            const $aside = $('#gcComposerAside').last();
            return $aside.length ? $aside : $(document);
        },

        _respuestaConError(resp) {
            if (!resp || typeof resp !== 'object') return false;
            if (resp.ok === false || resp.success === false || resp.status === false) return true;
            if (typeof resp.status === 'string' && /^(error|fail|failed)$/i.test(resp.status)) return true;
            return false;
        },

        _mensajeError(err) {
            const r = err && err.responseJSON;
            const msg = err && (err.mensaje || err.message || (r && (r.mensaje || r.message)) || err.statusText);
            return msg ? String(msg) : 'No se pudo guardar el borrador.';
        },

        obtenerDestinatariosCampo(fieldKey) {
            const composer = this.obtenerComposer();
            const desdeState = (composer && composer.state && composer.state.recipients && Array.isArray(composer.state.recipients[fieldKey]))
                ? composer.state.recipients[fieldKey]
                : [];
            const desdeFallback = (window.__gcRecipientsFallback && Array.isArray(window.__gcRecipientsFallback[fieldKey]))
                ? window.__gcRecipientsFallback[fieldKey]
                : [];

            const mapa = new Map();
            [...desdeState, ...desdeFallback].forEach((item) => {
                if (!item) return;
                const email = String(
                    typeof item === 'string' ? item : (item.email || item.correo || item.mail || item.valor || '')
                ).trim();
                if (!email) return;
                const clave = email.toLowerCase();
                if (!mapa.has(clave)) {
                    const nombre = typeof item === 'string' ? '' : String(item.nombre || item.name || '').trim();
                    mapa.set(clave, {
                        nombre,
                        email,
                        valido: typeof item === 'object' && typeof item.valido === 'boolean'
                            ? item.valido
                            : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
                    });
                }
            });

            return Array.from(mapa.values());
        },

        obtenerAsunto() {
            const $scope = this._obtenerContenedorComposer();
            const $asunto = $scope.find('#gcAsunto, [name="asunto"], #asuntoCorreo').first();
            if ($asunto.length) {
                return String($asunto.val() || '').trim();
            }

            const composer = this.obtenerComposer();
            if (composer && composer.state && typeof composer.state.asunto === 'string') {
                return composer.state.asunto.trim();
            }
            return '';
        },

        obtenerCuerpoHtml() {
            const composer = this.obtenerComposer();
            if (composer && composer.$editor && composer.$editor.length) {
                const el = composer.$editor[0];
                return el.tagName === 'TEXTAREA' || el.tagName === 'INPUT'
                    ? String(el.value || '')
                    : String(el.innerHTML || '');
            }

            const $scope = this._obtenerContenedorComposer();
            const $editor = $scope.find('#gcCuerpo, .gc-rich-editor, #gcCuerpoHtml, #gcEditorCorreo, [contenteditable="true"]').first();
            if ($editor.length) {
                return $editor.is('textarea, input') ? String($editor.val() || '') : String($editor.html() || '');
            }

            if (composer && composer.state && typeof composer.state.cuerpoHtml === 'string') {
                return composer.state.cuerpoHtml;
            }
            return '';
        },

        /** Archivos nuevos (aún no subidos al borrador). Las imágenes en línea viajan dentro del HTML. */
        obtenerArchivosBinarios() {
            const composer = this.obtenerComposer();
            const archivos = [];
            const vistos = new Set();

            const agregarSiValido = (candidato) => {
                if (candidato && candidato.enLinea) return;
                const fileObj = [candidato, candidato && candidato.file, candidato && candidato.archivo, candidato && candidato.rawFile]
                    .find(esBinario);
                if (!fileObj) return;
                const clave = `${fileObj.name || 'archivo'}|${fileObj.size || 0}|${fileObj.lastModified || 0}`;
                if (vistos.has(clave)) return;
                vistos.add(clave);
                archivos.push(fileObj);
            };

            if (Array.isArray(window.__gcArchivosAdjuntos)) {
                window.__gcArchivosAdjuntos.forEach(agregarSiValido);
            }

            if (composer && composer.state) {
                [
                    composer.state.adjuntos,
                    composer.state.adjuntosPendientes,
                    composer.state.archivos,
                    composer.state.archivosAdjuntos,
                    composer.state.files
                ].forEach((lista) => {
                    if (Array.isArray(lista)) lista.forEach(agregarSiValido);
                });
            }

            const $scope = this._obtenerContenedorComposer();
            const $fileInput = $scope.find('#gcFileInput, [type="file"].gc-file-input').first();
            if ($fileInput.length && $fileInput[0].files && $fileInput[0].files.length) {
                Array.from($fileInput[0].files).forEach(agregarSiValido);
            }

            return archivos;
        },

        obtenerImagenesInline(cuerpoHtml = '') {
            const html = String(cuerpoHtml || '');
            const resultado = [];
            const idsPresentes = new Set();

            if (html && /<img\b/i.test(html)) {
                const temp = document.createElement('div');
                temp.innerHTML = html;

                Array.from(temp.querySelectorAll('img')).forEach((img, idx) => {
                    const wrap = img.closest ? img.closest('.gc-inline-img-wrap') : null;
                    const imgId = wrap ? String(wrap.getAttribute('data-img-id') || '') : '';
                    if (imgId) idsPresentes.add(imgId);

                    const src = String(img.getAttribute('src') || '');
                    const esDataUrl = /^data:image\/([a-zA-Z0-9+.-]+);base64,/i.test(src);
                    resultado.push({
                        id: imgId || null,
                        alt: String(img.getAttribute('alt') || `imagen_${idx + 1}`),
                        esDataUrl,
                        src: esDataUrl ? src.slice(0, 64) : src
                    });
                });
            }

            // Solo las imágenes que siguen en el cuerpo (las borradas no se reportan).
            if (Array.isArray(window.__gcImagenesAdjuntas)) {
                window.__gcImagenesAdjuntas.forEach((reg, idx) => {
                    if (!reg || (reg.id && idsPresentes.has(reg.id))) return;
                    if (!html) return;
                    const src = String(reg.src || '');
                    const esDataUrl = /^data:image\/([a-zA-Z0-9+.-]+);base64,/i.test(src);
                    resultado.push({
                        id: reg.id || null,
                        alt: String(reg.nombre || `imagen_${idx + 1}`),
                        esDataUrl,
                        src: esDataUrl ? src.slice(0, 64) : src
                    });
                });
            }

            return resultado;
        },

        obtenerAdjuntos() {
            const composer = this.obtenerComposer();
            const lista = [];
            const vistos = new Set();

            const pushAdj = (item) => {
                if (!item) return;
                const clave = `${String(item.id || '')}|${String(item.nombre || '')}|${Number(item.tamano || 0)}|${Boolean(item.guardado)}`;
                if (vistos.has(clave)) return;
                vistos.add(clave);
                lista.push(item);
            };

            if (composer && composer.state && Array.isArray(composer.state.adjuntosGuardados)) {
                composer.state.adjuntosGuardados.forEach((a) => {
                    if (!a) return;
                    pushAdj({
                        id: a.id || a.adjunto_id || null,
                        nombre: a.name || a.nombre || a.nombre_original || 'archivo',
                        nombre_guardado: a.nombre_guardado || '',
                        tamano: Number(a.size || a.tamano || a.tamano_bytes || 0),
                        tipo: a.type || a.tipo || a.mime_type || '',
                        ruta_relativa: a.ruta_relativa || '',
                        url: a.url || a.url_publica || '',
                        es_inline: Boolean(a.es_inline),
                        guardado: true
                    });
                });
            }

            const fuenteNuevos = (Array.isArray(window.__gcArchivosAdjuntos) && window.__gcArchivosAdjuntos.length)
                ? window.__gcArchivosAdjuntos
                : ((composer && composer.state && Array.isArray(composer.state.adjuntos)) ? composer.state.adjuntos : []);

            fuenteNuevos.forEach((a) => {
                if (!a || a.enLinea) return;
                const fileObj = a.file ? a.file : a;
                pushAdj({
                    id: a.id || a.adjunto_id || null,
                    nombre: (fileObj && fileObj.name) || a.name || a.nombre || 'archivo',
                    tamano: Number((fileObj && fileObj.size) || a.size || a.tamano || 0),
                    tipo: (fileObj && fileObj.type) || a.type || a.tipo || '',
                    es_inline: false,
                    guardado: false
                });
            });

            return lista;
        },

        /** Adjuntos ya guardados en el servidor, con lo mínimo para que éste sepa cuáles se conservan. */
        _obtenerGuardadosParaServidor() {
            const composer = this.obtenerComposer();
            const l = composer && composer.state && Array.isArray(composer.state.adjuntosGuardados)
                ? composer.state.adjuntosGuardados : [];
            return l.filter(Boolean).map((a) => ({
                id: a.id || a.adjunto_id || null,
                nombre: a.nombre || a.nombre_original || a.name || '',
                ruta_relativa: a.ruta_relativa || '',
                es_inline: Boolean(a.es_inline)
            }));
        },

        obtenerBorradorId() {
            const composer = this.obtenerComposer();
            if (composer && composer.state && composer.state.borradorId) {
                return String(composer.state.borradorId).trim();
            }
            const $scope = this._obtenerContenedorComposer();
            const $inputId = $scope.find('#gcBorradorId, [name="borrador_id"]').first();
            const val = $inputId.length ? String($inputId.val() || '').trim() : '';
            return val || null;
        },

        establecerBorradorId(id) {
            const limpio = id ? String(id).trim() : null;
            const composer = this.obtenerComposer();
            if (composer) {
                if (!composer.state) composer.state = {};
                composer.state.borradorId = limpio;
            }
            const $scope = this._obtenerContenedorComposer();
            const $inputId = $scope.find('#gcBorradorId, [name="borrador_id"]').first();
            if ($inputId.length) {
                $inputId.val(limpio || '');
            }
        },

        construirPayload() {
            const asunto = this.obtenerAsunto();
            const cuerpoHtml = this.obtenerCuerpoHtml();
            const adjuntos = this.obtenerAdjuntos();
            const imagenesInline = this.obtenerImagenesInline(cuerpoHtml);

            const composer = this.obtenerComposer();
            if (composer) {
                if (!composer.state) composer.state = {};
                composer.state.asunto = asunto;
                composer.state.cuerpoHtml = cuerpoHtml;
            }

            const recipients = {
                para: this.obtenerDestinatariosCampo('para'),
                cc: this.obtenerDestinatariosCampo('cc'),
                cco: this.obtenerDestinatariosCampo('cco'),
                replyTo: this.obtenerDestinatariosCampo('replyTo')
            };

            return {
                borrador_id: this.obtenerBorradorId() || '',
                asunto,
                cuerpo_html: cuerpoHtml,
                cuerpoHtml,
                adjuntos,
                imagenes_inline: imagenesInline,
                recipients,
                recipients_para: JSON.stringify(recipients.para),
                recipients_cc: JSON.stringify(recipients.cc),
                recipients_cco: JSON.stringify(recipients.cco),
                recipients_reply_to: JSON.stringify(recipients.replyTo)
            };
        },

        construirPostAjax(accion, payload) {
            const post = {
                accion,
                borrador_id: payload.borrador_id || '',
                asunto: payload.asunto,
                cuerpo_html: payload.cuerpo_html,
                cuerpoHtml: payload.cuerpo_html,
                adjuntos_meta: JSON.stringify(payload.adjuntos || []),
                imagenes_inline: JSON.stringify(payload.imagenes_inline || []),
                recipients_para: payload.recipients_para,
                recipients_cc: payload.recipients_cc,
                recipients_cco: payload.recipients_cco,
                recipients_reply_to: payload.recipients_reply_to
            };

            // Solo cuando el estado de adjuntos del borrador ya se cargó: así el servidor
            // puede eliminar los que el usuario quitó sin borrar nada por error.
            if (this._adjuntosCargados && payload.borrador_id) {
                post.adjuntos_guardados = JSON.stringify(this._obtenerGuardadosParaServidor());
            }
            return post;
        },

        _formDataDesdeObjeto(campos, archivosBinarios = []) {
            const fd = new FormData();
            Object.keys(campos).forEach((key) => {
                const val = campos[key];
                fd.append(key, val === null || val === undefined ? '' : String(val));
            });
            archivosBinarios.forEach((file) => {
                fd.append('adjuntos[]', file, file.name || 'adjunto');
            });
            return fd;
        },

        construirFormData(accion, payload, archivosBinarios = []) {
            return this._formDataDesdeObjeto(this.construirPostAjax(accion, payload), archivosBinarios);
        },

        tieneContenidoUtil(payload) {
            const p = payload || this.construirPayload();
            const totalDestinatarios =
                (p.recipients && p.recipients.para ? p.recipients.para.length : 0) +
                (p.recipients && p.recipients.cc ? p.recipients.cc.length : 0) +
                (p.recipients && p.recipients.cco ? p.recipients.cco.length : 0) +
                (p.recipients && p.recipients.replyTo ? p.recipients.replyTo.length : 0);

            const htmlSinVacios = String(p.cuerpo_html || '')
                .replace(/<br\s*\/?>/gi, '')
                .replace(/<div><br\s*\/?><\/div>/gi, '')
                .replace(/<p><br\s*\/?><\/p>/gi, '')
                .trim();

            const textoLimpio = htmlSinVacios
                .replace(/<[^>]*>/g, ' ')
                .replace(/&nbsp;/gi, ' ')
                .trim();

            const tieneElementosEnriquecidos = /<(img|video|audio|table|blockquote|ul|ol|a)\b/i.test(htmlSinVacios);
            const tieneAdjuntos = (Array.isArray(p.adjuntos) && p.adjuntos.length > 0) ||
                this.obtenerArchivosBinarios().length > 0;

            return Boolean(
                String(p.asunto || '').trim() ||
                textoLimpio ||
                tieneElementosEnriquecidos ||
                totalDestinatarios > 0 ||
                tieneAdjuntos
            );
        },

        _enviarAjax(data, archivosBinarios = []) {
            const url = this.config.urlBorradores;

            if (Array.isArray(archivosBinarios) && archivosBinarios.length > 0) {
                const formData = this._formDataDesdeObjeto(data, archivosBinarios);
                return new Promise((resolve, reject) => {
                    $.ajax({
                        url,
                        method: 'POST',
                        data: formData,
                        processData: false,
                        contentType: false,
                        dataType: 'json'
                    }).done(resolve).fail(reject);
                });
            }

            if (window.AjaxService && typeof window.AjaxService.enviar === 'function') {
                return Promise.resolve(window.AjaxService.enviar(url, data, false));
            }

            return new Promise((resolve, reject) => {
                $.ajax({ url, method: 'POST', data, dataType: 'json' }).done(resolve).fail(reject);
            });
        },

        /**
         * Aplica la respuesta del servidor.
         * `enviados` son los archivos que ESTA petición subió: solo esos se quitan de los pendientes,
         * así los que el usuario agregó mientras tanto no se pierden.
         */
        _aplicarRespuestaGuardado(resp, enviados = []) {
            const data = resp && resp.data && typeof resp.data === 'object' ? resp.data : resp;
            if (!data || typeof data !== 'object') return;

            const composer = this.obtenerComposer();
            const enviadosSet = new Set(enviados);
            const esEnviado = (a) => enviadosSet.has(a && a.file ? a.file : a);

            if (typeof data.cuerpo_html === 'string') {
                if (composer) {
                    if (!composer.state) composer.state = {};
                    composer.state.cuerpoHtml = data.cuerpo_html;
                }
                const $scope = this._obtenerContenedorComposer();
                const $editor = $scope.find('#gcCuerpo, .gc-rich-editor, #gcCuerpoHtml, #gcEditorCorreo, [contenteditable="true"]').first();
                if ($editor.length && !$editor.is(':focus')) {
                    if ($editor.is('textarea, input')) {
                        $editor.val(data.cuerpo_html);
                    } else {
                        $editor.html(data.cuerpo_html);
                        if (composer && typeof composer._asegurarToolbarsImagenes === 'function') {
                            composer._asegurarToolbarsImagenes();
                        }
                    }
                }
            }

            if (!composer || !composer.state) return;

            const servidorAdjuntos = Array.isArray(data.adjuntos) ? data.adjuntos : null;
            if (!servidorAdjuntos) {
                // Sin lista del servidor no se da nada por guardado: los archivos siguen pendientes.
                return;
            }

            composer.state.adjuntosGuardados = servidorAdjuntos.map((a) => Object.assign({ listo: true, progreso: 100 }, a));
            this._adjuntosCargados = true;

            if (Array.isArray(composer.state.adjuntos)) {
                composer.state.adjuntos = composer.state.adjuntos.filter((a) => !esEnviado(a));
            }
            if (Array.isArray(window.__gcArchivosAdjuntos)) {
                window.__gcArchivosAdjuntos = window.__gcArchivosAdjuntos.filter((a) => !esEnviado(a));
            }

            if (typeof composer._renderAdjuntos === 'function') {
                composer._renderAdjuntos();
            }
        },

        _snapshot(payload) {
            return JSON.stringify({
                asunto: payload.asunto,
                cuerpo_html: payload.cuerpo_html,
                adjuntos: payload.adjuntos,
                recipients: payload.recipients
            });
        },

        /** Los guardados se ejecutan de uno en uno: evita borradores duplicados y respuestas descartadas. */
        guardar(opciones = {}) {
            const run = () => this._guardarInterno(opciones);
            const p = this._cola.then(run, run);
            this._cola = p.catch(() => {});
            return p;
        },

        _guardarInterno(opciones = {}) {
            const self = this;
            const forzar = Boolean(opciones.forzar);
            const payload = this.construirPayload();
            const archivosBinarios = this.obtenerArchivosBinarios();

            if (!forzar && !this.tieneContenidoUtil(payload)) {
                return Promise.resolve({ ok: false, omitido: true, motivo: 'sin_contenido' });
            }

            const snapshot = this._snapshot(payload);
            if (!forzar && archivosBinarios.length === 0 && snapshot === this._ultimoSnapshot && this.obtenerBorradorId()) {
                return Promise.resolve({
                    ok: true,
                    sinCambios: true,
                    borrador_id: this.obtenerBorradorId()
                });
            }

            const generacion = this._peticionActivaId;
            this._guardando = true;
            $(document).trigger('gc:borrador:guardando', [payload]);

            const postData = this.construirPostAjax('guardar_borrador', payload);

            return this._enviarAjax(postData, archivosBinarios)
                .then(function (resp) {
                    // El servidor responde HTTP 200 incluso con error: se valida el contenido.
                    if (self._respuestaConError(resp)) {
                        return Promise.reject(resp);
                    }
                    if (generacion !== self._peticionActivaId) return resp; // el composer se reinició

                    const nuevoId = resp && (
                        resp.borrador_id ||
                        resp.id ||
                        (resp.data && (resp.data.borrador_id || resp.data.id))
                    );
                    if (nuevoId) {
                        self.establecerBorradorId(nuevoId);
                    }

                    self._aplicarRespuestaGuardado(resp, archivosBinarios);

                    const payloadActualizado = self.construirPayload();
                    self._ultimoSnapshot = self._snapshot(payloadActualizado);

                    $(document).trigger('gc:borrador:guardado', [resp, payloadActualizado]);
                    return resp;
                })
                .catch(function (err) {
                    if (generacion === self._peticionActivaId) {
                        $(document).trigger('gc:borrador:error', [err, payload]);
                        // Con archivos o guardado manual el usuario debe enterarse; el autoguardado sin archivos es silencioso.
                        if (archivosBinarios.length > 0 || forzar) {
                            const svc = window.EnviarCorreoService;
                            if (svc && typeof svc._mostrarAlerta === 'function') {
                                svc._mostrarAlerta(self._mensajeError(err), 'error');
                            }
                        }
                    }
                    return Promise.reject(err);
                })
                .finally(function () {
                    if (generacion === self._peticionActivaId) {
                        self._guardando = false;
                    }
                });
        },

        programarAutoGuardado(delayMs = null) {
            const self = this;
            if (!this.config.autoGuardar) return;

            this.cancelarAutoGuardado();

            const espera = typeof delayMs === 'number' ? delayMs : this.config.debounceMs;
            this._timerAutoGuardar = setTimeout(function () {
                self._timerAutoGuardar = null;
                self.guardar().catch(function () { /* el error ya se notificó por evento */ });
            }, espera);
        },

        cancelarAutoGuardado() {
            if (this._timerAutoGuardar) {
                clearTimeout(this._timerAutoGuardar);
                this._timerAutoGuardar = null;
            }
        },

        cargarBorrador(borrador) {
            if (!borrador || typeof borrador !== 'object') return;

            const id = borrador.id || borrador.borrador_id || null;
            this.establecerBorradorId(id);

            window.__gcArchivosAdjuntos = [];
            window.__gcImagenesAdjuntas = [];

            const asunto = String(borrador.asunto || '');
            const cuerpoHtml = String(borrador.cuerpo_html || borrador.cuerpoHtml || '');
            const adjuntosGuardados = Array.isArray(borrador.adjuntos)
                ? borrador.adjuntos.map((a) => Object.assign({ listo: true, progreso: 100 }, a))
                : [];
            this._adjuntosCargados = Array.isArray(borrador.adjuntos);

            const parsearLista = (val) => {
                if (Array.isArray(val)) return val;
                if (typeof val === 'string' && val.trim()) {
                    try {
                        const parsed = JSON.parse(val);
                        return Array.isArray(parsed) ? parsed : [];
                    } catch (e) {
                        return [];
                    }
                }
                return [];
            };

            const campos = {
                para: parsearLista(borrador.recipients_para ?? (borrador.recipients && borrador.recipients.para)),
                cc: parsearLista(borrador.recipients_cc ?? (borrador.recipients && borrador.recipients.cc)),
                cco: parsearLista(borrador.recipients_cco ?? (borrador.recipients && borrador.recipients.cco)),
                replyTo: parsearLista(borrador.recipients_reply_to ?? (borrador.recipients && borrador.recipients.replyTo))
            };

            const composer = this.obtenerComposer();
            if (composer) {
                if (!composer.state) composer.state = {};
                composer.state.asunto = asunto;
                composer.state.cuerpoHtml = cuerpoHtml;
                composer.state.adjuntos = [];
                composer.state.adjuntosGuardados = adjuntosGuardados;
                if (!composer.state.recipients) composer.state.recipients = {};
                if (typeof composer._renderAdjuntos === 'function') {
                    composer._renderAdjuntos();
                }
            }

            if (!window.__gcRecipientsFallback) {
                window.__gcRecipientsFallback = {};
            }

            Object.keys(campos).forEach((campo) => {
                const lista = campos[campo];
                window.__gcRecipientsFallback[campo] = lista.slice();

                if (composer) {
                    composer.state.recipients[campo] = lista.slice();
                    if (lista.length > 0 && typeof composer._activarFilaCampo === 'function') {
                        composer._activarFilaCampo(campo);
                    }
                    if (typeof composer._renderChips === 'function') {
                        composer._renderChips(campo);
                    }
                } else if (window.ContactosChipsService) {
                    if (lista.length > 0 && typeof window.ContactosChipsService.activarFilaSiEstaOculta === 'function') {
                        window.ContactosChipsService.activarFilaSiEstaOculta(campo);
                    }
                    if (typeof window.ContactosChipsService.renderChips === 'function') {
                        window.ContactosChipsService.renderChips(campo);
                    }
                }
            });

            const $scope = this._obtenerContenedorComposer();
            const $asunto = $scope.find('#gcAsunto, [name="asunto"], #asuntoCorreo').first();
            if ($asunto.length) $asunto.val(asunto);

            const $editor = $scope.find('#gcCuerpo, .gc-rich-editor, #gcCuerpoHtml, #gcEditorCorreo, [contenteditable="true"]').first();
            if ($editor.length) {
                if ($editor.is('textarea, input')) {
                    $editor.val(cuerpoHtml);
                } else {
                    $editor.html(cuerpoHtml);
                    if (composer && typeof composer._asegurarToolbarsImagenes === 'function') {
                        composer._asegurarToolbarsImagenes();
                    }
                }
            }

            if (window.ContactosChipsService && typeof window.ContactosChipsService.guardarEnExcluidos === 'function') {
                window.ContactosChipsService.guardarEnExcluidos();
            }

            this._ultimoSnapshot = JSON.stringify({
                asunto,
                cuerpo_html: cuerpoHtml,
                adjuntos: this.obtenerAdjuntos(),
                recipients: {
                    para: this.obtenerDestinatariosCampo('para'),
                    cc: this.obtenerDestinatariosCampo('cc'),
                    cco: this.obtenerDestinatariosCampo('cco'),
                    replyTo: this.obtenerDestinatariosCampo('replyTo')
                }
            });
        },

        obtenerPorId(borradorId) {
            const self = this;
            if (!borradorId) {
                return Promise.reject({ ok: false, mensaje: 'borrador_id requerido' });
            }

            return this._enviarAjax({
                accion: 'obtener_borrador',
                borrador_id: borradorId,
                id: borradorId
            }).then(function (resp) {
                if (self._respuestaConError(resp)) {
                    return Promise.reject(resp);
                }
                const registro = (resp && resp.data && typeof resp.data === 'object') ? resp.data : resp;
                if (registro) {
                    self.cargarBorrador(registro);
                }
                return resp;
            });
        },

        _limpiarEstadoLocal() {
            this.cancelarAutoGuardado();
            this._peticionActivaId++;   // las respuestas en vuelo se ignoran
            this._guardando = false;
            this._ultimoSnapshot = '';
            this._adjuntosCargados = false;
            this._cola = Promise.resolve();
            this.establecerBorradorId(null);
            window.__gcArchivosAdjuntos = [];
            window.__gcImagenesAdjuntas = [];

            const $scope = this._obtenerContenedorComposer();
            $scope.find('#gcAsunto, [name="asunto"], #asuntoCorreo').val('');
            $scope.find('#gcFileInput, #gcImageInput').val('');
            const $editor = $scope.find('#gcCuerpo, .gc-rich-editor, #gcCuerpoHtml, #gcEditorCorreo, [contenteditable="true"]');
            $editor.each(function () {
                if ($(this).is('textarea, input')) {
                    $(this).val('');
                } else {
                    $(this).empty();
                }
            });

            window.__gcRecipientsFallback = { para: [], cc: [], cco: [], replyTo: [] };

            const composer = this.obtenerComposer();
            if (composer) {
                composer.state = {
                    ...(composer.state || {}),
                    borradorId: null,
                    asunto: '',
                    cuerpoHtml: '',
                    adjuntos: [],
                    adjuntosGuardados: [],
                    recipients: { para: [], cc: [], cco: [], replyTo: [] }
                };
                if (typeof composer._renderAdjuntos === 'function') {
                    composer._renderAdjuntos();
                }
                ['para', 'cc', 'cco', 'replyTo'].forEach((campo) => {
                    if (typeof composer._renderChips === 'function') {
                        composer._renderChips(campo);
                    }
                });
            }
        },

        eliminar(borradorId = null) {
            const self = this;
            const id = borradorId || this.obtenerBorradorId();

            this.cancelarAutoGuardado();

            if (!id) {
                this._limpiarEstadoLocal();
                return Promise.resolve({ ok: true, local: true });
            }

            return this._enviarAjax({
                accion: 'eliminar_borrador',
                descartar: 1,
                eliminar: 1,
                borrador_id: id,
                id_borrador: id,
                id
            }).then(function (resp) {
                if (self._respuestaConError(resp)) {
                    return Promise.reject(resp);
                }
                self._limpiarEstadoLocal();
                $(document).trigger('gc:borrador:eliminado', [id, resp]);
                return resp;
            });
        },

        descartar(borradorId = null) {
            return this.eliminar(borradorId);
        },

        iniciar(configCustom = {}) {
            const self = this;
            $.extend(true, this.config, configCustom || {});

            $(document)
                .off('click.gcGuardarBorradorBtn')
                .on('click.gcGuardarBorradorBtn', '#gcBtnGuardarBorrador, [data-accion="guardar-borrador"]', function (e) {
                    e.preventDefault();
                    self.guardar({ forzar: true }).catch(function () {});
                });

            $(document)
                .off('click.gcDescartarBorradorBtn')
                .on('click.gcDescartarBorradorBtn', '#gcBtnDiscard, [data-action="discard"]', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    self.descartar().catch(function (err) {
                        console.error('Error al descartar el borrador:', err);
                    });
                });

            $(document)
                .off('input.gcBorradorAuto change.gcBorradorAuto')
                .on('input.gcBorradorAuto change.gcBorradorAuto', '#gcAsunto, [name="asunto"], #asuntoCorreo, #gcCuerpo, .gc-rich-editor, #gcCuerpoHtml, #gcEditorCorreo, [contenteditable="true"]', function () {
                    self.programarAutoGuardado();
                });

            $(document)
                .off('change.gcBorradorAdjuntos')
                .on('change.gcBorradorAdjuntos', '#gcFileInput, #gcImageInput', function () {
                    self.programarAutoGuardado(500);
                });

            $(document)
                .off('click.gcChipsServiceRemoveBorrador')
                .on('click.gcChipsServiceRemoveBorrador', '[id^="gcChipsList_"] .gc-chip-remove, [data-chips-list] .gc-chip-remove', function () {
                    self.programarAutoGuardado(400);
                });
        }
    };

    window.BorradoresCorreoService = BorradoresCorreoService;
})(window, window.jQuery);