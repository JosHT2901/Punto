const ModalAPI = {
    _onClose: null,
    _config: {},
    _esModalCargando: false,
    _cerrando: false,
    _timerCierre: null,
    _tieneCargaSuperpuesta: false,
    _estadoPrevioCarga: null,

    get $overlay() { return $('#modal-overlay'); },
    get $modalContent() { return $('#modal-content'); },
    get $tituloContainer() { return $('#modal-titulo-container'); },
    get $tituloTexto() { return $('#modal-titulo-texto'); },
    get $bodyContent() { return $('#modal-body-content'); },
    get $btnCerrar() { return $('#btn-cerrar-modal'); },

    estaAbierto() {
        return !this.$overlay.hasClass('d-none');
    },

    /**
     * Abre un modal. Si ya hay uno abierto y el nuevo es de carga, lo superpone sin cerrarlo.
     */
    abrir(p = {}) {
        const esNuevoCargando = p.esCargando === true;

        // Si ya hay un modal/iframe abierto y abren uno de carga, lo superponemos sin destruir el actual
        if (esNuevoCargando && this.estaAbierto() && !this._esModalCargando && !this._cerrando) {
            this.mostrarCargaSobreModal(p.textoCarga || 'Cargando...', p.transparencia ?? true, p.contenido || null);
            return;
        }

        // Si ya está abierto el mismo modal de carga, solo actualiza el contenido sin parpadear
        if (this.estaAbierto() && this._esModalCargando && esNuevoCargando && !this._cerrando) {
            this._actualizarContenidoCargando(p);
            return;
        }

        // Si abrimos un modal o iframe normal mientras había carga superpuesta, limpiamos el estado de carga
        if (!esNuevoCargando && this._tieneCargaSuperpuesta) {
            this._limpiarCapaCarga();
        }

        // Si ya hay un modal abierto o cerrándose, cerramos primero de forma secuencial
        if (this.estaAbierto() || this._cerrando) {
            this.cerrar(() => {
                this._ejecutarApertura(p);
            });
        } else {
            this._ejecutarApertura(p);
        }
    },

    _actualizarContenidoCargando(p) {
        if (p.contenido !== undefined) {
            this.$bodyContent.empty().append(p.contenido);
        }
        if (p.titulo !== undefined) {
            this.$tituloTexto.text(p.titulo);
            this.$tituloContainer.toggleClass('d-none', !p.titulo);
        }
    },

    /**
     * Muestra una capa de carga sobre el modal/iframe actual sin destruir su DOM ni eventos.
     */
    mostrarCargaSobreModal(texto = 'Cargando...', transparencia = true, $contenidoClonado = null) {
        if (!this.estaAbierto()) {
            this._ejecutarApertura({
                titulo: '',
                cerrarBtn: false,
                overlayClick: false,
                altura: 200,
                transparencia: transparencia,
                contenido: $contenidoClonado || `<div class="p-3 text-center"><span class="js-loading-text">${texto}</span></div>`,
                esCargando: true
            });
            return;
        }

        this._limpiarCapaCarga();
        this._tieneCargaSuperpuesta = true;

        const $capa = $('<div>', {
            id: 'modal-carga-superpuesta',
            css: {
                position: 'absolute',
                inset: '0',
                zIndex: '9999',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: transparencia ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.96)',
                borderRadius: 'inherit'
            }
        });

        if ($contenidoClonado && $contenidoClonado.length) {
            $capa.append($contenidoClonado);
        } else {
            $capa.append(`<div class="py-3 text-center"><div class="spinner-border mb-2" role="status"></div><div class="js-loading-text">${texto}</div></div>`);
        }

        if (this.$modalContent.css('position') === 'static') {
            this.$modalContent.css('position', 'relative');
        }

        this.$modalContent.append($capa);
    },

    _limpiarCapaCarga() {
        $('#modal-carga-superpuesta').remove();
        this._tieneCargaSuperpuesta = false;
        this._estadoPrevioCarga = null;
    },

    /**
     * Oculta únicamente la capa de carga superpuesta sin cerrar el modal/iframe de fondo.
     */
    ocultarCargaSobreModal(callback = null) {
        this._limpiarCapaCarga();
        if (typeof callback === 'function') {
            callback();
        }
    },

    // Método interno para renderizar el modal
    _ejecutarApertura(p) {
        if (this._timerCierre) {
            clearTimeout(this._timerCierre);
            this._timerCierre = null;
        }
        this._cerrando = false;
        this._limpiarCapaCarga();

        const esCargando = p.esCargando === true;
        this._esModalCargando = esCargando;

        this._config = {
            titulo: p.titulo || '',
            contenido: p.contenido || '',
            cerrarBtn: p.cerrarBtn ?? !esCargando,
            overlayClick: p.overlayClick ?? !esCargando,
            transparencia: p.transparencia ?? true,
            altura: p.altura || 'auto',
            anchoMax: p.anchoMax || '400px',
            onClose: typeof p.onClose === 'function' ? p.onClose : null
        };

        this._onClose = this._config.onClose;

        this.$modalContent.css({
            'max-width': this._config.anchoMax,
            'width': '100%',
            'height': typeof this._config.altura === 'number' ? `${this._config.altura}px` : this._config.altura
        });

        // Usar empty() + append() conserva intactos los elementos jQuery y sus eventos (como el 'load' del iframe)
        this.$bodyContent.empty().append(this._config.contenido);

        this.$tituloTexto.text(this._config.titulo);
        this.$tituloContainer.toggleClass('d-none', !this._config.titulo);
        this.$btnCerrar.toggleClass('d-none', !this._config.cerrarBtn);

        if (this._config.transparencia) {
            this.$overlay.css('background-color', 'rgba(0, 0, 0, 0.6)');
        } else {
            this.$overlay.css('background-color', 'white');
        }

        $('body').css('overflow', 'hidden');
        this.$overlay.removeClass('d-none');
        setTimeout(() => {
            if (!this._cerrando) {
                this.$overlay.css('opacity', '1');
            }
        }, 10);

        this._bindEvents();
    },

    /**
     * Cierra específicamente la carga (superpuesta o modal de carga) sin tocar otros modales.
     */
    cerrarCargando(callback = null) {
        if (this._tieneCargaSuperpuesta) {
            this.ocultarCargaSobreModal(callback);
            return;
        }

        if (this._esModalCargando && (this.estaAbierto() || this._cerrando)) {
            this.cerrar(callback);
        } else {
            if (typeof callback === 'function') {
                callback();
            }
        }
    },

    /**
     * Cierra el modal actual.
     */
    cerrar(callback = null) {
        if (!this.estaAbierto() && !this._cerrando) {
            this._esModalCargando = false;
            this._limpiarCapaCarga();
            if (typeof callback === 'function') callback();
            return;
        }

        if (this._cerrando && this._timerCierre) {
            const prevTimer = this._timerCierre;
            clearTimeout(prevTimer);
            this._timerCierre = setTimeout(() => {
                this._finalizarCierre(callback);
            }, 100);
            return;
        }

        this._cerrando = true;
        this.$overlay.css('opacity', '0');

        this._timerCierre = setTimeout(() => {
            this._finalizarCierre(callback);
        }, 100);
    },

    _finalizarCierre(callback = null) {
        this._timerCierre = null;
        this._limpiarCapaCarga();
        this.$overlay.addClass('d-none');
        $('body').css('overflow', '');
        this.$bodyContent.empty();
        $(document).off('keydown.modal');

        this.$overlay.css('background-color', '');
        this.$modalContent.css({ 'max-width': '', 'height': '', 'width': '' });

        this._esModalCargando = false;
        this._cerrando = false;

        if (this._onClose) {
            const fnClose = this._onClose;
            this._onClose = null;
            fnClose();
        }

        if (typeof callback === 'function') {
            callback();
        }
    },

    _bindEvents() {
        this.$btnCerrar.off('click.modal').on('click.modal', (e) => {
            e.stopPropagation();
            if (!this._esModalCargando && !this._tieneCargaSuperpuesta && this._config.cerrarBtn) {
                this.cerrar();
            }
        });

        this.$overlay.off('click.modal').on('click.modal', (e) => {
            if (e.target === this.$overlay[0] && !this._esModalCargando && !this._tieneCargaSuperpuesta && this._config.overlayClick && this._config.cerrarBtn) {
                this.cerrar();
            }
        });

        $(document).off('keydown.modal').on('keydown.modal', (e) => {
            if (e.key === 'Escape' && this.estaAbierto() && !this._esModalCargando && !this._tieneCargaSuperpuesta && this._config.cerrarBtn) {
                this.cerrar();
            }
        });
    }
};