/**
 * Servicio independiente de sugerencias flotantes de correo.
 */
(function (window, $) {
    'use strict';

    class SugerenciasCorreoService {
        constructor(options = {}) {
            this.options = Object.assign({
                maxResultados: 10,
                debounceMs: 110,
                menuId: 'gcSugerenciasCorreoFlotante'
            }, options);

            this.$menu = null;
            this.items = [];
            this.activeIndex = -1;
            this.$inputActual = null;
            this.onSelectCallback = null;
            this.obtenerExcluidosCallback = null;
            this.debounceTimer = null;
            this._bound = false;
        }

        _notificarCambioBorrador(delayMs = 400) {
            if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.programarAutoGuardado === 'function') {
                window.BorradoresCorreoService.programarAutoGuardado(delayMs);
            }
        }

        _normalizar(texto = '') {
            return String(texto || '')
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .trim();
        }

        _escapar(texto = '') {
            return String(texto || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        _iniciales(nombre = '', email = '') {
            const base = String(nombre || email || '?').trim();
            const partes = base.split(/\s+/).filter(Boolean);
            if (partes.length >= 2) {
                return (partes[0][0] + partes[1][0]).toUpperCase();
            }
            return base.slice(0, 2).toUpperCase();
        }

        _asegurarMenu() {
            if (this.$menu && this.$menu.length) return this.$menu;

            let $el = $('#' + this.options.menuId);
            if (!$el.length) {
                $el = $(`<div id="${this.options.menuId}" class="gc-sugerencias-flotante" role="listbox"></div>`);
                $('body').append($el);
            }
            this.$menu = $el;

            if (!this._bound) {
                this._bindEventosGlobales();
                this._bound = true;
            }

            return this.$menu;
        }

        _bindEventosGlobales() {
            $(document).on('mousedown.sugerenciasCorreo', (e) => {
                if (!this.isVisible()) return;
                const enMenu = this.$menu && (this.$menu.is(e.target) || this.$menu.has(e.target).length > 0);
                const enInput = this.$inputActual && (this.$inputActual.is(e.target) || this.$inputActual.has(e.target).length > 0);
                if (!enMenu && !enInput) {
                    this.ocultar();
                }
            });

            $(window).on('resize.sugerenciasCorreo scroll.sugerenciasCorreo', () => {
                if (this.isVisible() && this.$inputActual && this.$inputActual.length) {
                    this._posicionar(this.$inputActual);
                }
            });

            this.$menu.on('mousemove', '.gc-sugerencia-item', (e) => {
                const idx = Number($(e.currentTarget).attr('data-index'));
                if (!Number.isNaN(idx) && idx !== this.activeIndex) {
                    this.activeIndex = idx;
                    this._actualizarActivo();
                }
            });

            this.$menu.on('mousedown', '.gc-sugerencia-item', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const idx = Number($(e.currentTarget).attr('data-index'));
                if (!Number.isNaN(idx)) {
                    this.seleccionar(idx);
                }
            });
        }

        async obtenerContactos(composerState = null) {
            if (composerState && Array.isArray(composerState.contactos) && composerState.contactos.length) {
                return composerState.contactos;
            }
            if (Array.isArray(window.ContactosCorreoCache) && window.ContactosCorreoCache.length) {
                return window.ContactosCorreoCache;
            }
            if (typeof window.ObtenerContactosAPI === 'function') {
                const lista = await window.ObtenerContactosAPI();
                const normalizada = Array.isArray(lista) ? lista : [];
                window.ContactosCorreoCache = normalizada;
                if (composerState) {
                    composerState.contactos = normalizada;
                }
                return normalizada;
            }
            return [];
        }

        _resolverExcluidos(composerState = null, excluidos = []) {
            const lista = [];

            if (Array.isArray(excluidos)) {
                lista.push(...excluidos);
            }
            if (typeof this.obtenerExcluidosCallback === 'function') {
                const desdeCb = this.obtenerExcluidosCallback();
                if (Array.isArray(desdeCb)) lista.push(...desdeCb);
            }
            if (composerState && Array.isArray(composerState.correosSeleccionados)) {
                lista.push(...composerState.correosSeleccionados);
            }
            if (Array.isArray(window.CorreosSeleccionadosActuales)) {
                lista.push(...window.CorreosSeleccionadosActuales);
            }

            const set = new Set();
            lista.forEach((item) => {
                const norm = this._normalizar(item);
                if (norm) set.add(norm);
            });
            return set;
        }

        filtrar(contactos = [], filtro = '', excluidos = [], composerState = null) {
            const q = this._normalizar(filtro);
            if (!q || !Array.isArray(contactos)) return [];

            const setExcluidos = this._resolverExcluidos(composerState, excluidos);

            return contactos
                .filter((c) => {
                    const email = String(c.email || c.correo || '').trim();
                    const emailNorm = this._normalizar(email);
                    if (!emailNorm || setExcluidos.has(emailNorm)) return false;

                    const nombre = this._normalizar(c.nombre || c.name || '');
                    const tipo = this._normalizar(c.tipo || '');
                    return nombre.includes(q) || emailNorm.includes(q) || tipo.includes(q);
                })
                .slice(0, this.options.maxResultados);
        }

        _render() {
            const $menu = this._asegurarMenu();

            if (!this.items.length) {
                $menu.hide().empty();
                return;
            }

            const headerHtml = `
                <div class="gc-sugerencias-header">
                    <span>Contactos sugeridos</span>
                    <span>${this.items.length}</span>
                </div>
            `;

            const itemsHtml = this.items.map((c, idx) => {
                const nombre = String(c.nombre || c.name || '').trim();
                const email = String(c.email || c.correo || '').trim();
                const tipo = String(c.tipo || '').trim();
                const activoClass = idx === this.activeIndex ? ' is-active' : '';
                const badgeClass = tipo.toLowerCase() === 'usuario' ? ' is-usuario' : '';

                return `
                    <button type="button" class="gc-sugerencia-item${activoClass}" data-index="${idx}" role="option" aria-selected="${idx === this.activeIndex ? 'true' : 'false'}">
                        <span class="gc-sugerencia-avatar">${this._escapar(this._iniciales(nombre, email))}</span>
                        <span class="gc-sugerencia-info">
                            <span class="gc-sugerencia-nombre">${this._escapar(nombre || email)}</span>
                            <span class="gc-sugerencia-email">${this._escapar(email)}</span>
                        </span>
                        ${tipo ? `<span class="gc-sugerencia-badge${badgeClass}">${this._escapar(tipo)}</span>` : ''}
                    </button>
                `;
            }).join('');

            $menu.html(headerHtml + itemsHtml);
            this._actualizarActivo();
        }

        _actualizarActivo() {
            if (!this.$menu || !this.$menu.length) return;
            const $items = this.$menu.find('.gc-sugerencia-item');
            $items.removeClass('is-active').attr('aria-selected', 'false');

            if (this.activeIndex >= 0 && this.activeIndex < $items.length) {
                const $actual = $items.eq(this.activeIndex).addClass('is-active').attr('aria-selected', 'true');
                const menuEl = this.$menu[0];
                const itemEl = $actual[0];
                if (itemEl.offsetTop < menuEl.scrollTop) {
                    menuEl.scrollTop = itemEl.offsetTop - 28;
                } else if (itemEl.offsetTop + itemEl.offsetHeight > menuEl.scrollTop + menuEl.clientHeight) {
                    menuEl.scrollTop = itemEl.offsetTop + itemEl.offsetHeight - menuEl.clientHeight + 6;
                }
            }
        }

        _posicionar($input) {
            const $menu = this._asegurarMenu();
            if (!$input || !$input.length) return;

            const rect = $input[0].getBoundingClientRect();
            const margin = 10;

            $menu.css({
                display: 'flex',
                visibility: 'hidden',
                top: '0px',
                left: '0px'
            });

            const menuW = $menu.outerWidth() || 380;
            const menuH = $menu.outerHeight() || 220;

            let left = rect.left;
            if (left + menuW > window.innerWidth - margin) {
                left = window.innerWidth - menuW - margin;
            }
            left = Math.max(margin, left);

            let top = rect.bottom + 6;
            if (top + menuH > window.innerHeight - margin && rect.top - menuH - 6 >= margin) {
                top = rect.top - menuH - 6;
            }
            top = Math.max(margin, Math.min(top, window.innerHeight - menuH - margin));

            $menu.css({
                top: `${Math.round(top)}px`,
                left: `${Math.round(left)}px`,
                visibility: 'visible'
            });
        }

        mostrar($input, contactos = [], onSelect = null) {
            if (!Array.isArray(contactos) || !contactos.length) {
                this.ocultar();
                return;
            }

            this.$inputActual = $($input);
            this.items = contactos;
            this.activeIndex = 0;
            this.onSelectCallback = typeof onSelect === 'function' ? onSelect : null;

            this._render();
            this._posicionar(this.$inputActual);
        }

        moverSeleccion(delta) {
            if (!this.isVisible() || !this.items.length) return false;
            const total = this.items.length;
            this.activeIndex = (this.activeIndex + delta + total) % total;
            this._actualizarActivo();
            return true;
        }

        seleccionar(index = this.activeIndex) {
            if (!this.items.length || index < 0 || index >= this.items.length) return false;
            const contacto = this.items[index];
            const callback = this.onSelectCallback;
            const $inp = this.$inputActual;
            this.ocultar();
            if (callback) {
                callback(contacto, $inp);
            }
            return true;
        }

        ocultar() {
            if (this.$menu && this.$menu.length) {
                this.$menu.hide().empty();
            }
            this.items = [];
            this.activeIndex = -1;
            this.onSelectCallback = null;
        }

        isVisible() {
            return Boolean(this.$menu && this.$menu.length && this.$menu.is(':visible'));
        }

        vincularInput(selector, { composer = null, alSeleccionar = null, obtenerExcluidos = null } = {}) {
            if (typeof obtenerExcluidos === 'function') {
                this.obtenerExcluidosCallback = obtenerExcluidos;
            }

            const ns = '.sugerenciasCorreoInput';
            $(document).off('input' + ns, selector).on('input' + ns, selector, (e) => {
                const $input = $(e.currentTarget);
                const filtro = $input.val();

                clearTimeout(this.debounceTimer);
                if (!String(filtro || '').trim()) {
                    this.ocultar();
                    return;
                }

                this.debounceTimer = setTimeout(async () => {
                    const state = composer ? composer.state : null;
                    const contactos = await this.obtenerContactos(state);
                    const excluidos = (composer && typeof composer._sincronizarCorreosSeleccionados === 'function')
                        ? composer._sincronizarCorreosSeleccionados()
                        : [];
                    const filtrados = this.filtrar(contactos, filtro, excluidos, state);

                    if (!filtrados.length) {
                        this.ocultar();
                        return;
                    }

                    this.mostrar($input, filtrados, (contacto) => {
                        if (typeof alSeleccionar === 'function') {
                            alSeleccionar(contacto, $input);
                            this._notificarCambioBorrador(400);
                        } else if (composer && typeof composer._agregarChip === 'function') {
                            const fieldKey = $input.attr('data-field') || 'para';
                            const email = String(contacto.email || contacto.correo || '').trim();
                            const nombre = String(contacto.nombre || contacto.name || '').trim();
                            const agregado = composer._agregarChip(fieldKey, email, nombre);
                            $input.val('').trigger('focus');
                            if (agregado) {
                                this._notificarCambioBorrador(400);
                            }
                        }
                    });
                }, this.options.debounceMs);
            });

            $(document).off('keydown' + ns, selector).on('keydown' + ns, selector, (e) => {
                if (!this.isVisible()) return;

                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.moverSeleccion(1);
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.moverSeleccion(-1);
                } else if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.seleccionar();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.ocultar();
                }
            });
        }
    }

    window.SugerenciasCorreoService = SugerenciasCorreoService;
    window.sugerenciasCorreo = new SugerenciasCorreoService();
})(window, jQuery);