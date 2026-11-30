/* =============================================
    SERVICIO: BUSCADOR UNIVERSAL (Independiente)
============================================= */
window.BuscadorUniversal = (function ($) {

    class BuscadorUniversalManager {
        constructor(config = {}) {
            this.inputId    = config.inputId;
            this.btnResetId = config.btnResetId;
            this.fuente     = Array.isArray(config.datos) ? config.datos : [];
            this.render     = typeof config.render === 'function' ? config.render : null;
            this.onSearch   = typeof config.onSearch === 'function' ? config.onSearch : null;
            this.delay      = Number.isFinite(config.delay) ? Math.max(0, config.delay) : 350;
            this.minChars   = Number.isFinite(config.minChars) ? Math.max(0, config.minChars) : 0;

            const normalizar = (texto) => String(texto ?? '')
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '');

            this.normalizar = config.normalizar || normalizar;

            // Filtro por defecto: busca en todos los valores primitivos del objeto (sin acentos y en minúsculas)
            this.filtroFn = config.filtroFn || ((item, term) => {
                if (!item || typeof item !== 'object') return false;
                return Object.values(item).some((val) => {
                    if (val === null || val === undefined || typeof val === 'object') return false;
                    return this.normalizar(val).includes(term);
                });
            });

            this.timer = null;
            this.ultimoTermino = null;
            this.$input = null;
            this.$btn = null;

            this.init();
        }

        setDatos(nuevosDatos, reRender = false) {
            this.fuente = Array.isArray(nuevosDatos) ? nuevosDatos : [];
            if (reRender && this.$input && this.$input.length) {
                const actual = String(this.$input.val() ?? '').trim();
                this._ejecutar(actual, true);
            }
        }

        cancelarPendiente() {
            if (this.timer) {
                clearTimeout(this.timer);
                this.timer = null;
            }
        }

        _ejecutar(terminoLimpio, forzar = false) {
            this.cancelarPendiente();

            const terminoNorm = this.normalizar(terminoLimpio);

            if (!forzar && terminoNorm === this.ultimoTermino) {
                return;
            }
            this.ultimoTermino = terminoNorm;

            // Si hay mínimo de caracteres y no está vacío, no dispara aún
            if (terminoNorm.length > 0 && terminoNorm.length < this.minChars) {
                if (this.render) {
                    this.render([], 'local', terminoNorm);
                }
                return;
            }

            if (Array.isArray(this.fuente) && this.fuente.length > 0) {
                const filtrados = terminoNorm === ''
                    ? this.fuente.slice()
                    : this.fuente.filter((item) => this.filtroFn(item, terminoNorm));

                if (this.render) {
                    this.render(filtrados, 'local', terminoNorm);
                }
            } else if (this.render && !this.onSearch) {
                // Si no hay datos locales ni búsqueda remota, limpia/renderiza vacío
                this.render([], 'local', terminoNorm);
            }

            if (this.onSearch) {
                this.onSearch(terminoNorm, terminoLimpio);
            }
        }

        _programarBusqueda(terminoLimpio, inmediata = false) {
            this.cancelarPendiente();

            if (this.$btn && this.$btn.length) {
                terminoLimpio.length > 0 ? this.$btn.show() : this.$btn.hide();
            }

            if (inmediata) {
                this._ejecutar(terminoLimpio);
                return;
            }

            this.timer = setTimeout(() => {
                this.timer = null;
                this._ejecutar(terminoLimpio);
            }, this.delay);
        }

        init() {
            this.$input = $(this.inputId);
            this.$btn   = this.btnResetId ? $(this.btnResetId) : $();

            if (!this.$input || this.$input.length === 0) {
                console.warn(`BuscadorUniversal: No se encontró el elemento input con selector "${this.inputId}"`);
                return;
            }

            // Limpia listeners previos en el mismo namespace si se reinicializa
            this.$input.off('.buscadorUniversal');
            if (this.$btn.length) {
                this.$btn.off('.buscadorUniversal');
            }

            // Esperar a que termine de escribir (debounce)
            this.$input.on('input.buscadorUniversal', (e) => {
                const termino = String($(e.target).val() ?? '').trim();
                this._programarBusqueda(termino, false);
            });

            // Disparar de inmediato con Enter o al perder el foco si quedó algo pendiente
            this.$input.on('keydown.buscadorUniversal', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const termino = String($(e.target).val() ?? '').trim();
                    this._programarBusqueda(termino, true);
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    this.limpiar();
                }
            });

            this.$input.on('blur.buscadorUniversal', () => {
                if (this.timer) {
                    const termino = String(this.$input.val() ?? '').trim();
                    this._programarBusqueda(termino, true);
                }
            });

            if (this.$btn.length) {
                const tieneTexto = String(this.$input.val() ?? '').trim().length > 0;
                tieneTexto ? this.$btn.show() : this.$btn.hide();

                this.$btn.on('click.buscadorUniversal', (e) => {
                    e.preventDefault();
                    this.limpiar();
                });
            }
        }

        limpiar() {
            this.cancelarPendiente();
            if (!this.$input || !this.$input.length) return;

            this.$input.val('');
            if (this.$btn && this.$btn.length) {
                this.$btn.hide();
            }
            this._ejecutar('', true);
            this.$input.focus();
        }

        destruir() {
            this.cancelarPendiente();
            if (this.$input && this.$input.length) {
                this.$input.off('.buscadorUniversal');
            }
            if (this.$btn && this.$btn.length) {
                this.$btn.off('.buscadorUniversal');
            }
        }
    }

    return {
        crear: (config) => new BuscadorUniversalManager(config)
    };

})(jQuery);