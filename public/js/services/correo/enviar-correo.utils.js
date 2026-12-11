(function (window, $) {
    'use strict';

    const jq = $ || window.jQuery;

    window.__gcArchivosAdjuntos = Array.isArray(window.__gcArchivosAdjuntos) ? window.__gcArchivosAdjuntos : [];
    window.__gcImagenesAdjuntas = Array.isArray(window.__gcImagenesAdjuntas) ? window.__gcImagenesAdjuntas : [];

    const EnviarCorreoService = {
        config: {
            urlEnviar: '../../../src/controllers/php/controllers/correo.php',
            accionEnviar: 'enviar_correo_general',
            eliminarBorradorAlEnviar: false,
            cerrarComposerAlEnviar: false,
            limpiarExcluidosAlEnviar: true,
            limpiarVariablesAlEnviar: true,
            logConsola: true,
            textoEnviando: 'Enviando correo...',
            textoEnviado: 'Correo enviado exitosamente.',
            textoEnviados: 'Correos enviados exitosamente.'
        },

        _enviando: false,
        _beforeUnloadBound: false,
        _estadoBotones: [],

        _log(label, payload) {
            if (!this.config.logConsola || typeof console === 'undefined') return;
            if (payload !== undefined) {
                console.log(`[EnviarCorreoService] ${label}:`, payload);
            } else {
                console.log(`[EnviarCorreoService] ${label}`);
            }
        },

        _esCorreoValido(email) {
            return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
        },

        _sanitizarHtmlParaEnvio(htmlCrudo) {
            const raw = String(htmlCrudo || '');
            if (!raw.trim()) return '';

            if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
                const contenedor = document.createElement('div');
                contenedor.innerHTML = raw;

                const selectoresControles = [
                    '.gc-img-toolbar',
                    '.gc-img-sep',
                    '[data-img-align]',
                    '[data-img-size]',
                    '[data-img-action]',
                    'button[data-img-align]',
                    'button[data-img-size]',
                    'button[data-img-action]'
                ].join(', ');
                contenedor.querySelectorAll(selectoresControles).forEach((el) => el.remove());

                contenedor.querySelectorAll('button, [role="button"]').forEach((btn) => {
                    const txt = String(btn.textContent || '').trim().toUpperCase();
                    const esControlImg =
                        btn.hasAttribute('data-img-align') ||
                        btn.hasAttribute('data-img-size') ||
                        btn.hasAttribute('data-img-action') ||
                        Boolean(btn.closest && btn.closest('.gc-img-toolbar')) ||
                        txt === 'P' ||
                        txt === 'M' ||
                        txt === 'G';

                    if (esControlImg) {
                        btn.remove();
                    }
                });

                contenedor.querySelectorAll('.gc-inline-img-wrap').forEach((wrap) => {
                    let align = 'left';
                    if (wrap.classList.contains('is-align-center')) {
                        align = 'center';
                    } else if (wrap.classList.contains('is-align-right')) {
                        align = 'right';
                    }

                    const img = wrap.querySelector('img');
                    const bloque = document.createElement('div');
                    bloque.style.textAlign = align;
                    bloque.style.margin = '8px 0';

                    if (img) {
                        const clonImg = img.cloneNode(true);
                        let maxW = '480px';
                        if (clonImg.classList.contains('gc-img-small')) {
                            maxW = '220px';
                        } else if (clonImg.classList.contains('gc-img-original')) {
                            maxW = '100%';
                        }

                        const estiloPrevio = String(clonImg.getAttribute('style') || '').trim();
                        clonImg.removeAttribute('class');
                        clonImg.removeAttribute('draggable');
                        clonImg.removeAttribute('contenteditable');
                        clonImg.style.maxWidth = maxW;
                        clonImg.style.width = '100%';
                        clonImg.style.height = 'auto';
                        if (align === 'center') {
                            clonImg.style.margin = '0 auto';
                        }
                        if (estiloPrevio) {
                            clonImg.setAttribute('style', `${clonImg.getAttribute('style')}; ${estiloPrevio}`);
                        }

                        bloque.appendChild(clonImg);
                    }

                    wrap.replaceWith(bloque);
                });

                contenedor.querySelectorAll('img').forEach((img) => {
                    img.removeAttribute('draggable');
                    img.removeAttribute('contenteditable');
                });

                contenedor.querySelectorAll('*').forEach((el) => {
                    if (!el.classList || !el.classList.length) return;
                    [
                        'gc-inline-img-wrap',
                        'gc-img-toolbar',
                        'gc-img-small',
                        'gc-img-medium',
                        'gc-img-original',
                        'is-align-left',
                        'is-align-center',
                        'is-align-right',
                        'is-selected',
                        'is-dragging',
                        'is-active'
                    ].forEach((cls) => {
                        el.classList.remove(cls);
                    });
                    if (!el.getAttribute('class') || !String(el.getAttribute('class')).trim()) {
                        el.removeAttribute('class');
                    }
                });

                return contenedor.innerHTML;
            }

            return raw
                .replace(/<div\b[^>]*class=["'][^"']*gc-img-toolbar[^"']*["'][^>]*>[\s\S]*?<\/div>/gi, '')
                .replace(/<button\b[^>]*data-img-(align|size|action)=[^>]*>[\s\S]*?<\/button>/gi, '')
                .replace(/<(?:button|a)\b[^>]*>\s*(?:P|M|G)\s*<\/(?:button|a)>/gi, '');
        },

        _normalizarSoloCorreos(lista) {
            if (!lista) return [];
            const items = Array.isArray(lista) ? lista : [lista];
            const mapa = new Map();

            items.forEach((item) => {
                if (!item) return;

                let email = '';
                if (typeof item === 'string') {
                    const raw = item.trim();
                    const match = raw.match(/<([^>]+)>/);
                    email = (match ? match[1] : raw).trim();
                } else if (typeof item === 'object') {
                    if (item.valido === false || item.excluido === true) return;
                    email = String(item.email || item.correo || item.mail || item.valor || '').trim();
                }

                if (!email) return;
                const clave = email.toLowerCase();
                if (!mapa.has(clave)) {
                    mapa.set(clave, email);
                }
            });

            return Array.from(mapa.values());
        },

        _limpiarVariablesAdjuntos() {
            if (!this.config.limpiarVariablesAlEnviar) return;

            if (Array.isArray(window.__gcArchivosAdjuntos)) {
                window.__gcArchivosAdjuntos.length = 0;
            } else {
                window.__gcArchivosAdjuntos = [];
            }

            if (Array.isArray(window.__gcImagenesAdjuntas)) {
                window.__gcImagenesAdjuntas.length = 0;
            } else {
                window.__gcImagenesAdjuntas = [];
            }

            this._log('Variables de adjuntos e imágenes limpiadas', {
                archivosAdjuntos: window.__gcArchivosAdjuntos.length,
                imagenesAdjuntas: window.__gcImagenesAdjuntas.length
            });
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
                        ['para', 'cc', 'cco', 'replyTo'].forEach((campo) => {
                            composer.state.recipients[campo] = [];
                        });
                    }
                }
                if (window.__gcRecipientsFallback) {
                    ['para', 'cc', 'cco', 'replyTo'].forEach((campo) => {
                        window.__gcRecipientsFallback[campo] = [];
                    });
                }
                window.CorreosSeleccionadosActuales = [];
                window.CorreosExcluidosActuales = [];
                window.correosExcluidos = [];
                window.__gcExcluidos = [];
            }

            if (window.ContactosChipsService) {
                const chipsSvc = window.ContactosChipsService;
                if (typeof chipsSvc.limpiarExcluidos === 'function') {
                    chipsSvc.limpiarExcluidos();
                } else if (typeof chipsSvc.resetExcluidos === 'function') {
                    chipsSvc.resetExcluidos();
                } else if (Array.isArray(chipsSvc.excluidos)) {
                    chipsSvc.excluidos.length = 0;
                } else if (chipsSvc.excluidos instanceof Set) {
                    chipsSvc.excluidos.clear();
                }
            }

            if (window.BorradoresCorreoService) {
                const draftSvc = window.BorradoresCorreoService;
                if (typeof draftSvc.limpiarExcluidos === 'function') {
                    draftSvc.limpiarExcluidos();
                } else if (Array.isArray(draftSvc.excluidos)) {
                    draftSvc.excluidos.length = 0;
                } else if (draftSvc.excluidos instanceof Set) {
                    draftSvc.excluidos.clear();
                }
            }

            const $excluidosDom = jq('#gcListaExcluidos, #gcExcluidos, [data-excluidos], .gc-chip-excluido, .gc-excluido');
            if ($excluidosDom.length) {
                $excluidosDom.each(function () {
                    const $el = jq(this);
                    if ($el.is('.gc-chip-excluido, .gc-excluido')) {
                        $el.remove();
                    } else {
                        $el.empty();
                    }
                });
            }

            this._log('Excluidos y destinatarios limpiados', {
                correosExcluidos: window.CorreosExcluidosActuales
            });
        },

        _mostrarAlerta(mensaje, tipo = 'info', titulo = '') {
            const texto = String(mensaje || '').trim();
            if (!texto) return;

            if (typeof window.mostrarAlerta === 'function') {
                try {
                    window.mostrarAlerta(texto, tipo, titulo);
                    return;
                } catch (e) {
                    try {
                        window.mostrarAlerta(texto, tipo);
                        return;
                    } catch (e2) {
                        window.mostrarAlerta(texto);
                        return;
                    }
                }
            }

            if (typeof mostrarAlerta === 'function') {
                try {
                    mostrarAlerta(texto, tipo, titulo);
                    return;
                } catch (e) {
                    mostrarAlerta(texto);
                    return;
                }
            }

            if (typeof document === 'undefined' || !document.body) return;

            const colores = {
                success: { bg: '#ecfdf5', border: '#10b981', text: '#065f46', tituloDefault: 'Listo' },
                error:   { bg: '#fef2f2', border: '#ef4444', text: '#991b1b', tituloDefault: 'Error' },
                warning: { bg: '#fffbeb', border: '#f59e0b', text: '#92400e', tituloDefault: 'Aviso' },
                info:    { bg: '#eff6ff', border: '#3b82f6', text: '#1e40af', tituloDefault: 'Información' }
            };
            const estilo = colores[tipo] || colores.info;
            const textoTitulo = String(titulo || '').trim() || estilo.tituloDefault;

            let contenedor = document.getElementById('gcToastContainer');
            if (!contenedor) {
                contenedor = document.createElement('div');
                contenedor.id = 'gcToastContainer';
                contenedor.style.cssText = [
                    'position:fixed',
                    'top:16px',
                    'right:16px',
                    'z-index:99999',
                    'display:flex',
                    'flex-direction:column',
                    'gap:10px',
                    'max-width:360px',
                    'width:calc(100% - 32px)',
                    'pointer-events:none'
                ].join(';');
                document.body.appendChild(contenedor);
            }

            const alertaDiv = document.createElement('div');
            alertaDiv.setAttribute('role', 'alert');
            alertaDiv.className = `gc-alerta-custom gc-alerta-${tipo}`;
            alertaDiv.style.cssText = [
                `background:${estilo.bg}`,
                `border-left:4px solid ${estilo.border}`,
                `color:${estilo.text}`,
                'padding:12px 14px',
                'border-radius:8px',
                'box-shadow:0 10px 25px rgba(15,23,42,0.16)',
                'display:flex',
                'align-items:flex-start',
                'justify-content:space-between',
                'gap:10px',
                'font-family:inherit',
                'font-size:13px',
                'line-height:1.4',
                'pointer-events:auto',
                'opacity:0',
                'transform:translateY(-8px)',
                'transition:opacity 0.2s ease,transform 0.2s ease'
            ].join(';');

            const contenidoDiv = document.createElement('div');
            contenidoDiv.style.cssText = 'flex:1;min-width:0;word-break:break-word;';

            const tituloEl = document.createElement('div');
            tituloEl.style.cssText = 'font-weight:700;margin-bottom:2px;';
            tituloEl.textContent = textoTitulo;

            const mensajeEl = document.createElement('div');
            mensajeEl.textContent = texto;

            contenidoDiv.appendChild(tituloEl);
            contenidoDiv.appendChild(mensajeEl);

            const btnCerrar = document.createElement('button');
            btnCerrar.type = 'button';
            btnCerrar.setAttribute('aria-label', 'Cerrar');
            btnCerrar.textContent = '×';
            btnCerrar.style.cssText = [
                'background:transparent',
                'border:none',
                'color:inherit',
                'font-size:18px',
                'line-height:1',
                'padding:0 2px',
                'cursor:pointer',
                'opacity:0.75'
            ].join(';');

            const cerrarToast = () => {
                alertaDiv.style.opacity = '0';
                alertaDiv.style.transform = 'translateY(-8px)';
                setTimeout(() => {
                    if (alertaDiv.parentNode) {
                        alertaDiv.parentNode.removeChild(alertaDiv);
                    }
                }, 200);
            };

            btnCerrar.addEventListener('click', cerrarToast);
            alertaDiv.appendChild(contenidoDiv);
            alertaDiv.appendChild(btnCerrar);
            contenedor.appendChild(alertaDiv);

            requestAnimationFrame(() => {
                alertaDiv.style.opacity = '1';
                alertaDiv.style.transform = 'translateY(0)';
            });

            setTimeout(cerrarToast, tipo === 'error' ? 6000 : 4000);
        },

        _establecerEstadoEnviando(activo) {
            const $botones = jq('#gcBtnSend, #gcBtnEnviar, [data-accion="enviar-correo"], [data-action="send"]');
            const $indicador = jq('#gcEstadoEnvio, #gcLoaderEnvio, [data-estado-envio]');
            const textoCarga = this.config.textoEnviando || 'Enviando correo...';

            if (activo) {
                this._estadoBotones = [];
                $botones.each((idx, el) => {
                    const $btn = jq(el);
                    this._estadoBotones.push({
                        el,
                        html: $btn.html(),
                        disabled: Boolean($btn.prop('disabled'))
                    });
                    $btn.prop('disabled', true).addClass('is-loading');

                    const $spanTexto = $btn.find('.gc-btn-text, .btn-text').first();
                    if ($spanTexto.length) {
                        $spanTexto.text(textoCarga);
                    } else if (!$btn.children().length) {
                        $btn.text(textoCarga);
                    }
                });

                if ($indicador.length) {
                    $indicador.text(textoCarga).removeClass('d-none').show();
                }
            } else {
                this._estadoBotones.forEach((item) => {
                    const $btn = jq(item.el);
                    $btn.html(item.html)
                        .prop('disabled', item.disabled)
                        .removeClass('is-loading');
                });
                this._estadoBotones = [];

                if ($indicador.length) {
                    $indicador.text('').addClass('d-none').hide();
                }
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

        obtenerComposer() {
            if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.obtenerComposer === 'function') {
                const svcComposer = window.BorradoresCorreoService.obtenerComposer();
                if (svcComposer) return svcComposer;
            }
            if (window.correoComposer && typeof window.correoComposer === 'object') {
                return window.correoComposer;
            }
            if (window.composer && typeof window.composer === 'object') {
                return window.composer;
            }
            if (typeof CorreoComposerService === 'function') {
                for (const key of Object.keys(window)) {
                    try {
                        if (window[key] instanceof CorreoComposerService) {
                            window.correoComposer = window[key];
                            return window[key];
                        }
                    } catch (e) {}
                }
            }
            for (const key of Object.keys(window)) {
                try {
                    const val = window[key];
                    if (val && typeof val === 'object' && val.state && Array.isArray(val.state.adjuntos) && typeof val._renderAdjuntos === 'function') {
                        window.correoComposer = val;
                        return val;
                    }
                } catch (e) {}
            }
            return null;
        },

        _extraerArchivosBinarios(adjuntosEntrada = [], incluirComposer = false) {
            const archivos = [];
            const vistos = new Set();

            const esBinario = (obj) => {
                if (!obj) return false;
                if (typeof File !== 'undefined' && obj instanceof File) return true;
                if (typeof Blob !== 'undefined' && obj instanceof Blob && typeof obj.size === 'number') return true;
                return false;
            };

            const agregar = (cand) => {
                const file = esBinario(cand)
                    ? cand
                    : (cand && esBinario(cand.file)
                        ? cand.file
                        : (cand && esBinario(cand.archivo)
                            ? cand.archivo
                            : (cand && esBinario(cand.rawFile) ? cand.rawFile : null)));

                if (!file) return;
                const nombre = file.name || (cand && cand.nombre) || 'archivo';
                const clave = `${nombre}|${file.size || 0}|${file.lastModified || 0}`;
                if (vistos.has(clave)) return;
                vistos.add(clave);
                archivos.push(file);
            };

            if (Array.isArray(adjuntosEntrada)) {
                adjuntosEntrada.forEach(agregar);
            }

            if (incluirComposer) {
                if (Array.isArray(window.__gcArchivosAdjuntos)) {
                    window.__gcArchivosAdjuntos.forEach(agregar);
                }

                // CORRECCIÓN 1: también leer las imágenes adjuntas
                if (Array.isArray(window.__gcImagenesAdjuntas)) {
                    window.__gcImagenesAdjuntas.forEach(agregar);
                }

                if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.obtenerArchivosBinarios === 'function') {
                    window.BorradoresCorreoService.obtenerArchivosBinarios().forEach(agregar);
                }

                const composer = this.obtenerComposer();
                if (composer && composer.state) {
                    const fuentes = [
                        composer.state.adjuntos,
                        composer.state.adjuntosPendientes,
                        composer.state.archivos,
                        composer.state.archivosAdjuntos,
                        composer.state.files
                    ];
                    fuentes.forEach((lista) => {
                        if (Array.isArray(lista)) {
                            lista.forEach(agregar);
                        }
                    });
                }

                const $fileInput = jq('#gcFileInput');
                if ($fileInput.length && $fileInput[0] && $fileInput[0].files) {
                    Array.from($fileInput[0].files).forEach(agregar);
                }
            }

            return archivos;
        },

        _extraerAdjuntosGuardados(adjuntosEntrada = [], incluirComposer = false) {
            const guardados = [];
            const vistos = new Set();

            const agregarGuardado = (item) => {
                if (!item || typeof item !== 'object') return;
                const tieneBinario =
                    (typeof File !== 'undefined' && item instanceof File) ||
                    (typeof Blob !== 'undefined' && item instanceof Blob) ||
                    (item.file && ((typeof File !== 'undefined' && item.file instanceof File) || (typeof Blob !== 'undefined' && item.file instanceof Blob)));

                if (tieneBinario && !item.guardado && !item.esGuardado && !item.ruta && !item.ruta_relativa && !item.path && !item.url) {
                    return;
                }

                const ruta = String(item.ruta_relativa || item.ruta || item.path || item.url || '').trim();
                const nombre = String(item.nombre || item.name || item.nombre_original || item.archivo || '').trim();
                const tamano = Number(item.tamano ?? item.size ?? item.tamano_bytes ?? 0);

                if (!ruta && !nombre) return;
                if (item.guardado === false && !ruta) return;

                const clave = `${ruta.toLowerCase()}|${nombre.toLowerCase()}|${tamano}`;
                if (vistos.has(clave)) return;
                vistos.add(clave);

                guardados.push(Object.assign({}, item, {
                    nombre: nombre || (ruta ? ruta.split('/').pop() : 'archivo'),
                    ruta_relativa: ruta || item.ruta_relativa || '',
                    tamano_bytes: tamano
                }));
            };

            if (Array.isArray(adjuntosEntrada)) {
                adjuntosEntrada.forEach(agregarGuardado);
            }

            if (incluirComposer) {
                const composer = this.obtenerComposer();
                if (composer && composer.state && Array.isArray(composer.state.adjuntosGuardados)) {
                    composer.state.adjuntosGuardados.forEach(agregarGuardado);
                }
            }

            return guardados;
        },

        _construirFormData(postObj, archivosBinarios) {
            const fd = new FormData();
            Object.keys(postObj).forEach((key) => {
                const val = postObj[key];
                fd.append(key, val === null || val === undefined ? '' : String(val));
            });

            archivosBinarios.forEach((file) => {
                fd.append('adjuntos[]', file, file.name || 'adjunto');
            });

            return fd;
        },

        _peticionPost(postObj, archivosBinarios = []) {
            const url = this.config.urlEnviar;

            if (Array.isArray(archivosBinarios) && archivosBinarios.length > 0) {
                const fd = this._construirFormData(postObj, archivosBinarios);

                // Diagnóstico: ver qué se envía realmente (puedes quitarlo después)
                if (this.config.logConsola) {
                    for (const [k, v] of fd.entries()) {
                        console.log('[FormData]', k, v instanceof File ? `File(${v.name}, ${v.size})` : String(v).slice(0, 80));
                    }
                }

                return new Promise((resolve, reject) => {
                    jq.ajax({
                        url,
                        method: 'POST',
                        data: fd,
                        processData: false,
                        contentType: false,
                        dataType: 'json'
                    }).done(resolve).fail(reject);
                });
            }

            if (window.AjaxService && typeof window.AjaxService.enviar === 'function') {
                return window.AjaxService.enviar(url, postObj, false);
            }

            return new Promise((resolve, reject) => {
                jq.ajax({
                    url,
                    method: 'POST',
                    data: postObj,
                    dataType: 'json'
                }).done(resolve).fail(reject);
            });
        },

        obtenerDatosDesdeComposer() {
            const service = window.BorradoresCorreoService;
            const archivosBinarios = this._extraerArchivosBinarios([], true);
            const adjuntosGuardados = this._extraerAdjuntosGuardados([], true);

            if (service && typeof service.construirPayload === 'function') {
                const payload = service.construirPayload() || {};
                const rec = payload.recipients || {};

                // CORRECCIÓN 2: tomar también los archivos nuevos (imágenes incluidas) del payload
                if (Array.isArray(payload.adjuntos)) {
                    this._extraerArchivosBinarios(payload.adjuntos, false).forEach((f) => {
                        const clave = `${f.name}|${f.size}|${f.lastModified || 0}`;
                        const existe = archivosBinarios.some((x) => `${x.name}|${x.size}|${x.lastModified || 0}` === clave);
                        if (!existe) archivosBinarios.push(f);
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
                ? ($editor.is('textarea, input')
                    ? this._sanitizarHtmlParaEnvio(String($editor.val() || ''))
                    : this._sanitizarHtmlParaEnvio(String($editor.html() || '')))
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
        },

        validarEnvio(datos) {
            const para = (datos.recipients && datos.recipients.para) || [];
            if (!para.length) {
                return { valido: false, mensaje: 'Agrega al menos un correo en "Para".' };
            }

            const tieneInvalido = para.some((correo) => !this._esCorreoValido(correo));
            if (tieneInvalido) {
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
            const rawRecipients = opciones.recipients || {};

            const recipients = {
                para: this._normalizarSoloCorreos(rawRecipients.para ?? opciones.para ?? opciones.to ?? opciones.destinatarios ?? opciones.destinatario_email ?? []),
                cc: this._normalizarSoloCorreos(rawRecipients.cc ?? opciones.cc ?? []),
                cco: this._normalizarSoloCorreos(rawRecipients.cco ?? opciones.cco ?? opciones.bcc ?? [])
            };

            const entradaAdjuntos = opciones.adjuntos || opciones.archivos || [];
            const archivosBinarios = this._extraerArchivosBinarios(entradaAdjuntos, false);
            const adjuntosGuardados = [
                ...this._extraerAdjuntosGuardados(Array.isArray(opciones.adjuntosGuardados) ? opciones.adjuntosGuardados : [], false),
                ...this._extraerAdjuntosGuardados(entradaAdjuntos, false)
            ];

            const htmlBruto = String(opciones.cuerpo_html ?? opciones.cuerpoHtml ?? opciones.cuerpo ?? opciones.html ?? '');

            const datos = {
                borrador_id: opciones.borrador_id !== undefined && opciones.borrador_id !== null
                    ? String(opciones.borrador_id).trim()
                    : '',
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
                archivosBinarios: datos.archivosBinarios.map((f) => ({
                    name: f.name,
                    size: f.size,
                    type: f.type
                })),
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

            if (datos.variables) {
                postObj.variables = JSON.stringify(datos.variables);
            }

            this._enviando = true;
            this._registrarUnload();
            this._establecerEstadoEnviando(true);
            jq(document).trigger('gc:correo:enviando', [datos]);

            return this._peticionPost(postObj, datos.archivosBinarios)
                .then(function (resp) {
                    self._log('Respuesta del servidor', resp);
                    if (resp && resp.data && resp.data.diag_prueba) {
                        self._log('Diagnóstico PHP (diag_prueba)', resp.data.diag_prueba);
                    } else if (resp && resp.diag_prueba) {
                        self._log('Diagnóstico PHP (diag_prueba)', resp.diag_prueba);
                    }

                    if (resp && (resp.ok === false || resp.status === false)) {
                        return Promise.reject(resp);
                    }

                    self._limpiarExcluidos();
                    self._limpiarVariablesAdjuntos();

                    if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.cancelarAutoGuardado === 'function') {
                        window.BorradoresCorreoService.cancelarAutoGuardado();
                    }
                    console.log(resp);
                    const mensajeResp = (resp && (resp.mensaje || resp.message))
                        ? String(resp.mensaje || resp.message)
                        : (datos.recipients.para.length > 1 ? self.config.textoEnviados : self.config.textoEnviado);

                    self._log('Envío completado (composer mantenido abierto)', mensajeResp);
                    self._mostrarAlerta(mensajeResp, 'success');
                    jq(document).trigger('gc:correo:enviado', [resp, datos]);
                    return resp;
                })
                .catch(function (err) {
                    self._log('Error en envío', err);
                    const mensajeErr = (err && (err.mensaje || err.message || err.responseJSON?.mensaje || err.responseJSON?.message || err.statusText))
                        ? String(err.mensaje || err.message || err.responseJSON?.mensaje || err.responseJSON?.message || err.statusText)
                        : 'No se pudo enviar el correo.';

                    self._mostrarAlerta(mensajeErr, 'error');
                    jq(document).trigger('gc:correo:error', [err, datos]);
                    return Promise.reject(err);
                })
                .finally(function () {
                    self._enviando = false;
                    self._establecerEstadoEnviando(false);
                });
        },

        enviarDesdeComposer(extra = {}) {
            if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.cancelarAutoGuardado === 'function') {
                window.BorradoresCorreoService.cancelarAutoGuardado();
            }

            const desdeComposer = this.obtenerDatosDesdeComposer();
            const archivosExtra = this._extraerArchivosBinarios(extra.adjuntos || extra.archivos || [], false);
            const guardadosExtra = [
                ...(Array.isArray(extra.adjuntosGuardados) ? extra.adjuntosGuardados : []),
                ...this._extraerAdjuntosGuardados(extra.adjuntos || extra.archivos || [], false)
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
            return this.enviar(Object.assign({}, opciones, {
                _origen: 'directo'
            }));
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
                const svc = EnviarCorreoService;
                const resultados = [];
                const assert = (nombre, condicion, detalle = '') => {
                    resultados.push({ prueba: nombre, ok: Boolean(condicion), detalle });
                };

                const valVacio = svc.validarEnvio({ recipients: { para: [] } });
                assert('Validar sin "Para" rechaza', valVacio.valido === false);

                const correosNorm = svc._normalizarSoloCorreos([
                    'Juan <JUAN@ejemplo.com>',
                    { email: 'juan@ejemplo.com' },
                    { email: 'invalido@excluido.com', excluido: true },
                    'ana@ejemplo.com'
                ]);
                assert(
                    'Normalizar correos deduplica y omite excluidos',
                    correosNorm.length === 2 && correosNorm[0] === 'JUAN@ejemplo.com' && correosNorm[1] === 'ana@ejemplo.com',
                    JSON.stringify(correosNorm)
                );

                const htmlSaneado = svc._sanitizarHtmlParaEnvio(
                    '<div class="gc-inline-img-wrap is-align-center"><div class="gc-img-toolbar"><button data-img-size="small">P</button><button data-img-size="medium">M</button><button data-img-size="original">G</button></div><img src="data:image/png;base64,AA==" class="gc-img-small"></div>'
                );
                assert(
                    'Sanitizar HTML elimina toolbar y botones P/M/G',
                    !htmlSaneado.includes('gc-img-toolbar') && !htmlSaneado.includes('data-img-size'),
                    htmlSaneado
                );

                let archivoPrueba = null;
                if (typeof File !== 'undefined') {
                    archivoPrueba = new File(['contenido prueba'], 'prueba.txt', { type: 'text/plain' });
                }
                const binarios = svc._extraerArchivosBinarios([
                    { file: archivoPrueba },
                    archivoPrueba
                ], false);
                assert(
                    'Extraer binarios deduplica File',
                    !archivoPrueba || binarios.length === 1
                );

                const guardados = svc._extraerAdjuntosGuardados([
                    { nombre: 'doc.pdf', ruta_relativa: 'storage/borradores/1/2/adjuntos/doc.pdf', guardado: true },
                    { nombre: 'nuevo.pdf', guardado: false }
                ], false);
                assert(
                    'Extraer guardados conserva ruta relativa',
                    guardados.length === 1 && guardados[0].ruta_relativa === 'storage/borradores/1/2/adjuntos/doc.pdf'
                );

                const fd = svc._construirFormData(
                    { accion: 'enviar_correo', asunto: 'Test', recipients_para: '["a@b.com"]' },
                    archivoPrueba ? [archivoPrueba] : []
                );
                const entriesAdj = typeof fd.getAll === 'function' ? fd.getAll('adjuntos[]') : [];
                assert(
                    'FormData incluye adjuntos[]',
                    !(typeof fd.getAll === 'function') || entriesAdj.length === (archivoPrueba ? 1 : 0)
                );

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

                return {
                    ok: resultados.every((r) => r.ok),
                    resultados
                };
            }
        }
    };

    window.EnviarCorreoService = EnviarCorreoService;
})(window, window.jQuery);