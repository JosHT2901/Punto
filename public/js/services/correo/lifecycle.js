/**
 * Ciclo de vida: abrir un correo nuevo, editar un borrador, limpiar campos y cerrar.
 */
Object.assign(CorreoComposerService.prototype, {
    _q(selector) {
        if (this.$aside && this.$aside.length) {
            const $scoped = this.$aside.find(selector);
            if ($scoped.length) return $scoped;
        }
        return $(selector);
    },

    _extraerDatosBorradorRespuesta(resp) {
        if (!resp || typeof resp !== 'object') return null;
        if (resp.data && typeof resp.data === 'object') return resp.data;
        if (resp.borrador && typeof resp.borrador === 'object') return resp.borrador;
        if (resp.datos && typeof resp.datos === 'object') return resp.datos;
        return resp;
    },

    _limpiarCampos(datos = {}) {
        clearTimeout(this._autoSaveTimer);
        this._autoSaveTimer = null;
        this._savedRange = null;

        if (window.BorradoresCorreoService && window.BorradoresCorreoService._timerAutoGuardar) {
            clearTimeout(window.BorradoresCorreoService._timerAutoGuardar);
            window.BorradoresCorreoService._timerAutoGuardar = null;
        }

        if (typeof this._cerrarPanelesContactos === 'function') {
            this._cerrarPanelesContactos();
        }
        if (typeof this._cerrarPanelOpciones === 'function') {
            this._cerrarPanelOpciones();
        }

        const draftId = datos.id || datos.borrador_id || null;
        this.state.borradorId = draftId ? String(draftId) : null;
        this.state.asunto = String(datos.asunto || '');
        this.state.cuerpoHtml = String(datos.cuerpo || datos.cuerpo_html || '');
        this.state.adjuntos = [];
        this.state.adjuntosGuardados = Array.isArray(datos.adjuntos)
            ? datos.adjuntos.map(a => Object.assign({ listo: true, progreso: 100 }, a))
            : [];

        this._q('#gcBorradorId').val(this.state.borradorId || '');
        this._q('.gc-chip-input').val('');

        if (typeof this._setRecipients === 'function') {
            this._setRecipients('para', datos.para || datos.recipients_para || []);
            this._setRecipients('cc', datos.cc || datos.recipients_cc || []);
            this._setRecipients('cco', datos.cco || datos.recipients_cco || []);
            this._setRecipients('replyTo', datos.responder_a || datos.reply_to || datos.recipients_reply_to || []);
        }

        this.state.mostrarCc = this.state.recipients.cc.length > 0;
        this.state.mostrarCco = this.state.recipients.cco.length > 0;
        this.state.mostrarResponderA = this.state.recipients.replyTo.length > 0;

        this._setVisible(this._q('#gcRowCc'), this.state.mostrarCc, 'flex');
        this._setVisible(this._q('#gcRowCco'), this.state.mostrarCco, 'flex');
        this._setVisible(this._q('#gcRowReplyTo'), this.state.mostrarResponderA, 'flex');

        this._q('#gcAsunto').val(this.state.asunto);
        if (this.$editor && this.$editor.length) {
            this.$editor.html(this.state.cuerpoHtml);
            this.$editor.find('.gc-inline-img-wrap').removeClass('is-selected');
        }

        if (typeof this._renderAdjuntos === 'function') {
            this._renderAdjuntos();
        }

        if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.establecerBorradorId === 'function') {
            window.BorradoresCorreoService.establecerBorradorId(this.state.borradorId);
        }
        this._q('#gcStatus').text(this.state.borradorId ? `Borrador #${this.state.borradorId}` : 'Listo');
        this._q('#gcTitle').text(this.state.borradorId ? 'Editar borrador' : 'Nuevo mensaje');
    },

    _sincronizarVisibilidadAside() {
        if (!this.$aside || !this.$aside.length) return;

        if (this.state.abierto) {
            this.$aside.addClass('is-open');
            this.$aside.toggleClass('gc-minimized', Boolean(this.state.minimizado));
            this.$aside.toggleClass('gc-maximized', Boolean(this.state.maximizado));
            this._setVisible(this.$aside, true, 'flex');
        } else {
            this.$aside.removeClass('is-open gc-minimized gc-maximized');
            this._setVisible(this.$aside, false, 'flex');
        }

        if (typeof this._aplicarEstadoVisual === 'function') {
            this._aplicarEstadoVisual();
        }
        if (typeof this._acomodarComposers === 'function') {
            this._acomodarComposers();
        }
    },

    nuevoCorreo(prefill = {}) {
        this.state.abierto = true;
        this.state.minimizado = false;
        this.state.maximizado = false;
        this._limpiarCampos(prefill);
        this._sincronizarVisibilidadAside();
        setTimeout(() => this._q('#gcInput_para').trigger('focus'), 50);
    },

    editarBorrador(borradorOrId) {
        this.state.abierto = true;
        this.state.minimizado = false;
        this.state.maximizado = false;
        this._sincronizarVisibilidadAside();

        if (typeof borradorOrId === 'object' && borradorOrId !== null) {
            if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.cargarBorrador === 'function') {
                window.BorradoresCorreoService.cargarBorrador(borradorOrId);
            }
            this._limpiarCampos(borradorOrId);
            this._sincronizarVisibilidadAside();
            setTimeout(() => this.$editor && this.$editor.trigger('focus'), 50);
            return;
        }

        const idNum = Number(borradorOrId);
        if (!idNum) {
            this.nuevoCorreo();
            return;
        }

        this._q('#gcStatus').text('Cargando borrador...');

        if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.obtenerPorId === 'function') {
            window.BorradoresCorreoService.obtenerPorId(idNum)
                .then((resp) => {
                    const data = this._extraerDatosBorradorRespuesta(resp) || {};
                    this._limpiarCampos(data);
                    this._sincronizarVisibilidadAside();
                    setTimeout(() => this.$editor && this.$editor.trigger('focus'), 50);
                })
                .catch(() => {
                    this._q('#gcStatus').text('Error al cargar borrador');
                });
            return;
        }

        const url = (this.config && (this.config.urlBorradores || this.config.urlObtenerBorrador)) || 'controllers/borradores.php';
        const payload = { accion: 'obtener_borrador', id: idNum, borrador_id: idNum };

        const peticion = (window.AjaxService && typeof window.AjaxService.enviar === 'function')
            ? window.AjaxService.enviar(url, payload, false)
            : new Promise((resolve, reject) => {
                $.ajax({ url, method: 'POST', data: payload, dataType: 'json' }).done(resolve).fail(reject);
            });

        peticion
            .then((resp) => {
                const data = this._extraerDatosBorradorRespuesta(resp) || {};
                this._limpiarCampos(data);
                this._sincronizarVisibilidadAside();
                setTimeout(() => this.$editor && this.$editor.trigger('focus'), 50);
            })
            .catch(() => {
                this._q('#gcStatus').text('Error al cargar borrador');
            });
    },

    _hayContenidoParaGuardar() {
        if (typeof this._tieneContenido === 'function') {
            return Boolean(this._tieneContenido());
        }
        if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.tieneContenidoUtil === 'function') {
            return Boolean(window.BorradoresCorreoService.tieneContenidoUtil(window.BorradoresCorreoService.construirPayload()));
        }
        return false;
    },

    cerrar(guardarSiHayCambios = true) {
        clearTimeout(this._autoSaveTimer);
        this._autoSaveTimer = null;

        if (window.BorradoresCorreoService && window.BorradoresCorreoService._timerAutoGuardar) {
            clearTimeout(window.BorradoresCorreoService._timerAutoGuardar);
            window.BorradoresCorreoService._timerAutoGuardar = null;
        }

        if (typeof this._cerrarPanelOpciones === 'function') {
            this._cerrarPanelOpciones();
        }
        if (typeof this._cerrarPanelesContactos === 'function') {
            this._cerrarPanelesContactos();
        }

        const finalizar = () => {
            this.state.abierto = false;
            this.state.minimizado = false;
            this.state.maximizado = false;
            this._sincronizarVisibilidadAside();
        };

        const tieneContenido = this._hayContenidoParaGuardar();

        if (guardarSiHayCambios && tieneContenido) {
            if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.guardar === 'function') {
                Promise.resolve(window.BorradoresCorreoService.guardar({ forzar: true })).finally(finalizar);
                return;
            }
            if (typeof this.guardarBorrador === 'function') {
                Promise.resolve(this.guardarBorrador(true)).finally(finalizar);
                return;
            }
        }

        finalizar();
    }
});