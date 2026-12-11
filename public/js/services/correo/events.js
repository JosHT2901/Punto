Object.assign(CorreoComposerService.prototype, {
    _notificarCambioBorradorEventos(delayMs = null) {
        const editorEl = (this.$editor && this.$editor[0])
            || (this.$aside && this.$aside.find('#gcCuerpo, .gc-rich-editor')[0])
            || document.getElementById('gcCuerpo');

        const asuntoEl = (this.$aside && this.$aside.find('#gcAsunto')[0])
            || document.getElementById('gcAsunto');

        if (!this.state) this.state = {};
        if (asuntoEl) {
            this.state.asunto = String(asuntoEl.value || '');
        }
        if (editorEl) {
            this.state.cuerpoHtml = String(editorEl.innerHTML || '');
        }

        const espera = typeof delayMs === 'number'
            ? delayMs
            : (this.config && typeof this.config.autoSaveDelayMs === 'number' ? this.config.autoSaveDelayMs : 700);

        if (typeof this._notificarCambioBorrador === 'function') {
            this._notificarCambioBorrador(espera);
        } else if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.programarAutoGuardado === 'function') {
            window.BorradoresCorreoService.programarAutoGuardado(espera);
        }
    },

    _obtenerExcluidosContactos() {
        const normalizar = (item) => {
            if (!item) return '';
            if (typeof item === 'string') return item.trim().toLowerCase();
            return String(item.correo || item.email || item.valor || '').trim().toLowerCase();
        };

        const globales = Array.isArray(window.CorreosSeleccionadosActuales)
            ? window.CorreosSeleccionadosActuales
            : [];
        const locales = Array.isArray(this.state && this.state.correosSeleccionados)
            ? this.state.correosSeleccionados
            : [];
        const extras = Array.isArray(this.config && this.config.correosExcluidos)
            ? this.config.correosExcluidos
            : [];

        return Array.from(
            new Set(
                [...globales, ...locales, ...extras]
                    .map(normalizar)
                    .filter(Boolean)
            )
        );
    },

    _abrirVentanaContactosIframe(fieldKey = 'para') {
        const excluidos = this._obtenerExcluidosContactos();
        const excluidosSet = new Set(excluidos);

        const normalizar = (item) => {
            if (!item) return '';
            if (typeof item === 'string') return item.trim().toLowerCase();
            return String(item.correo || item.email || item.valor || '').trim().toLowerCase();
        };

        const cacheContactos = Array.isArray(window.contactosCache)
            ? window.contactosCache
            : (Array.isArray(window.ContactosCorreoCache) ? window.ContactosCorreoCache : []);

        const contactosDisponibles = cacheContactos.filter((contacto) => {
            const email = normalizar(contacto);
            return !email || !excluidosSet.has(email);
        });

        const respuesta = {
            ok: true,
            campo: fieldKey,
            destino: fieldKey,
            excluidos,
            correosExcluidos: excluidos,
            contactos: contactosDisponibles
        };

        if (typeof window.CrearVentanaIframe !== 'function') {
            if (this.config && typeof this.config.onAbrirContactos === 'function') {
                this.config.onAbrirContactos(fieldKey, this, respuesta);
            }
            return;
        }

        window.CrearVentanaIframe(
            'Contactos',
            '../components/contactos.php',
            '620px',
            true,
            true,
            function (iframeElement) {
                if (window.$ && $.messenger && typeof $.messenger.send === 'function') {
                    $.messenger.send(iframeElement, 'datos_iniciales_contactos', respuesta);
                }
            }
        );
    },

    _abrirPanelOpciones($trigger, panelType) {
        if (!panelType) return;

        let $anchor = ($trigger && $trigger.length) ? $trigger : null;
        if (!$anchor || window.getComputedStyle($anchor[0]).display === 'none') {
            const $moreFallback = this._q('#gcFmtMore, [data-panel="more"]').first();
            if ($moreFallback.length) $anchor = $moreFallback;
        }
        if (!$anchor || !$anchor.length) return;

        const $panel = (this.$panel && this.$panel.length)
            ? this.$panel
            : $('#gcDropdownPanel');

        if (!$panel.length) return;

        if (typeof this._guardarSeleccionEditor === 'function') {
            this._guardarSeleccionEditor();
        }

        const isSameOpen = $panel.attr('data-active-panel') === panelType &&
            window.getComputedStyle($panel[0]).display !== 'none';

        if (isSameOpen) {
            this._cerrarPanelOpciones();
            return;
        }

        if (typeof this._cerrarPanelesContactos === 'function') {
            this._cerrarPanelesContactos();
        }

        $panel.attr('data-active-panel', panelType);
        $panel.html(this._obtenerHtmlPanel(panelType));

        if (panelType === 'color' && typeof this._marcarColoresActivos === 'function') {
            this._marcarColoresActivos($panel);
        }

        $panel[0].style.setProperty('display', 'flex', 'important');
        $panel[0].style.setProperty('visibility', 'hidden', 'important');

        const rect = $anchor[0].getBoundingClientRect();
        const panelRect = $panel[0].getBoundingClientRect();
        const margin = 8;

        let left = rect.left;
        if (left + panelRect.width > window.innerWidth - margin) {
            left = window.innerWidth - panelRect.width - margin;
        }
        left = Math.max(margin, left);

        let top = rect.bottom + 6;
        if (top + panelRect.height > window.innerHeight - margin) {
            top = rect.top - panelRect.height - 6;
        }
        top = Math.max(margin, top);

        $panel[0].style.setProperty('top', `${Math.round(top)}px`, 'important');
        $panel[0].style.setProperty('left', `${Math.round(left)}px`, 'important');
        $panel[0].style.setProperty('visibility', 'visible', 'important');
    },

    _cerrarPanelOpciones() {
        const $panel = (this.$panel && this.$panel.length)
            ? this.$panel
            : $('#gcDropdownPanel');

        if (!$panel.length) return;
        $panel.removeAttr('data-active-panel').empty();
        $panel[0].style.setProperty('display', 'none', 'important');
    },

    _bindRecipientEvents(ns) {
        if (!this.state) this.state = {};
        if (!this.state.recipients) this.state.recipients = {};

        this.$aside.on('click' + ns, '.gc-chips-box', (e) => {
            if ($(e.target).closest('.gc-chip-remove, .gc-contact-option, .gc-recipient-chip.is-editing, .gc-chip-edit-input').length) {
                return;
            }
            $(e.currentTarget).find('.gc-chip-input').trigger('focus');
        });

        this.$aside.on('dblclick' + ns, '.gc-recipient-chip', (e) => {
            if ($(e.target).closest('.gc-chip-remove, .gc-chip-edit-input').length) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._iniciarEdicionChip === 'function') {
                this._iniciarEdicionChip($(e.currentTarget));
            }
        });

        this.$aside.on('click' + ns, '.gc-chip-remove', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const $btn = $(e.currentTarget);
            this._eliminarChip($btn.attr('data-field'), Number($btn.attr('data-index')));
            this._notificarCambioBorradorEventos(400);
        });

        this.$aside.on('keydown' + ns, '.gc-chip-input', (e) => {
            if (window.sugerenciasCorreo && typeof window.sugerenciasCorreo.isVisible === 'function' && window.sugerenciasCorreo.isVisible()) {
                return;
            }

            const $input = $(e.currentTarget);
            const fieldKey = $input.attr('data-field');
            const val = $input.val();

            if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
                e.preventDefault();
                if (this._agregarChip(fieldKey, val)) {
                    $input.val('');
                    if (typeof this._cerrarPanelesContactos === 'function') {
                        this._cerrarPanelesContactos();
                    }
                    this._notificarCambioBorradorEventos(400);
                }
                return;
            }

            if (e.key === 'Backspace' && !val) {
                const lista = typeof this._asegurarArregloCampo === 'function'
                    ? this._asegurarArregloCampo(fieldKey)
                    : (this.state.recipients[fieldKey] || []);
                if (lista.length > 0) {
                    e.preventDefault();
                    this._eliminarChip(fieldKey, lista.length - 1);
                    this._notificarCambioBorradorEventos(400);
                }
            }
        });

        this.$aside.on('paste' + ns, '.gc-chip-input', (e) => {
            const $input = $(e.currentTarget);
            const fieldKey = $input.attr('data-field');
            const clipboard = (e.originalEvent && e.originalEvent.clipboardData)
                ? e.originalEvent.clipboardData.getData('text')
                : '';

            if (clipboard && /[\s,;]+/.test(clipboard.trim())) {
                e.preventDefault();
                if (this._agregarChip(fieldKey, clipboard)) {
                    $input.val('');
                    if (typeof this._cerrarPanelesContactos === 'function') {
                        this._cerrarPanelesContactos();
                    }
                    this._notificarCambioBorradorEventos(400);
                }
            }
        });

        this.$aside.on('input' + ns + ' focus' + ns, '.gc-chip-input', (e) => {
            const $input = $(e.currentTarget);
            const fieldKey = $input.attr('data-field');
            this.state.contactoCampoActivo = fieldKey;
            if (typeof this._mostrarSugerenciasContactos === 'function') {
                this._mostrarSugerenciasContactos(fieldKey, $input.val());
            }
        });

        this.$aside.on('blur' + ns, '.gc-chip-input', (e) => {
            const $input = $(e.currentTarget);
            const fieldKey = $input.attr('data-field');
            const val = String($input.val() || '').trim();
            if (val && typeof this._esEmailValido === 'function' && this._esEmailValido(val)) {
                this._agregarChip(fieldKey, val);
                $input.val('');
                this._notificarCambioBorradorEventos(400);
            }
        });

        this.$aside.on('click' + ns, '.gc-contact-option', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const $opt = $(e.currentTarget);
            const fieldKey = $opt.attr('data-field');
            this._agregarChip(fieldKey, $opt.attr('data-email'), $opt.attr('data-nombre'));
            this._q(`#gcInput_${fieldKey}`).val('').trigger('focus');
            if (typeof this._cerrarPanelesContactos === 'function') {
                this._cerrarPanelesContactos();
            }
            this._notificarCambioBorradorEventos(400);
        });

        this.$aside.on('click' + ns, '#gcBtnContacts, .gc-contact-trigger', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const $btn = $(e.currentTarget);
            const fieldKey = $btn.attr('data-contact-field') || this.state.contactoCampoActivo || 'para';
            this.state.contactoCampoActivo = fieldKey;

            if (typeof this._sincronizarCorreosSeleccionados === 'function') {
                this._sincronizarCorreosSeleccionados();
            }
            if (typeof this._cerrarPanelesContactos === 'function') {
                this._cerrarPanelesContactos();
            }
            if (typeof this._cerrarPanelOpciones === 'function') {
                this._cerrarPanelOpciones();
            }

            this._abrirVentanaContactosIframe(fieldKey);
        });
    },
    _bindMediaAndLinkEvents(ns) {
        const $fileInput = (this.$fileInput && this.$fileInput.length) ? this.$fileInput : this._q('#gcFileInput');
        const $imageInput = (this.$imageInput && this.$imageInput.length) ? this.$imageInput : this._q('#gcImageInput');
        const $dropZone = this._q('#gcDropZone');

        this.$aside.on('click' + ns, '#gcBtnAttach', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if ($fileInput.length) {
                $fileInput.val('').trigger('click');
            }
        });

        $fileInput.off('change' + ns).on('change' + ns, (e) => {
            const files = e.target && e.target.files;
            if (files && files.length && typeof this._agregarAdjuntos === 'function') {
                this._agregarAdjuntos(files);
            }
            $(e.target).val('');
        });

        this.$aside.on('click' + ns, '#gcBtnImage', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._guardarSeleccionEditor === 'function') {
                this._guardarSeleccionEditor();
            }
            if ($imageInput.length) {
                $imageInput.val('').trigger('click');
            }
        });

        $imageInput.off('change' + ns).on('change' + ns, (e) => {
            const files = e.target && e.target.files;
            if (files && files.length && typeof this._insertarImagenes === 'function') {
                this._insertarImagenes(files);
            }
            $(e.target).val('');
        });

        this.$aside.on('click' + ns, '#gcBtnLink', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._abrirModalEnlace === 'function') {
                this._abrirModalEnlace();
            }
        });

        if ($dropZone.length) {
            $dropZone.on('dragover' + ns + ' dragenter' + ns, (e) => {
                e.preventDefault();
                e.stopPropagation();
                $dropZone.addClass('is-drag-over');
            });

            $dropZone.on('dragleave' + ns + ' dragend' + ns, (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!$(e.relatedTarget).closest('#gcDropZone').length) {
                    $dropZone.removeClass('is-drag-over');
                }
            });

            $dropZone.on('drop' + ns, (e) => {
                e.preventDefault();
                e.stopPropagation();
                $dropZone.removeClass('is-drag-over');

                const dt = e.originalEvent && e.originalEvent.dataTransfer;
                const files = dt && dt.files;
                if (!files || !files.length) return;

                const allFiles = Array.from(files);
                const imgFiles = allFiles.filter(f => /^image\//i.test(f.type || '') || /\.(jpe?g|png|gif|webp|svg)$/i.test(f.name || ''));
                const docFiles = allFiles.filter(f => !imgFiles.includes(f));

                if (imgFiles.length && typeof this._insertarImagenes === 'function') {
                    this._insertarImagenes(imgFiles);
                }
                if (docFiles.length && typeof this._agregarAdjuntos === 'function') {
                    this._agregarAdjuntos(docFiles);
                }
            });
        }
    },

    async _descartarBorradorCompleto() {
        const st = this.state || {};
        const svc = window.BorradoresCorreoService;
        const borradorId = st.borradorId || st.idBorrador || st.id || (svc && (svc.borradorId || svc.idBorrador || svc.id)) || null;
        const usuarioId = (this.config && this.config.usuarioId) || st.usuarioId || (svc && svc.usuarioId) || null;

        if (svc && typeof svc.cancelarAutoGuardado === 'function') {
            svc.cancelarAutoGuardado();
        }
        if (svc && svc._timerAutoGuardado) {
            clearTimeout(svc._timerAutoGuardado);
            svc._timerAutoGuardado = null;
        }

        if (svc && typeof svc.descartar === 'function') {
            await svc.descartar(borradorId);
        } else if (svc && typeof svc.eliminar === 'function') {
            await svc.eliminar(borradorId);
        } else if (borradorId) {
            const url = (this.config && (this.config.urlDescartarBorrador || this.config.urlGuardarBorrador)) || 'api/correo_borrador_guardar.php';
            const formData = new FormData();
            formData.append('accion', 'descartar');
            formData.append('eliminar', '1');
            formData.append('borrador_id', borradorId);
            formData.append('id_borrador', borradorId);
            formData.append('id', borradorId);
            if (usuarioId !== null && usuarioId !== undefined) {
                formData.append('usuario_id', usuarioId);
                formData.append('usuarioId', usuarioId);
            }

            await fetch(url, {
                method: 'POST',
                body: formData
            });
        }

        if (svc) {
            if ('borradorId' in svc) svc.borradorId = null;
            if ('idBorrador' in svc) svc.idBorrador = null;
            if ('id' in svc) svc.id = null;
        }

        this.state = {
            ...(this.state || {}),
            borradorId: null,
            idBorrador: null,
            id: null,
            asunto: '',
            cuerpoHtml: '',
            adjuntos: [],
            adjuntosGuardados: [],
            recipients: { para: [], cc: [], cco: [], replyTo: [] }
        };

        this._q('#gcAsunto').val('');
        this._q('#gcCuerpo').empty();
        if (typeof this._renderAdjuntos === 'function') {
            this._renderAdjuntos();
        }
        if (typeof this.cerrar === 'function') {
            this.cerrar(false);
        }
    },

    async enviarCorreo(extra = {}) {
        const self = this;

        if (this.$aside && this.$aside.length && typeof this._agregarChip === 'function') {
            this.$aside.find('.gc-chip-input').each(function () {
                const $inp = $(this);
                const val = String($inp.val() || '').trim();
                const fieldKey = $inp.attr('data-field');
                if (val && fieldKey && self._agregarChip(fieldKey, val)) {
                    $inp.val('');
                }
            });
        }

        const st = this.state || {};
        const borradorId = st.borradorId || st.idBorrador || st.id || extra.borrador_id || '';

        const envioPromise = (window.EnviarCorreoService && typeof window.EnviarCorreoService.enviarDesdeComposer === 'function')
            ? window.EnviarCorreoService.enviarDesdeComposer(Object.assign({ borrador_id: borradorId }, extra))
            : (window.EnviarCorreoService && typeof window.EnviarCorreoService.enviar === 'function')
                ? window.EnviarCorreoService.enviar(Object.assign({
                    borrador_id: borradorId,
                    asunto: this._q('#gcAsunto').val() || st.asunto || '',
                    cuerpo_html: (this.$editor && this.$editor[0]) ? this.$editor[0].innerHTML : (this._q('#gcCuerpo').html() || st.cuerpoHtml || ''),
                    recipients: st.recipients || {},
                    _origen: 'composer'
                }, extra))
                : Promise.reject({ ok: false, mensaje: 'EnviarCorreoService no está disponible.' });

        const resp = await envioPromise;

        if (typeof this.cerrar === 'function') {
            this.cerrar(false);
        }

        return resp;
    },

    _bindHeaderAndRowEvents(ns) {
        this.$aside.on('click' + ns, '#gcBtnSend, [data-action="send"], [data-accion="enviar-correo"]', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
                await this.enviarCorreo();
            } catch (err) {
                console.error('Error al enviar el correo:', err);
            }
        });

        this.$aside.on('click' + ns, '#gcBtnDiscard, [data-action="discard"]', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
                await this._descartarBorradorCompleto();
            } catch (err) {
                console.error('Error al descartar el borrador:', err);
            }
        });

        this.$aside.on('click' + ns, '[data-header-action]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const action = $(e.currentTarget).attr('data-header-action');

            if (action === 'min') this.toggleMinimizar();
            else if (action === 'max') this.toggleMaximizar();
            else if (action === 'close') this.cerrar(true);
        });

        this.$aside.on('click' + ns, '#gcHeader', (e) => {
            if ($(e.target).closest('[data-header-action]').length) return;
            if (this.state && this.state.abierto && this.state.minimizado) {
                this.restaurar();
            }
        });

        this.$aside.on('click' + ns, '[data-action="print"]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._imprimirCorreo === 'function') {
                this._imprimirCorreo();
            }
        });

        this.$aside.on('input' + ns, '#gcAsunto', () => {
            if (typeof this._actualizarTituloDesdeAsunto === 'function') {
                this._actualizarTituloDesdeAsunto();
            }
            this._notificarCambioBorradorEventos(600);
        });

        this.$aside.on('click' + ns, '#gcToggleCc', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this._toggleRecipientRow('cc', 'mostrarCc', '#gcRowCc');
        });

        this.$aside.on('click' + ns, '#gcToggleCco', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this._toggleRecipientRow('cco', 'mostrarCco', '#gcRowCco');
        });

        this.$aside.on('click' + ns, '#gcToggleReplyTo', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this._toggleRecipientRow('replyTo', 'mostrarResponderA', '#gcRowReplyTo');
        });
    },

    _bindEditorAndDropdownEvents(ns) {
        this.$aside.on('click' + ns, '[data-panel]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const $btn = $(e.currentTarget);
            this._abrirPanelOpciones($btn, $btn.attr('data-panel'));
        });

        this.$aside.on('click' + ns, '.gc-cmd', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._restaurarSeleccionEditor === 'function') {
                this._restaurarSeleccionEditor();
            }
            const $el = $(e.currentTarget);
            const cmd = $el.attr('data-cmd');
            const block = $el.attr('data-block');
            if (cmd) document.execCommand(cmd, false, null);
            else if (block) document.execCommand('formatBlock', false, block);
            this._notificarCambioBorradorEventos(500);
        });

        this.$aside.on('input' + ns + ' keyup' + ns + ' blur' + ns, '#gcCuerpo', (e) => {
            if (typeof this._guardarSeleccionEditor === 'function') {
                this._guardarSeleccionEditor();
            }
            this._notificarCambioBorradorEventos(e.type === 'blur' ? 250 : 700);
        });

        this.$aside.on('mouseup' + ns, '#gcCuerpo', () => {
            if (typeof this._guardarSeleccionEditor === 'function') {
                this._guardarSeleccionEditor();
            }
        });

        $(document).on('click' + ns, '#gcDropdownPanel [data-panel]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const $subBtn = $(e.currentTarget);
            this._abrirPanelOpciones($subBtn, $subBtn.attr('data-panel'));
        });

        $(document).on('click' + ns, '#gcDropdownPanel [data-exec-font]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._restaurarSeleccionEditor === 'function') {
                this._restaurarSeleccionEditor();
            }
            document.execCommand('fontName', false, $(e.currentTarget).attr('data-exec-font'));
            this._cerrarPanelOpciones();
            this._notificarCambioBorradorEventos(500);
        });

        $(document).on('click' + ns, '#gcDropdownPanel [data-exec-size]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._restaurarSeleccionEditor === 'function') {
                this._restaurarSeleccionEditor();
            }
            document.execCommand('fontSize', false, $(e.currentTarget).attr('data-exec-size'));
            this._cerrarPanelOpciones();
            this._notificarCambioBorradorEventos(500);
        });

        $(document).on('click' + ns, '#gcDropdownPanel .gc-cmd', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._restaurarSeleccionEditor === 'function') {
                this._restaurarSeleccionEditor();
            }
            const $el = $(e.currentTarget);
            const cmd = $el.attr('data-cmd');
            const block = $el.attr('data-block');
            if (cmd) document.execCommand(cmd, false, null);
            else if (block) document.execCommand('formatBlock', false, block);
            this._cerrarPanelOpciones();
            this._notificarCambioBorradorEventos(500);
        });

        $(document).on('click' + ns, '#gcDropdownPanel [data-exec-fg]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._restaurarSeleccionEditor === 'function') {
                this._restaurarSeleccionEditor();
            }
            document.execCommand('foreColor', false, $(e.currentTarget).attr('data-exec-fg'));
            this._cerrarPanelOpciones();
            this._notificarCambioBorradorEventos(500);
        });

        $(document).on('click' + ns, '#gcDropdownPanel [data-exec-bg]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._restaurarSeleccionEditor === 'function') {
                this._restaurarSeleccionEditor();
            }
            document.execCommand('hiliteColor', false, $(e.currentTarget).attr('data-exec-bg'));
            this._cerrarPanelOpciones();
            this._notificarCambioBorradorEventos(500);
        });

        $(document).on('click' + ns, '#gcDropdownPanel [data-panel-action]', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const action = $(e.currentTarget).attr('data-panel-action');
            this._cerrarPanelOpciones();

            if (action === 'send-now' && typeof this.enviarCorreo === 'function') {
                this.enviarCorreo();
            } else if (action === 'save-draft') {
                if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.guardar === 'function') {
                    window.BorradoresCorreoService.guardar({ forzar: true });
                } else if (typeof this.guardarBorrador === 'function') {
                    this.guardarBorrador();
                }
            }
        });
    },

    _bindEvents() {
        if (!this.$aside || !this.$aside.length) return;

        const ns = `.gcComposer_${this._uid || 'default'}`;

        this.$aside.off(ns);
        $(document).off(ns);
        $(window).off(ns);

        this._bindHeaderAndRowEvents(ns);
        this._bindRecipientEvents(ns);
        this._bindMediaAndLinkEvents(ns);
        this._bindEditorAndDropdownEvents(ns);

        if (window.sugerenciasCorreo && typeof window.sugerenciasCorreo.vincularInput === 'function') {
            const selectorInputs = `#gcComposerAside[data-composer-id="${this._uid || ''}"] .gc-chip-input, #gcComposerAside .gc-chip-input`;
            window.sugerenciasCorreo.vincularInput(selectorInputs, {
                composer: this,
                obtenerExcluidos: () => typeof this._sincronizarCorreosSeleccionados === 'function'
                    ? this._sincronizarCorreosSeleccionados()
                    : this._obtenerExcluidosContactos()
            });
        }

        $(document).on('click' + ns, (e) => {
            if (!$(e.target).closest('#gcDropdownPanel, [data-panel]').length) {
                this._cerrarPanelOpciones();
            }
            if (!$(e.target).closest('.gc-chips-box, #gcBtnContacts, .gc-contact-trigger, .gc-sugerencias-flotante').length && typeof this._cerrarPanelesContactos === 'function') {
                this._cerrarPanelesContactos();
            }
        });

        if (typeof ResizeObserver !== 'undefined') {
            const $tb = this._q('.gc-format-toolbar').first();
            if ($tb.length) {
                if (this._toolbarObserver) {
                    this._toolbarObserver.disconnect();
                }
                this._toolbarObserver = new ResizeObserver(() => {
                    if (typeof this._actualizarToolbarResponsive === 'function') {
                        this._actualizarToolbarResponsive();
                    }
                });
                this._toolbarObserver.observe($tb[0]);
            }
        }

        $(window).on('resize' + ns, () => {
            if (this.state && this.state.abierto && typeof this._acomodarComposers === 'function') {
                this._acomodarComposers();
            }
            if (typeof this._actualizarToolbarResponsive === 'function') {
                this._actualizarToolbarResponsive();
            }
        });

        if (typeof this._actualizarToolbarResponsive === 'function') {
            this._actualizarToolbarResponsive();
        }
    }
});