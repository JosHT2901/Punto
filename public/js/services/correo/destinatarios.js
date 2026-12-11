Object.assign(CorreoComposerService.prototype, {
    _notificarCambioBorradorDestinatarios(delayMs = 400) {
        if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.programarAutoGuardado === 'function') {
            window.BorradoresCorreoService.programarAutoGuardado(delayMs);
        }
    },

    _esEmailValido(valor) {
        if (!valor || typeof valor !== 'string') return false;
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor.trim());
    },

    _normalizarCorreoCliente(email = '') {
        return String(email || '').trim().toLowerCase();
    },

    _normalizarTextoContacto(valor = '') {
        return String(valor || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
    },

    _normalizarDestinatario(item) {
        if (!item) return null;

        if (typeof item === 'string') {
            const raw = item.trim();
            if (!raw) return null;
            const match = raw.match(/^(.*?)<([^>]+)>$/);
            if (match) {
                const nombre = match[1].trim().replace(/^["']|["']$/g, '');
                const email = match[2].trim();
                if (!email) return null;
                return { nombre, email, valido: this._esEmailValido(email) };
            }
            return { nombre: '', email: raw, valido: this._esEmailValido(raw) };
        }

        const email = String(
            item.email || item.correo || item.mail || item.valor || ''
        ).trim();
        const nombre = String(
            item.nombre || item.name || item.titulo || ''
        ).trim();

        if (!email && !nombre) return null;

        const destinoEmail = email || nombre;
        return {
            nombre,
            email: destinoEmail,
            valido: this._esEmailValido(destinoEmail)
        };
    },

    _extraerListaContactos(data = {}) {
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

    _resolverCampoDestino(campo = '') {
        const normalizado = String(campo || '').trim().toLowerCase();
        if (normalizado === 'para' || normalizado === 'to') return 'para';
        if (normalizado === 'cc') return 'cc';
        if (normalizado === 'cco' || normalizado === 'bcc') return 'cco';
        if (normalizado === 'replyto' || normalizado === 'reply_to') return 'replyTo';
        return 'para';
    },

    _activarFilaCampo(fieldKey) {
        if (!this.state) this.state = {};

        const $q = typeof this._q === 'function' ? this._q.bind(this) : $;

        if (fieldKey === 'cc') {
            this.state.mostrarCc = true;
            const $fila = $q('#gcRow_cc, [data-field="cc"].gc-recipient-row');
            if ($fila.length && typeof this._setVisible === 'function') {
                this._setVisible($fila, true, 'flex');
            }
        } else if (fieldKey === 'cco') {
            this.state.mostrarCco = true;
            const $fila = $q('#gcRow_cco, [data-field="cco"].gc-recipient-row');
            if ($fila.length && typeof this._setVisible === 'function') {
                this._setVisible($fila, true, 'flex');
            }
        } else if (fieldKey === 'replyTo') {
            this.state.mostrarResponderA = true;
            const $fila = $q('#gcRow_replyTo, [data-field="replyTo"].gc-recipient-row');
            if ($fila.length && typeof this._setVisible === 'function') {
                this._setVisible($fila, true, 'flex');
            }
        }
    },

    _asegurarArregloCampo(fieldKey) {
        if (!window.__gcRecipientsFallback) {
            window.__gcRecipientsFallback = {};
        }
        if (!Array.isArray(window.__gcRecipientsFallback[fieldKey])) {
            window.__gcRecipientsFallback[fieldKey] = [];
        }

        if (!this.state) this.state = {};
        if (!this.state.recipients) this.state.recipients = {};
        if (!Array.isArray(this.state.recipients[fieldKey])) {
            this.state.recipients[fieldKey] = [];
        }

        const listaState = this.state.recipients[fieldKey];
        const listaFallback = window.__gcRecipientsFallback[fieldKey];

        listaFallback.forEach((item) => {
            const norm = this._normalizarCorreoCliente(item && item.email);
            if (norm && !listaState.some((r) => this._normalizarCorreoCliente(r && r.email) === norm)) {
                listaState.push(item);
            }
        });

        window.__gcRecipientsFallback[fieldKey] = listaState.slice();
        return listaState;
    },

    _sincronizarCorreosSeleccionados() {
        const set = new Set();
        const campos = ['para', 'cc', 'cco', 'replyTo'];
        const recipients = (this.state && this.state.recipients) ? this.state.recipients : {};
        const fallback = window.__gcRecipientsFallback || {};
        let tieneDestinatariosActivos = false;

        campos.forEach((campo) => {
            const listaState = Array.isArray(recipients[campo]) ? recipients[campo] : [];
            const listaFallback = Array.isArray(fallback[campo]) ? fallback[campo] : [];
            const combinada = [...listaState, ...listaFallback];

            combinada.forEach((item) => {
                const emailNorm = this._normalizarCorreoCliente(
                    typeof item === 'string' ? item : (item && (item.email || item.correo || item.mail || item.valor))
                );
                if (emailNorm) {
                    set.add(emailNorm);
                    tieneDestinatariosActivos = true;
                }
            });
        });

        if (!tieneDestinatariosActivos) {
            const previosWindow = [
                ...(Array.isArray(window.CorreosExcluidosActuales) ? window.CorreosExcluidosActuales : []),
                ...(Array.isArray(window.CorreosSeleccionadosActuales) ? window.CorreosSeleccionadosActuales : []),
                ...(Array.isArray(window.correosExcluidos) ? window.correosExcluidos : [])
            ];

            previosWindow.forEach((item) => {
                const emailNorm = this._normalizarCorreoCliente(
                    typeof item === 'string' ? item : (item && (item.email || item.correo || item.mail || item.valor))
                );
                if (emailNorm) set.add(emailNorm);
            });
        }

        const listaExcluidos = Array.from(set);
        if (!this.state) this.state = {};
        this.state.correosSeleccionados = listaExcluidos;
        this.state.excluidos = listaExcluidos;
        this.state.correosExcluidos = listaExcluidos;

        window.CorreosSeleccionadosActuales = listaExcluidos;
        window.CorreosExcluidosActuales = listaExcluidos;
        window.correosExcluidos = listaExcluidos;

        return listaExcluidos;
    },

    _obtenerElementoIframeContactos() {
        const selectores = [
            '#gcModalContactos iframe',
            '#modalContactos iframe',
            '[data-modal-contactos] iframe',
            'iframe[src*="contactos"]'
        ];

        for (let i = 0; i < selectores.length; i++) {
            const $iframe = $(selectores[i]).first();
            if ($iframe.length && $iframe[0]) {
                return $iframe[0];
            }
        }

        const $cualquierIframe = $('iframe').filter(function () {
            return Boolean(this && this.contentWindow);
        }).first();

        return $cualquierIframe.length ? $cualquierIframe[0] : null;
    },

    _obtenerIframeContactos() {
        const el = this._obtenerElementoIframeContactos();
        return (el && el.contentWindow) ? el.contentWindow : null;
    },

    _enviarDatosInicialesContactos(campoDestino = 'para', fuente = 'usuarios', intentos = 0) {
        const fieldKey = this._resolverCampoDestino(campoDestino);
        const excluidos = this._sincronizarCorreosSeleccionados();
        const iframeEl = this._obtenerElementoIframeContactos();
        const targetWindow = (iframeEl && iframeEl.contentWindow) ? iframeEl.contentWindow : null;

        const payload = {
            campo: fieldKey,
            destino: fieldKey,
            fuente,
            excluidos,
            correosExcluidos: excluidos,
            correosSeleccionados: excluidos
        };

        if (!targetWindow) {
            if (intentos < 15) {
                setTimeout(() => this._enviarDatosInicialesContactos(fieldKey, fuente, intentos + 1), 80);
            }
            return;
        }

        if (window.$ && $.messenger && typeof $.messenger.send === 'function') {
            try {
                $.messenger.send(targetWindow, 'datos_iniciales_contactos', payload, '*');
            } catch (e) {}
        }

        try {
            targetWindow.postMessage(JSON.stringify({
                source: 'AppFramework',
                action: 'datos_iniciales_contactos',
                data: payload
            }), '*');
        } catch (e) {}
    },

    _abrirSelectorContactosIframe(campoDestino = 'para', opciones = {}) {
        const self = this;
        const fieldKey = this._resolverCampoDestino(campoDestino);
        const fuente = (opciones && opciones.fuente) || 'usuarios';
        const excluidos = this._sincronizarCorreosSeleccionados();

        if (!this.state) this.state = {};
        this.state.campoDestinoContactos = fieldKey;

        if (typeof opciones.onAbrirModal === 'function') {
            opciones.onAbrirModal({ campo: fieldKey, fuente, excluidos });
        } else if (window.ModalAPI && typeof window.ModalAPI.abrir === 'function') {
            window.ModalAPI.abrir({
                campo: fieldKey,
                destino: fieldKey,
                fuente,
                excluidos
            });
        } else if (typeof ModalAPI !== 'undefined' && ModalAPI && typeof ModalAPI.abrir === 'function') {
            ModalAPI.abrir({
                campo: fieldKey,
                destino: fieldKey,
                fuente,
                excluidos
            });
        }

        const iframeEl = this._obtenerElementoIframeContactos();
        if (iframeEl) {
            $(iframeEl).off('load.gcDatosIniciales').one('load.gcDatosIniciales', function () {
                self._enviarDatosInicialesContactos(fieldKey, fuente, 0);
            });
        }

        this._enviarDatosInicialesContactos(fieldKey, fuente, 0);
    },

    _cerrarModalContactos() {
        if (window.ModalAPI && typeof window.ModalAPI.cerrar === 'function') {
            window.ModalAPI.cerrar();
        } else if (typeof ModalAPI !== 'undefined' && ModalAPI && typeof ModalAPI.cerrar === 'function') {
            ModalAPI.cerrar();
        }
    },

    _setRecipients(fieldKey, lista = []) {
        const listaActual = this._asegurarArregloCampo(fieldKey);
        const normalizados = [];
        const vistos = new Set();

        (Array.isArray(lista) ? lista : []).forEach((item) => {
            const chip = this._normalizarDestinatario(item);
            if (!chip) return;
            const clave = this._normalizarCorreoCliente(chip.email);
            if (vistos.has(clave)) return;
            vistos.add(clave);
            normalizados.push(chip);
        });

        listaActual.length = 0;
        normalizados.forEach((chip) => listaActual.push(chip));
        window.__gcRecipientsFallback[fieldKey] = listaActual.slice();

        this._sincronizarCorreosSeleccionados();
        this._renderChips(fieldKey);
        this._notificarCambioBorradorDestinatarios(400);
    },

    _agregarChip(fieldKey, rawValor, nombreExtra = '') {
        const texto = String(rawValor || '').trim();
        if (!texto) return false;

        const partes = texto.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
        if (!partes.length) return false;

        const lista = this._asegurarArregloCampo(fieldKey);
        let agregado = false;

        partes.forEach((parte) => {
            const chip = this._normalizarDestinatario(
                nombreExtra ? { nombre: nombreExtra, email: parte } : parte
            );
            if (!chip) return;

            const yaExiste = lista.some(
                r => this._normalizarCorreoCliente(r.email) === this._normalizarCorreoCliente(chip.email)
            );
            if (!yaExiste) {
                lista.push(chip);
                agregado = true;
            }
        });

        if (agregado) {
            window.__gcRecipientsFallback[fieldKey] = lista.slice();
            this._sincronizarCorreosSeleccionados();
            this._renderChips(fieldKey);
            if (typeof this._acomodarComposers === 'function') {
                this._acomodarComposers();
            }
            this._notificarCambioBorradorDestinatarios(400);
        }

        return agregado;
    },

    _eliminarChip(fieldKey, index) {
        const lista = this._asegurarArregloCampo(fieldKey);
        if (index < 0 || index >= lista.length) return;

        lista.splice(index, 1);
        window.__gcRecipientsFallback[fieldKey] = lista.slice();
        this._sincronizarCorreosSeleccionados();
        this._renderChips(fieldKey);

        if (typeof this._acomodarComposers === 'function') {
            this._acomodarComposers();
        }
        this._notificarCambioBorradorDestinatarios(400);
    },

    _editarChip(fieldKey, index, nuevoValorRaw) {
        const lista = this._asegurarArregloCampo(fieldKey);
        if (index < 0 || index >= lista.length) return false;

        const actual = lista[index];
        const texto = String(nuevoValorRaw || '').trim();

        if (!texto) {
            this._eliminarChip(fieldKey, index);
            return true;
        }

        const tieneNombreFormato = /^.+<[^>]+>$/.test(texto);
        const partes = tieneNombreFormato
            ? [texto]
            : texto.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);

        const candidatos = [];
        const vistos = new Set();

        partes.forEach((parte, idxParte) => {
            const baseChip = this._normalizarDestinatario(parte);
            if (!baseChip) return;

            const nombreFinal = baseChip.nombre || (idxParte === 0 && !tieneNombreFormato && this._normalizarCorreoCliente(baseChip.email) === this._normalizarCorreoCliente(actual.email) ? (actual.nombre || '') : '');
            const chipFinal = {
                nombre: nombreFinal,
                email: baseChip.email,
                valido: this._esEmailValido(baseChip.email)
            };

            const clave = this._normalizarCorreoCliente(chipFinal.email);
            if (!clave || vistos.has(clave)) return;

            const duplicadoEnOtroIndice = lista.some(
                (item, i) => i !== index && this._normalizarCorreoCliente(item.email) === clave
            );
            if (duplicadoEnOtroIndice) return;

            vistos.add(clave);
            candidatos.push(chipFinal);
        });

        if (!candidatos.length) {
            this._renderChips(fieldKey);
            return false;
        }

        lista.splice(index, 1, ...candidatos);
        window.__gcRecipientsFallback[fieldKey] = lista.slice();
        this._sincronizarCorreosSeleccionados();
        this._renderChips(fieldKey);

        if (typeof this._acomodarComposers === 'function') {
            this._acomodarComposers();
        }
        this._notificarCambioBorradorDestinatarios(400);
        return true;
    },

    _iniciarEdicionChip($chip) {
        if (!$chip || !$chip.length || $chip.hasClass('is-editing')) return;

        const fieldKey = $chip.attr('data-field');
        const index = Number($chip.attr('data-index'));
        const lista = this._asegurarArregloCampo(fieldKey);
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
            this._editarChip(fieldKey, index, $input.val());
        };

        const cancelar = () => {
            if (finalizado) return;
            finalizado = true;
            this._renderChips(fieldKey);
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

    _renderChips(fieldKey) {
        const $q = typeof this._q === 'function' ? this._q.bind(this) : $;
        let $list = $q(`#gcChipsList_${fieldKey}`);
        if (!$list || !$list.length) {
            $list = $(`#gcChipsList_${fieldKey}`);
        }
        if (!$list || !$list.length) return;

        const lista = this._asegurarArregloCampo(fieldKey);
        this._sincronizarCorreosSeleccionados();

        const html = lista.map((item, idx) => {
            const textoVisible = item.nombre
                ? `${this._escaparHtml(item.nombre)} <span class="gc-chip-email">&lt;${this._escaparHtml(item.email)}&gt;</span>`
                : this._escaparHtml(item.email);
            const invalidClass = item.valido ? '' : ' is-invalid';

            return `
                <span class="gc-recipient-chip${invalidClass}" data-field="${fieldKey}" data-index="${idx}" title="Doble clic para editar">
                    <span class="gc-chip-text">${textoVisible}</span>
                    <button type="button" class="gc-chip-remove" data-field="${fieldKey}" data-index="${idx}" title="Quitar" aria-label="Quitar">&times;</button>
                </span>
            `;
        }).join('');

        $list.html(html);
        if (typeof this._setVisible === 'function' && lista.length > 0) {
            this._setVisible($list, true, 'flex');
        }
    },

    _aplicarContactosSeleccionados(payload = {}) {
        const self = this;
        const data = (payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object')
            ? payload.data
            : (payload || {});

        const fieldKey = this._resolverCampoDestino(data.campo || data.destino || data.field);
        const listaContactos = this._extraerListaContactos(data);

        if (!listaContactos.length) {
            this._cerrarModalContactos();
            this._sincronizarCorreosSeleccionados();
            return;
        }

        this._activarFilaCampo(fieldKey);
        const listaActual = this._asegurarArregloCampo(fieldKey);
        let huboCambios = false;

        for (let i = 0; i < listaContactos.length; i++) {
            const contacto = listaContactos[i];
            const chip = this._normalizarDestinatario(contacto);
            if (!chip) continue;

            const emailNorm = this._normalizarCorreoCliente(chip.email);
            const yaExiste = listaActual.some(
                (r) => this._normalizarCorreoCliente(r.email) === emailNorm
            );
            if (!yaExiste) {
                listaActual.push(chip);
                huboCambios = true;
            }
        }

        window.__gcRecipientsFallback[fieldKey] = listaActual.slice();
        this._sincronizarCorreosSeleccionados();
        this._cerrarModalContactos();
        this._renderChips(fieldKey);

        setTimeout(function () {
            const actual = self._asegurarArregloCampo(fieldKey);
            const $list = $(`#gcChipsList_${fieldKey}`);
            if ($list.length && actual.length > 0 && $list.children('.gc-recipient-chip').length < actual.length) {
                self._renderChips(fieldKey);
            }
        }, 20);

        if (huboCambios && typeof this._acomodarComposers === 'function') {
            this._acomodarComposers();
        }

        if (typeof this._cerrarPanelesContactos === 'function') {
            this._cerrarPanelesContactos();
        }

        if (huboCambios) {
            this._notificarCambioBorradorDestinatarios(400);
        }
    },

    _escucharMensajesContactos() {
        const self = this;

        if (window.$ && $.messenger && typeof $.messenger.on === 'function') {
            $.messenger.on('contactos_seleccionados', function (data, sourceWindow, origin) {
                if (data) {
                    self._ultimoMensajeContactos = Date.now();
                    self._aplicarContactosSeleccionados(data);
                }
            });
        }

        if (!this._listenerPostMessageContactos) {
            this._listenerPostMessageContactos = function (event) {
                const rawData = event && event.data;
                let parsed = rawData;

                if (typeof rawData === 'string') {
                    try {
                        parsed = JSON.parse(rawData);
                    } catch (e) {
                        return;
                    }
                }

                if (parsed && parsed.source === 'AppFramework' && parsed.action === 'contactos_seleccionados' && parsed.data) {
                    const ahora = Date.now();
                    if (self._ultimoMensajeContactos && (ahora - self._ultimoMensajeContactos) < 30) {
                        self._cerrarModalContactos();
                        return;
                    }
                    self._ultimoMensajeContactos = ahora;
                    self._aplicarContactosSeleccionados(parsed.data);
                }
            };
            window.addEventListener('message', this._listenerPostMessageContactos);
        }
    },

    async _asegurarContactosCargados() {
        if (!this.state) this.state = {};
        if (Array.isArray(this.state.contactos) && this.state.contactos.length) {
            return this.state.contactos;
        }
        if (Array.isArray(window.ContactosCorreoCache) && window.ContactosCorreoCache.length) {
            this.state.contactos = window.ContactosCorreoCache;
            return this.state.contactos;
        }
        if (typeof window.ObtenerContactosAPI === 'function') {
            const lista = await window.ObtenerContactosAPI();
            this.state.contactos = Array.isArray(lista) ? lista : [];
            return this.state.contactos;
        }
        return [];
    },

    _filtrarContactos(filtro = '') {
        if (!this.state) this.state = {};
        const q = this._normalizarTextoContacto(filtro);
        const contactos = Array.isArray(this.state.contactos) ? this.state.contactos : [];
        if (!q) return [];

        const excluidos = new Set(this._sincronizarCorreosSeleccionados());

        return contactos
            .filter((c) => {
                const emailNorm = this._normalizarCorreoCliente(c.email || c.correo || c.mail || '');
                if (!emailNorm || excluidos.has(emailNorm)) return false;

                const nombre = this._normalizarTextoContacto(c.nombre || c.name || '');
                const tipo = this._normalizarTextoContacto(c.tipo || '');
                return nombre.includes(q) || emailNorm.includes(q) || tipo.includes(q);
            })
            .slice(0, 10);
    },

    async _mostrarSugerenciasContactos(fieldKey, filtro = '') {
        const self = this;
        const $q = typeof this._q === 'function' ? this._q.bind(this) : $;
        const inputId = fieldKey === 'replyTo' ? '#gcInput_replyTo' : `#gcInput_${fieldKey}`;
        const $input = $q(inputId);
        if (!$input.length) return;

        const q = String(filtro || '').trim();
        if (!q || !window.sugerenciasCorreo) {
            if (window.sugerenciasCorreo) {
                window.sugerenciasCorreo.ocultar();
            }
            return;
        }

        await this._asegurarContactosCargados();
        const matches = this._filtrarContactos(q);

        if (!matches.length) {
            window.sugerenciasCorreo.ocultar();
            return;
        }

        let seleccionAplicada = false;

        window.sugerenciasCorreo.mostrar($input, matches, function (contacto) {
            if (seleccionAplicada) return;
            seleccionAplicada = true;

            const email = String(contacto.email || contacto.correo || contacto.mail || '').trim();
            const nombre = String(contacto.nombre || contacto.name || '').trim();

            if (email && typeof self._agregarChip === 'function') {
                self._agregarChip(fieldKey, email, nombre);
            }

            if (window.sugerenciasCorreo && typeof window.sugerenciasCorreo.ocultar === 'function') {
                window.sugerenciasCorreo.ocultar();
            }

            $input.val('');
        });
    },

    _cerrarPanelesContactos() {
        const $q = typeof this._q === 'function' ? this._q.bind(this) : $;
        $q('[id^="gcContactsPanel_"]').hide().empty();
        if (window.sugerenciasCorreo) {
            window.sugerenciasCorreo.ocultar();
        }
    }
});