(function (window, $) {
    'use strict';

    const ContactosChipsService = {
        _sincronizandoExcluidos: false,
        _messengerBound: false,
        _postMessageBound: false,
        _ultimoMensajeTimestamp: 0,
        _ultimoLoteHash: '',
        _ultimoLoteTs: 0,

        _notificarCambioBorrador(delayMs = 400) {
            if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.programarAutoGuardado === 'function') {
                window.BorradoresCorreoService.programarAutoGuardado(delayMs);
            }
        },

        esEmailValido(valor) {
            if (!valor || typeof valor !== 'string') return false;
            return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor.trim());
        },

        normalizarCorreo(email = '') {
            return String(email || '').trim().toLowerCase();
        },

        escaparHtml(texto) {
            return String(texto ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        },

        resolverCampo(campo = '') {
            const norm = String(campo || '').trim().toLowerCase();
            if (norm === 'para' || norm === 'to') return 'para';
            if (norm === 'cc') return 'cc';
            if (norm === 'cco' || norm === 'bcc') return 'cco';
            if (norm === 'replyto' || norm === 'reply_to') return 'replyTo';
            return 'para';
        },

        normalizarDestinatario(item) {
            if (!item) return null;

            if (typeof item === 'string') {
                const raw = item.trim();
                if (!raw) return null;
                const match = raw.match(/^(.*?)<([^>]+)>$/);
                if (match) {
                    const nombre = match[1].trim().replace(/^["']|["']$/g, '');
                    const email = match[2].trim();
                    if (!email) return null;
                    return { nombre, email, valido: this.esEmailValido(email) };
                }
                return { nombre: '', email: raw, valido: this.esEmailValido(raw) };
            }

            const email = String(
                item.email || item.correo || item.mail || item.valor || ''
            ).trim();
            const nombre = String(
                item.nombre || item.name || item.titulo || ''
            ).trim();

            if (!email && !nombre) return null;

            const destino = email || nombre;
            return {
                nombre,
                email: destino,
                valido: this.esEmailValido(destino)
            };
        },

        extraerListaContactos(data = {}) {
            const raw = data.contactos ?? data.correos ?? data.items ?? data.destinatarios ?? [];

            if (Array.isArray(raw)) {
                return raw;
            }

            if (typeof raw === 'string') {
                return raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
            }

            if (raw && typeof raw === 'object') {
                return Object.values(raw);
            }

            return [];
        },

        obtenerComposer() {
            if (typeof CorreoComposerService === 'function') {
                if (window.correoComposer instanceof CorreoComposerService) return window.correoComposer;
                if (window.composer instanceof CorreoComposerService) return window.composer;
                for (const key of Object.keys(window)) {
                    try {
                        if (window[key] instanceof CorreoComposerService) {
                            return window[key];
                        }
                    } catch (e) {}
                }
            }
            return window.correoComposer || window.composer || null;
        },

        asegurarEstadoCampo(fieldKey) {
            if (!window.__gcRecipientsFallback) {
                window.__gcRecipientsFallback = {};
            }
            if (!Array.isArray(window.__gcRecipientsFallback[fieldKey])) {
                window.__gcRecipientsFallback[fieldKey] = [];
            }

            const composer = this.obtenerComposer();
            if (composer) {
                if (!composer.state) composer.state = {};
                if (!composer.state.recipients) composer.state.recipients = {};
                if (!Array.isArray(composer.state.recipients[fieldKey])) {
                    composer.state.recipients[fieldKey] = [];
                }

                const listaComposer = composer.state.recipients[fieldKey];
                const listaFallback = window.__gcRecipientsFallback[fieldKey];

                listaFallback.forEach((item) => {
                    const norm = this.normalizarCorreo(item && item.email);
                    if (norm && !listaComposer.some((c) => this.normalizarCorreo(c && c.email) === norm)) {
                        listaComposer.push(item);
                    }
                });

                window.__gcRecipientsFallback[fieldKey] = listaComposer.slice();
                return listaComposer;
            }

            return window.__gcRecipientsFallback[fieldKey];
        },

        obtenerTodosLosCorreosActivos() {
            const correos = new Set();
            const campos = ['para', 'cc', 'cco', 'replyTo'];
            const composer = this.obtenerComposer();
            let hayDestinatariosActivos = false;

            campos.forEach((campo) => {
                const listaComposer = (composer && composer.state && composer.state.recipients && Array.isArray(composer.state.recipients[campo]))
                    ? composer.state.recipients[campo]
                    : [];
                const listaFallback = (window.__gcRecipientsFallback && Array.isArray(window.__gcRecipientsFallback[campo]))
                    ? window.__gcRecipientsFallback[campo]
                    : [];

                [...listaComposer, ...listaFallback].forEach((item) => {
                    const emailNorm = this.normalizarCorreo(
                        typeof item === 'string' ? item : (item && (item.email || item.correo || item.mail || item.valor))
                    );
                    if (emailNorm) {
                        correos.add(emailNorm);
                        hayDestinatariosActivos = true;
                    }
                });
            });

            if (!hayDestinatariosActivos) {
                const previosWindow = [
                    ...(Array.isArray(window.CorreosExcluidosActuales) ? window.CorreosExcluidosActuales : []),
                    ...(Array.isArray(window.CorreosSeleccionadosActuales) ? window.CorreosSeleccionadosActuales : []),
                    ...(Array.isArray(window.correosExcluidos) ? window.correosExcluidos : [])
                ];

                previosWindow.forEach((item) => {
                    const emailNorm = this.normalizarCorreo(
                        typeof item === 'string' ? item : (item && (item.email || item.correo || item.mail || item.valor))
                    );
                    if (emailNorm) correos.add(emailNorm);
                });
            }

            return Array.from(correos);
        },

        guardarEnExcluidos() {
            if (this._sincronizandoExcluidos) {
                return Array.isArray(window.CorreosExcluidosActuales) ? window.CorreosExcluidosActuales : [];
            }

            this._sincronizandoExcluidos = true;
            try {
                const listaExcluidos = this.obtenerTodosLosCorreosActivos();
                window.CorreosExcluidosActuales = listaExcluidos;
                window.CorreosSeleccionadosActuales = listaExcluidos;
                window.correosExcluidos = listaExcluidos;

                const composer = this.obtenerComposer();
                if (composer) {
                    if (!composer.state) composer.state = {};
                    composer.state.excluidos = listaExcluidos;
                    composer.state.correosExcluidos = listaExcluidos;
                    composer.state.correosSeleccionados = listaExcluidos;
                }

                return listaExcluidos;
            } finally {
                this._sincronizandoExcluidos = false;
            }
        },

        obtenerExcluidosParaAbrir() {
            return this.guardarEnExcluidos();
        },

        activarFilaSiEstaOculta(fieldKey) {
            const composer = this.obtenerComposer();
            if (composer && typeof composer._activarFilaCampo === 'function') {
                composer._activarFilaCampo(fieldKey);
            }

            if (composer && composer.state) {
                if (fieldKey === 'cc') composer.state.mostrarCc = true;
                if (fieldKey === 'cco') composer.state.mostrarCco = true;
                if (fieldKey === 'replyTo') composer.state.mostrarResponderA = true;
            }

            const $fila = $(`#gcRow_${fieldKey}, [data-field="${fieldKey}"].gc-recipient-row`);
            if ($fila.length) {
                $fila.removeClass('d-none gc-hidden-force').show();
                if ($fila[0] && $fila[0].style.display === 'none') {
                    $fila[0].style.setProperty('display', 'flex', 'important');
                }
            }
        },

        obtenerContenedorChips(fieldKey) {
            const selectores = [
                `#gcChipsList_${fieldKey}`,
                `#chipsList_${fieldKey}`,
                `[data-chips-list="${fieldKey}"]`,
                `[data-field="${fieldKey}"] .gc-chips-list`
            ];

            for (const sel of selectores) {
                const $el = $(sel);
                if ($el.length) return $el;
            }
            return $();
        },

        cerrarModalContactos() {
            const composer = this.obtenerComposer();
            if (composer && typeof composer._cerrarModalContactos === 'function') {
                composer._cerrarModalContactos();
                return;
            }

            if (window.ModalAPI && typeof window.ModalAPI.cerrar === 'function') {
                window.ModalAPI.cerrar();
            } else if (typeof ModalAPI !== 'undefined' && ModalAPI && typeof ModalAPI.cerrar === 'function') {
                ModalAPI.cerrar();
            }
        },

        editarChip(fieldKey, index, nuevoValorRaw) {
            const campo = this.resolverCampo(fieldKey);
            const idx = Number(index);
            const lista = this.asegurarEstadoCampo(campo);

            if (Number.isNaN(idx) || idx < 0 || idx >= lista.length) {
                return false;
            }

            const actual = lista[idx];
            const texto = String(nuevoValorRaw || '').trim();

            if (!texto) {
                lista.splice(idx, 1);
                if (window.__gcRecipientsFallback) {
                    window.__gcRecipientsFallback[campo] = lista.slice();
                }
                this.renderChips(campo);
                this._notificarCambioBorrador(400);
                return true;
            }

            const tieneNombreFormato = /^.+<[^>]+>$/.test(texto);
            const partes = tieneNombreFormato
                ? [texto]
                : texto.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);

            const candidatos = [];
            const vistos = new Set();

            partes.forEach((parte, idxParte) => {
                const base = this.normalizarDestinatario(parte);
                if (!base) return;

                const conservarNombre = idxParte === 0 &&
                    !tieneNombreFormato &&
                    this.normalizarCorreo(base.email) === this.normalizarCorreo(actual.email);

                const chipFinal = {
                    nombre: base.nombre || (conservarNombre ? (actual.nombre || '') : ''),
                    email: base.email,
                    valido: this.esEmailValido(base.email)
                };

                const clave = this.normalizarCorreo(chipFinal.email);
                if (!clave || vistos.has(clave)) return;

                const duplicadoEnOtro = lista.some(
                    (item, i) => i !== idx && this.normalizarCorreo(item && item.email) === clave
                );
                if (duplicadoEnOtro) return;

                vistos.add(clave);
                candidatos.push(chipFinal);
            });

            if (!candidatos.length) {
                this.renderChips(campo);
                return false;
            }

            lista.splice(idx, 1, ...candidatos);
            if (window.__gcRecipientsFallback) {
                window.__gcRecipientsFallback[campo] = lista.slice();
            }
            this.renderChips(campo);
            this._notificarCambioBorrador(400);
            return true;
        },

        iniciarEdicionChip($chip) {
            if (!$chip || !$chip.length || $chip.hasClass('is-editing')) return;

            const fieldKey = this.resolverCampo($chip.attr('data-field'));
            const index = Number($chip.attr('data-index'));
            const lista = this.asegurarEstadoCampo(fieldKey);
            const item = lista[index];
            if (!item) return;

            const valorInicial = item.nombre
                ? `${item.nombre} <${item.email}>`
                : item.email;

            $chip.addClass('is-editing');
            const $input = $('<input type="text" class="gc-chip-edit-input border-0 h-25" />')
                .val(valorInicial)
                .attr('aria-label', 'Editar destinatario');

            $chip.find('.gc-chip-text').replaceWith($input);
            $input.trigger('focus').select();

            let finalizado = false;
            const confirmar = () => {
                if (finalizado) return;
                finalizado = true;
                this.editarChip(fieldKey, index, $input.val());
            };

            const cancelar = () => {
                if (finalizado) return;
                finalizado = true;
                this.renderChips(fieldKey);
            };

            $input.on('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    confirmar();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    cancelar();
                }
            });

            $input.on('blur', () => {
                confirmar();
            });
        },

        renderChips(fieldKey, intento = 0) {
            const $list = this.obtenerContenedorChips(fieldKey);
            const lista = this.asegurarEstadoCampo(fieldKey);

            this.guardarEnExcluidos();

            if (!$list.length) {
                if (intento < 5) {
                    setTimeout(() => this.renderChips(fieldKey, intento + 1), 60);
                    return;
                }
                console.warn('[ContactosChipsService] No se encontró contenedor de chips para:', fieldKey, {
                    idEsperado: `#gcChipsList_${fieldKey}`,
                    lista
                });
                return;
            }

            const html = lista.map((item, idx) => {
                const textoVisible = item.nombre
                    ? `${this.escaparHtml(item.nombre)} <span class="gc-chip-email">&lt;${this.escaparHtml(item.email)}&gt;</span>`
                    : this.escaparHtml(item.email);
                const invalidClass = item.valido ? '' : ' is-invalid';

                return `
                    <span class="gc-recipient-chip${invalidClass}" data-field="${fieldKey}" data-index="${idx}" title="Doble clic para editar">
                        <span class="gc-chip-text">${textoVisible}</span>
                        <button type="button" class="gc-chip-remove" data-field="${fieldKey}" data-index="${idx}" title="Quitar" aria-label="Quitar">&times;</button>
                    </span>
                `;
            }).join('');

            $list.html(html);

            if (lista.length > 0) {
                $list.removeClass('d-none gc-hidden-force').show();
                if ($list[0] && $list[0].style.display === 'none') {
                    $list[0].style.setProperty('display', 'flex', 'important');
                }
            }

            const composer = this.obtenerComposer();
            if (composer && typeof composer._acomodarComposers === 'function') {
                composer._acomodarComposers();
            }
        },

        imprimirContactos(payload = {}) {
            const self = this;
            const data = (payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object')
                ? payload.data
                : (payload || {});

            const fieldKey = this.resolverCampo(data.campo || data.destino || data.field);
            const contactos = this.extraerListaContactos(data);

            const hashActual = `${fieldKey}::${contactos.map((c) => this.normalizarCorreo(typeof c === 'string' ? c : (c && (c.email || c.correo || c.mail || c.valor)))).join(',')}`;
            const ahora = Date.now();
            if (hashActual && hashActual === this._ultimoLoteHash && (ahora - this._ultimoLoteTs) < 150) {
                this.cerrarModalContactos();
                return;
            }
            this._ultimoLoteHash = hashActual;
            this._ultimoLoteTs = ahora;

            this.activarFilaSiEstaOculta(fieldKey);
            const listaActual = this.asegurarEstadoCampo(fieldKey);
            let huboCambios = false;

            for (let i = 0; i < contactos.length; i++) {
                const chip = this.normalizarDestinatario(contactos[i]);
                if (!chip) continue;

                const emailNorm = this.normalizarCorreo(chip.email);
                const existe = listaActual.some(
                    (r) => this.normalizarCorreo(r.email) === emailNorm
                );
                if (!existe) {
                    listaActual.push(chip);
                    huboCambios = true;
                }
            }

            window.__gcRecipientsFallback[fieldKey] = listaActual.slice();
            this.guardarEnExcluidos();
            this.cerrarModalContactos();
            this.renderChips(fieldKey, 0);

            setTimeout(function () {
                const $list = self.obtenerContenedorChips(fieldKey);
                const actual = self.asegurarEstadoCampo(fieldKey);
                if ($list.length && actual.length > 0 && $list.children('.gc-recipient-chip').length < actual.length) {
                    self.renderChips(fieldKey, 0);
                }
            }, 20);

            if (huboCambios) {
                this._notificarCambioBorrador(400);
            }
        },

        iniciar() {
            const self = this;

            if ($ && $.messenger && typeof $.messenger.on === 'function' && !this._messengerBound) {
                this._messengerBound = true;
                $.messenger.on('contactos_seleccionados', function (data) {
                    if (data) {
                        self._ultimoMensajeTimestamp = Date.now();
                        self.imprimirContactos(data);
                    }
                });
            }

            if (!this._postMessageBound) {
                this._postMessageBound = true;
                window.addEventListener('message', function (event) {
                    let parsed = event && event.data;
                    if (typeof parsed === 'string') {
                        try {
                            parsed = JSON.parse(parsed);
                        } catch (e) {
                            return;
                        }
                    }
                    if (parsed && parsed.source === 'AppFramework' && parsed.action === 'contactos_seleccionados' && parsed.data) {
                        const ahora = Date.now();
                        if (self._ultimoMensajeTimestamp && (ahora - self._ultimoMensajeTimestamp) < 30) {
                            self.cerrarModalContactos();
                            return;
                        }
                        self._ultimoMensajeTimestamp = ahora;
                        self.imprimirContactos(parsed.data);
                    }
                });
            }

            $(document)
                .off('dblclick.gcChipsServiceEdit')
                .on('dblclick.gcChipsServiceEdit', '[id^="gcChipsList_"] .gc-recipient-chip, [data-chips-list] .gc-recipient-chip', function (e) {
                    if ($(e.target).closest('.gc-chip-remove, .gc-chip-edit-input').length) {
                        return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    self.iniciarEdicionChip($(this));
                });

            $(document)
                .off('click.gcChipsServiceRemove')
                .on('click.gcChipsServiceRemove', '[id^="gcChipsList_"] .gc-chip-remove, [data-chips-list] .gc-chip-remove', function (e) {
                    e.preventDefault();
                    e.stopPropagation();

                    const fieldKey = self.resolverCampo($(this).attr('data-field'));
                    const index = Number($(this).attr('data-index'));
                    const lista = self.asegurarEstadoCampo(fieldKey);

                    if (!Number.isNaN(index) && index >= 0 && index < lista.length) {
                        lista.splice(index, 1);
                        if (window.__gcRecipientsFallback && Array.isArray(window.__gcRecipientsFallback[fieldKey])) {
                            window.__gcRecipientsFallback[fieldKey] = lista.slice();
                        }
                        self.renderChips(fieldKey);
                        self._notificarCambioBorrador(400);
                    }
                });
        }
    };

    window.ContactosChipsService = ContactosChipsService;

    if ($ && $.messenger && typeof $.messenger.on === 'function') {
        ContactosChipsService.iniciar();
    }

    $(function () {
        ContactosChipsService.iniciar();
    });

})(window, window.jQuery);