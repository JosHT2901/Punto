/**
 * Bandeja de correo — ESTADO, URL, CONTROLES Y PAGINADOR.
 * Cargar antes de format, render, sync y ui.
 */
(function (window, $) {
    'use strict';

    window.CorreoBandeja = window.CorreoBandeja || {};
    const ns = window.CorreoBandeja;

    ns.CARPETAS_INICIALES = ['inbox', 'sent', 'drafts', 'spam', 'trash'];
    ns.CARPETAS_VALIDAS = ['inbox', 'starred', 'sent', 'drafts', 'spam', 'trash'];
    ns.FILTROS_VALIDOS = ['todos', 'no_leidos', 'destacados', 'adjuntos'];
    ns.LIMITES_VALIDOS = [12, 24, 48, 100];
    ns.SELECTOR_LIMITE = '#gc-select-limite';
    ns.SELECTOR_CHECK_TODOS = '#gc-check-seleccionar-todos, #gc-check-seleccionar-todos-activo';

    ns.PALETA_AVATARES = [
        '#2563eb', '#059669', '#dc2626', '#d97706',
        '#7c3aed', '#0891b2', '#db2777', '#475569'
    ];

    ns.tienePermisoCorreo = function tienePermisoCorreo(permiso) {
        if (!permiso) return true;
        if (window.PermisosService && typeof window.PermisosService.tienePermiso === 'function') {
            return Boolean(window.PermisosService.tienePermiso(permiso));
        }
        return true;
    };

    ns.leerUrlInicial = function leerUrlInicial() {
        const params = new URLSearchParams(window.location.search);
        const carpetaParam = String(params.get('carpeta') || 'inbox').toLowerCase();
        const filtroParam = String(params.get('filtro') || 'todos').toLowerCase();
        const vistaParam = String(params.get('vista') || '').toLowerCase();
        const paginaParam = parseInt(params.get('pagina') || '1', 10);
        const limiteParam = parseInt(params.get('limite') || '24', 10);
        const qParam = String(params.get('q') || '').trim();

        const vistaInicial = vistaParam === 'lista'
            ? 'lista'
            : (vistaParam === 'tarjetas'
                ? 'tarjetas'
                : ($('#boton-vista-lista').hasClass('activo') ? 'lista' : 'tarjetas'));

        return {
            carpeta: ns.CARPETAS_VALIDAS.includes(carpetaParam) ? carpetaParam : 'inbox',
            filtro: ns.FILTROS_VALIDOS.includes(filtroParam) ? filtroParam : 'todos',
            vista: vistaInicial,
            pagina: Number.isFinite(paginaParam) && paginaParam > 0 ? paginaParam : 1,
            limite: Number.isFinite(limiteParam) && ns.LIMITES_VALIDOS.includes(limiteParam) ? limiteParam : 24,
            buscar: qParam
        };
    };

    const urlInicial = ns.leerUrlInicial();

    ns.estadoUI = {
        carpeta: urlInicial.carpeta,
        filtro: urlInicial.filtro,
        buscar: urlInicial.buscar,
        pagina: urlInicial.pagina,
        limite: urlInicial.limite,
        totalServidor: null,
        mensajes: [],
        mensajesVisiblesPagina: [],
        seleccionados: new Set(),
        vista: urlInicial.vista,
        conteos: {},
        timerBusqueda: null,
        sincronizando: false,
        syncToken: 0,
        syncAbort: null,
        cargaToken: 0,
        mensajeAbiertoId: null,
        adjuntosVisor: []
    };

    ns.obtenerLimiteSeguro = function obtenerLimiteSeguro() {
        const lim = Number(ns.estadoUI.limite);
        if (Number.isFinite(lim) && lim > 0) {
            return lim;
        }
        ns.estadoUI.limite = 24;
        return 24;
    };

    ns.establecerValorCustomSelectLimite = function establecerValorCustomSelectLimite(limite) {
        const limSeguro = Number.isFinite(Number(limite)) && Number(limite) > 0 ? Number(limite) : 24;
        const $el = $(ns.SELECTOR_LIMITE);
        if (!$el.length) return;

        if ($el.is('select')) {
            if (parseInt($el.val(), 10) !== limSeguro) {
                $el.val(String(limSeguro));
            }
            return;
        }

        if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
            const actual = parseInt(window.CustomSelect.getValue(ns.SELECTOR_LIMITE), 10);
            if (actual !== limSeguro) {
                window.CustomSelect.setValue(ns.SELECTOR_LIMITE, String(limSeguro), false);
            }
        }
    };

    ns.inicializarSelectorLimite = function inicializarSelectorLimite() {
        const $wrap = $('#gc-select-limite-wrap');
        if (!$wrap.length) return;

        const limiteActual = ns.obtenerLimiteSeguro();

        if (typeof InsertarCustomSelect === 'function' && !$(ns.SELECTOR_LIMITE).length) {
            InsertarCustomSelect({
                contenedor: '#gc-select-limite-wrap',
                id: 'gc-select-limite',
                placeholder: String(limiteActual),
                buscador: false,
                opciones: ns.LIMITES_VALIDOS.map((n) => ({
                    value: String(n),
                    text: String(n),
                    selected: n === limiteActual
                })),
                onChange: function (valor) {
                    if (typeof ns.manejarCambioLimite === 'function') {
                        ns.manejarCambioLimite(valor);
                    }
                }
            });
        } else if (!$(ns.SELECTOR_LIMITE).length) {
            const opts = ns.LIMITES_VALIDOS.map((n) =>
                `<option value="${n}" ${n === limiteActual ? 'selected' : ''}>${n}</option>`
            ).join('');
            $wrap.html(`<select id="gc-select-limite" class="gc-paginador-select">${opts}</select>`);
        }
    };

    ns.sincronizarUrl = function sincronizarUrl(usarPush = false) {
        const url = new URL(window.location.href);
        url.searchParams.set('carpeta', ns.estadoUI.carpeta);
        url.searchParams.set('filtro', ns.estadoUI.filtro);
        url.searchParams.set('vista', ns.estadoUI.vista);
        url.searchParams.set('pagina', String(ns.estadoUI.pagina));
        url.searchParams.set('limite', String(ns.obtenerLimiteSeguro()));

        if (ns.estadoUI.buscar) {
            url.searchParams.set('q', ns.estadoUI.buscar);
        } else {
            url.searchParams.delete('q');
        }

        const destino = url.pathname + '?' + url.searchParams.toString() + url.hash;
        const actual = window.location.pathname + window.location.search + window.location.hash;

        if (destino !== actual) {
            const snapshot = {
                carpeta: ns.estadoUI.carpeta,
                filtro: ns.estadoUI.filtro,
                vista: ns.estadoUI.vista,
                pagina: ns.estadoUI.pagina,
                limite: ns.obtenerLimiteSeguro(),
                buscar: ns.estadoUI.buscar
            };
            if (usarPush) {
                window.history.pushState(snapshot, '', destino);
            } else {
                window.history.replaceState(snapshot, '', destino);
            }
        }
    };

    ns.aplicarControlesDeEstado = function aplicarControlesDeEstado() {
        $('#contenedor-filtros-correo .gc-nav-item').removeClass('is-active activo');
        const $btnCarpeta = $(`#contenedor-filtros-correo .gc-nav-item[data-carpeta="${ns.estadoUI.carpeta}"]`);
        if ($btnCarpeta.length) {
            $btnCarpeta.addClass('is-active');
        } else {
            $('#carpeta-inbox').addClass('is-active');
        }

        $('#gc-filtros-rapidos .gc-filtro-chip').removeClass('is-active');
        const $btnFiltro = $(`#gc-filtros-rapidos .gc-filtro-chip[data-filtro="${ns.estadoUI.filtro}"]`);
        if ($btnFiltro.length) {
            $btnFiltro.addClass('is-active');
        } else {
            $('#gc-filtros-rapidos .gc-filtro-chip[data-filtro="todos"]').addClass('is-active');
        }

        const esLista = ns.estadoUI.vista === 'lista';
        $('#boton-vista-lista').toggleClass('activo', esLista);
        $('#boton-vista-tarjetas').toggleClass('activo', !esLista);

        ns.establecerValorCustomSelectLimite(ns.obtenerLimiteSeguro());

        if ($('#buscador-correo').val() !== ns.estadoUI.buscar) {
            $('#buscador-correo').val(ns.estadoUI.buscar);
        }
        $('#btn-reset-buscador-correo').toggle(ns.estadoUI.buscar.length > 0);
    };

    ns.obtenerTotalItems = function obtenerTotalItems(listaFiltrada) {
        const items = Array.isArray(listaFiltrada) ? listaFiltrada : [];
        const hayFiltroLocal = ns.estadoUI.filtro !== 'todos' || Boolean(String(ns.estadoUI.buscar || '').trim());
        if (!hayFiltroLocal && ns.estadoUI.totalServidor !== null && ns.estadoUI.totalServidor >= items.length) {
            return Number(ns.estadoUI.totalServidor);
        }
        return items.length;
    };

    ns.construirBotonesPaginas = function construirBotonesPaginas(totalPaginas, actual) {
        const $numeros = $('#gc-pag-numeros');
        $numeros.empty();

        if (totalPaginas <= 1) return;

        const rango = [];
        for (let i = 1; i <= totalPaginas; i++) {
            if (i === 1 || i === totalPaginas || (i >= actual - 1 && i <= actual + 1)) {
                rango.push(i);
            } else if (rango[rango.length - 1] !== '...') {
                rango.push('...');
            }
        }

        rango.forEach((item) => {
            if (item === '...') {
                $numeros.append('<span class="px-1 text-gray-500">…</span>');
                return;
            }

            const $btn = $('<button>', {
                type: 'button',
                class: 'btn btn-secondary gc-paginador-btn fw-700' + (item === actual ? ' activo' : ''),
                text: String(item),
                'aria-label': 'Ir a página ' + item,
                'data-pagina': item
            });

            $numeros.append($btn);
        });
    };

    ns.actualizarPaginador = function actualizarPaginador(totalItems) {
        const $paginador = $('#gc-paginador');
        const total = Number(totalItems) || 0;
        const limite = ns.obtenerLimiteSeguro();

        if (total <= 0) {
            $('#gc-paginador-rango').text('0–0 de 0');
            $('#gc-pag-primera, #gc-pag-anterior, #gc-pag-siguiente, #gc-pag-ultima').prop('disabled', true);
            $('#gc-pag-numeros').empty();
            $paginador.removeClass('d-none');
            return;
        }

        const totalPaginas = Math.max(1, Math.ceil(total / limite));
        if (ns.estadoUI.pagina > totalPaginas) {
            ns.estadoUI.pagina = totalPaginas;
        }
        if (ns.estadoUI.pagina < 1) {
            ns.estadoUI.pagina = 1;
        }

        const inicio = (ns.estadoUI.pagina - 1) * limite;
        const fin = Math.min(inicio + limite, total);

        $('#gc-paginador-rango').text(`${inicio + 1}–${fin} de ${total}`);
        $('#gc-pag-primera, #gc-pag-anterior').prop('disabled', ns.estadoUI.pagina <= 1);
        $('#gc-pag-siguiente, #gc-pag-ultima').prop('disabled', ns.estadoUI.pagina >= totalPaginas);

        ns.construirBotonesPaginas(totalPaginas, ns.estadoUI.pagina);
        $paginador.removeClass('d-none');
    };
})(window, jQuery);