(function (window, $) {
    'use strict';

    let excluidosContactosActuales = [];
    let contactosCacheAPI = [];
    let campoDestinoContactosActual = 'para';
    let timerBusquedaContactos = null;
    const idsSeleccionadosContactos = new Set();

    $(document).ready(function () {
        if (typeof window.MostrarCargando === 'function') {
            MostrarCargando('Obteniendo información...', false);
        }
    });

    function normalizarTexto(texto) {
        return String(texto || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .toLowerCase();
    }

    function normalizarCorreo(correo) {
        return String(correo || '').trim().toLowerCase();
    }

    function escaparHtml(texto) {
        return String(texto ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function extraerCorreoItem(item) {
        if (!item) return '';
        if (typeof item === 'string') return normalizarCorreo(item);
        return normalizarCorreo(item.email || item.correo || item.mail || item.valor || '');
    }

    function establecerExcluidosDesdePadre(listaExcluidos) {
        const set = new Set();
        if (Array.isArray(listaExcluidos)) {
            listaExcluidos.forEach((item) => {
                const norm = extraerCorreoItem(item);
                if (norm) set.add(norm);
            });
        }
        excluidosContactosActuales = Array.from(set);
        return excluidosContactosActuales;
    }

    function obtenerTextoBuscadorContactos() {
        const $input = $('#gcContactsSelectorApp #buscador-contactos').length
            ? $('#gcContactsSelectorApp #buscador-contactos')
            : $('#buscador-contactos');
        return String($input.val() || '');
    }

    function obtenerFuenteSeleccionadaContactos() {
        if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function' && $('#selectFuente').length) {
            return window.CustomSelect.getValue('#selectFuente') || 'usuarios';
        }
        return 'usuarios';
    }

    function actualizarContadorContactos(cantidad) {
        const $contador = $('#gcContactsCounter');
        if (!$contador.length) return;
        $contador.text(`${cantidad} ${cantidad === 1 ? 'contacto' : 'contactos'}`);
    }

    function actualizarContadorSeleccionados() {
        const $wrap = $('#gcSelectedCounterWrap');
        if (!$wrap.length) return;

        const total = idsSeleccionadosContactos.size;
        if (total > 0) {
            $wrap.html(`
                <div class="h-30 flex justify-center items-center text-blue-03618d px-2 fs-3 bg-btn-option-bg rounded-2xl fw-600">
                    <span class="texto-truncado">${total} seleccionados</span>
                </div>
            `);
        } else {
            $wrap.html('<span class="fs-2 fw-600 text-gray-600">0 seleccionados</span>');
        }
    }

    function obtenerChecksVisiblesContactos() {
        return $('#gcContactsList .gc-contact-check').filter(function () {
            const $el = $(this);
            if ($el.prop('disabled')) return false;
            if ($el.closest('.is-excluded, .d-none').length) return false;
            return this.offsetParent !== null;
        });
    }

    function sincronizarEstadoVisualContactos() {
        $('#gcContactsList .gc-contact-row').each(function () {
            const $row = $(this);
            const $check = $row.find('.gc-contact-check').first();
            const id = String($check.attr('data-id') || $row.attr('data-id') || '').trim();
            const marcado = Boolean(id && idsSeleccionadosContactos.has(id));

            $check.prop('checked', marcado);
            $row.toggleClass('activo bg-brand-soft border-brand-blue', marcado);
        });

        const $checkAll = $('#check-item-all');
        if ($checkAll.length) {
            const $visibles = obtenerChecksVisiblesContactos();
            const totalVisibles = $visibles.length;

            if (!totalVisibles) {
                $checkAll.prop('checked', false);
                $checkAll.prop('indeterminate', false);
            } else {
                let marcadosVisibles = 0;
                $visibles.each(function () {
                    if ($(this).prop('checked')) marcadosVisibles++;
                });

                const todosMarcados = marcadosVisibles === totalVisibles;
                const algunoMarcado = marcadosVisibles > 0 && marcadosVisibles < totalVisibles;

                $checkAll.prop('checked', todosMarcados);
                $checkAll.prop('indeterminate', algunoMarcado);
            }
        }

        actualizarContadorSeleccionados();
    }

    function renderizarListaContactos(fuente = 'usuarios', excluidos = excluidosContactosActuales, filtroBusqueda = '') {
        const $lista = $('#gcContactsList');
        if (!$lista.length) return;

        const fuenteNorm = normalizarTexto(fuente || 'usuarios') || 'usuarios';
        const excluidosSet = new Set((Array.isArray(excluidos) ? excluidos : []).map(extraerCorreoItem).filter(Boolean));
        const termino = normalizarTexto(filtroBusqueda);

        const contactosFiltrados = (Array.isArray(contactosCacheAPI) ? contactosCacheAPI : []).filter((item) => {
            if (!item) return false;

            const tipoItem = normalizarTexto(item.tipo);
            const coincideFuente =
                (fuenteNorm === 'usuarios' && (tipoItem === 'usuario' || tipoItem === 'usuarios')) ||
                (fuenteNorm === 'clientes' && (tipoItem === 'cliente' || tipoItem === 'clientes')) ||
                (!tipoItem);

            if (!coincideFuente) return false;

            const emailRaw = String(item.email || item.correo || item.mail || '').trim();
            const emailNorm = normalizarCorreo(emailRaw);
            if (emailNorm && excluidosSet.has(emailNorm)) return false;

            if (!termino) return true;

            const nombreNorm = normalizarTexto(item.nombre);
            const emailBuscable = normalizarTexto(emailRaw);
            return nombreNorm.includes(termino) || emailBuscable.includes(termino);
        });

        actualizarContadorContactos(contactosFiltrados.length);

        if (!contactosFiltrados.length) {
            $lista.find('div.gc-contact-row, label.gc-contact-row, label.btn-option').remove();
            if (typeof window.Contenedor_No_Resultados === 'function') {
                window.Contenedor_No_Resultados(
                    termino ? `Sin resultados para "${filtroBusqueda.trim()}"` : 'No se encontraron contactos disponibles',
                    $lista[0]
                );
            } else {
                $lista.html('<div class="p-4 text-center fs-2 text-gray-500">No se encontraron contactos disponibles</div>');
            }
            sincronizarEstadoVisualContactos();
            return;
        }

        $lista.find('#contenedor-no-resultados').addClass('d-none');

        const filasHtml = contactosFiltrados.map((item) => {
            const emailRaw = String(item.email || item.correo || item.mail || '').trim();
            const emailNorm = normalizarCorreo(emailRaw);
            const idRaw = String(item.id ?? emailNorm ?? '').trim();
            const id = escaparHtml(idRaw);
            const nombre = escaparHtml(item.nombre || 'Sin nombre');
            const email = escaparHtml(emailRaw);
            const emailAttr = escaparHtml(emailNorm);
            const tipoTexto = escaparHtml(item.tipo || (fuenteNorm === 'clientes' ? 'Cliente' : 'Usuario'));
            const inicial = escaparHtml((item.nombre || emailRaw || 'C').trim().charAt(0).toUpperCase());

            return `
                <div class="w-p-100 flex items-center gap-3 p-2 my-2 rounded-md border-1 border-default bg-white hover:bg-gray-100 transition gc-contact-row cursor-pointer" style="min-width: 0; overflow: hidden;" data-id="${id}" data-email="${emailAttr}">
                    <div class="w-20 flex justify-center items-center shrink-0" style="flex-shrink: 0;">
                        <input type="checkbox" class="checkbox-round gc-contact-check cursor-pointer" data-id="${id}" value="${email}">
                    </div>
                    <div class="w-30 h-30 rounded-full bg-brand-soft text-brand-blue fw-700 fs-3 flex justify-center items-center shrink-0" style="flex-shrink: 0;">
                        ${inicial}
                    </div>
                    <div class="flex-1 min-w-0 flex flex-column row-gap-1" style="min-width: 0; overflow: hidden;">
                        <div class="flex items-center justify-between gap-2" style="min-width: 0;">
                            <span class="fs-2 fw-600 text-gray-800 texto-truncado" style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${nombre}</span>
                            <span class="fs-1 fw-600 px-2 py-0-5 rounded-8 bg-gray-200 text-gray-700 shrink-0" style="flex-shrink: 0;">${tipoTexto}</span>
                        </div>
                        <span class="fs-1 text-gray-500" title="${email}" style="min-width: 0; overflow-wrap: anywhere; word-break: break-word;">${email}</span>
                    </div>
                </div>
            `;
        }).join('');

        $lista.html(filasHtml);
        sincronizarEstadoVisualContactos();
    }

    function ejecutarBusquedaContactosDebounced(valorTexto, delay = 250) {
        if (timerBusquedaContactos) {
            clearTimeout(timerBusquedaContactos);
            timerBusquedaContactos = null;
        }

        timerBusquedaContactos = setTimeout(function () {
            timerBusquedaContactos = null;
            const fuenteActiva = obtenerFuenteSeleccionadaContactos();
            renderizarListaContactos(fuenteActiva, excluidosContactosActuales, valorTexto);
        }, delay);
    }

    window.cargarContactosPorFuente = function (valorFuente = 'usuarios', excluidos = excluidosContactosActuales, limpiarSeleccion = false) {
        if (Array.isArray(excluidos)) {
            establecerExcluidosDesdePadre(excluidos);
        }
        if (limpiarSeleccion) {
            idsSeleccionadosContactos.clear();
        }
        const termino = obtenerTextoBuscadorContactos();
        renderizarListaContactos(valorFuente, excluidosContactosActuales, termino);
    };

    function inicializarSelectFuenteContactos(fuenteInicial = 'usuarios') {
        const $contenedor = $('#contenedor-select-fuente');
        if (!$contenedor.length) return;

        if ($('#selectFuente').length) {
            if (window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
                window.CustomSelect.setValue('#selectFuente', fuenteInicial, false);
            }
            return;
        }

        if (typeof InsertarCustomSelect !== 'function') return;

        InsertarCustomSelect({
            contenedor: '#contenedor-select-fuente',
            id: 'selectFuente',
            placeholder: 'Selecciona un módulo',
            opciones: [
                {
                    value: 'usuarios',
                    text: 'Usuarios',
                    selected: fuenteInicial === 'usuarios'
                },
                {
                    value: 'clientes',
                    text: 'Clientes',
                    selected: fuenteInicial === 'clientes'
                }
            ],
            buscador: false,
            onChange: function (valorFuente) {
                const fuenteActiva = valorFuente || obtenerFuenteSeleccionadaContactos();
                window.cargarContactosPorFuente(fuenteActiva, excluidosContactosActuales, true);
            }
        });
    }

    function emitirContactosSeleccionados() {
        if (!idsSeleccionadosContactos.size) return;

        const seleccionados = contactosCacheAPI.filter((item) => {
            const emailNorm = normalizarCorreo(item && (item.email || item.correo || item.mail));
            const idStr = String((item && item.id) ?? emailNorm ?? '').trim();
            return idsSeleccionadosContactos.has(idStr) || (emailNorm && idsSeleccionadosContactos.has(emailNorm));
        });

        const payloadEnvio = {
            campo: campoDestinoContactosActual,
            destino: campoDestinoContactosActual,
            contactos: seleccionados
        };

        const destinoPadre = window.parent && window.parent !== window
            ? window.parent
            : (window.top && window.top !== window ? window.top : null);

        if (destinoPadre) {
            if (window.$ && $.messenger && typeof $.messenger.send === 'function') {
                $.messenger.send(destinoPadre, 'contactos_seleccionados', payloadEnvio, '*');
            } else if (typeof destinoPadre.postMessage === 'function') {
                destinoPadre.postMessage(JSON.stringify({
                    source: 'AppFramework',
                    action: 'contactos_seleccionados',
                    data: payloadEnvio
                }), '*');
            }
        }

        idsSeleccionadosContactos.clear();
        sincronizarEstadoVisualContactos();
    }

    function aplicarExcluidosRecibidos(payload) {
        const data = (payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object')
            ? payload.data
            : (payload || {});

        const rawExcluidos = Array.isArray(data.excluidos)
            ? data.excluidos
            : (Array.isArray(data.correosExcluidos)
                ? data.correosExcluidos
                : (Array.isArray(data.correosSeleccionados) ? data.correosSeleccionados : []));

        establecerExcluidosDesdePadre(rawExcluidos);

        if (contactosCacheAPI.length) {
            const fuenteActiva = obtenerFuenteSeleccionadaContactos();
            renderizarListaContactos(fuenteActiva, excluidosContactosActuales, obtenerTextoBuscadorContactos());
        }
    }

    async function procesarDatosIniciales(rawData) {
        try {
            if (!contactosCacheAPI.length) {
                const lista = typeof window.ObtenerContactosAPI === 'function'
                    ? await window.ObtenerContactosAPI()
                    : (Array.isArray(window.ObtenerContactosAPI) ? window.ObtenerContactosAPI : []);

                contactosCacheAPI = Array.isArray(lista) ? lista : [];
            }

            const payload = (rawData && typeof rawData === 'object' && rawData.data && typeof rawData.data === 'object')
                ? rawData.data
                : (rawData || {});

            campoDestinoContactosActual = payload.campo || payload.destino || 'para';

            const rawExcluidos = Array.isArray(payload.excluidos)
                ? payload.excluidos
                : (Array.isArray(payload.correosExcluidos)
                    ? payload.correosExcluidos
                    : (Array.isArray(payload.correosSeleccionados) ? payload.correosSeleccionados : []));

            establecerExcluidosDesdePadre(rawExcluidos);

            if (timerBusquedaContactos) {
                clearTimeout(timerBusquedaContactos);
                timerBusquedaContactos = null;
            }
            idsSeleccionadosContactos.clear();
            $('#gcContactsSelectorApp #buscador-contactos, #buscador-contactos').val('');

            const fuenteInicial = payload.fuente || 'usuarios';
            inicializarSelectFuenteContactos(fuenteInicial);

            const fuenteActiva = obtenerFuenteSeleccionadaContactos();
            window.cargarContactosPorFuente(fuenteActiva, excluidosContactosActuales, true);
        } finally {
            if (typeof window.OcultarCargando === 'function') {
                OcultarCargando();
            }
        }
    }

    // Cambio en checkbox individual
    $(document)
        .off('change.gcContactosItem')
        .on('change.gcContactosItem', '#gcContactsList .gc-contact-check', function (e) {
            e.stopPropagation();
            const id = String($(this).attr('data-id') || '').trim();
            if (!id) return;

            if ($(this).prop('checked')) {
                idsSeleccionadosContactos.add(id);
            } else {
                idsSeleccionadosContactos.delete(id);
            }

            sincronizarEstadoVisualContactos();
        });

    // Clic en cualquier parte de la tarjeta
    $(document)
        .off('click.gcContactosRow')
        .on('click.gcContactosRow', '#gcContactsList .gc-contact-row', function (e) {
            if ($(e.target).is('.gc-contact-check') || $(e.target).closest('.gc-contact-check').length) {
                return;
            }

            const $check = $(this).find('.gc-contact-check').first();
            if (!$check.length || $check.prop('disabled')) return;

            const id = String($check.attr('data-id') || $(this).attr('data-id') || '').trim();
            if (!id) return;

            const nuevoEstado = !idsSeleccionadosContactos.has(id);
            if (nuevoEstado) {
                idsSeleccionadosContactos.add(id);
            } else {
                idsSeleccionadosContactos.delete(id);
            }

            sincronizarEstadoVisualContactos();
        });

    // Cambio en "Seleccionar todos"
    $(document)
        .off('change.gcContactosAll')
        .on('change.gcContactosAll', '#check-item-all', function () {
            const marcar = $(this).prop('checked');
            const $visibles = obtenerChecksVisiblesContactos();

            $visibles.each(function () {
                const id = String($(this).attr('data-id') || '').trim();
                if (!id) return;

                if (marcar) {
                    idsSeleccionadosContactos.add(id);
                } else {
                    idsSeleccionadosContactos.delete(id);
                }
            });

            sincronizarEstadoVisualContactos();
        });

    // Búsqueda con espera (debounce) al terminar de escribir
    $(document)
        .off('input.gcContactosBuscar keydown.gcContactosBuscar')
        .on('input.gcContactosBuscar', '#gcContactsSelectorApp #buscador-contactos, #buscador-contactos', function () {
            ejecutarBusquedaContactosDebounced($(this).val(), 250);
        })
        .on('keydown.gcContactosBuscar', '#gcContactsSelectorApp #buscador-contactos, #buscador-contactos', function (e) {
            if (e.key === 'Escape') {
                if (timerBusquedaContactos) {
                    clearTimeout(timerBusquedaContactos);
                    timerBusquedaContactos = null;
                }
                $(this).val('');
                const fuenteActiva = obtenerFuenteSeleccionadaContactos();
                renderizarListaContactos(fuenteActiva, excluidosContactosActuales, '');
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (timerBusquedaContactos) {
                    clearTimeout(timerBusquedaContactos);
                    timerBusquedaContactos = null;
                }
                const fuenteActiva = obtenerFuenteSeleccionadaContactos();
                renderizarListaContactos(fuenteActiva, excluidosContactosActuales, $(this).val());
            }
        });

    // Botón enviar / confirmar selección
    $(document)
        .off('click.gcContactosConfirmar')
        .on('click.gcContactosConfirmar', '#gcBtnConfirmarSeleccion, #btnEnviarContactos, [data-accion="enviar-contactos"]', function (e) {
            e.preventDefault();
            emitirContactosSeleccionados();
        });

    // Recepción inicial y actualización de excluidos desde ventana padre
    if (window.$ && $.messenger && typeof $.messenger.on === 'function') {
        $.messenger.on('actualizar_excluidos_contactos', function (data) {
            aplicarExcluidosRecibidos(data);
        });

        $.messenger.on('datos_iniciales_contactos', function (data) {
            console.log(data)
            procesarDatosIniciales(data);
        });
    }

    window.addEventListener('message', function (event) {
        let parsed = event && event.data;
        if (typeof parsed === 'string') {
            try {
                parsed = JSON.parse(parsed);
            } catch (e) {
                return;
            }
        }
        if (parsed && parsed.source === 'AppFramework') {
            if (parsed.action === 'actualizar_excluidos_contactos') {
                aplicarExcluidosRecibidos(parsed.data);
            } else if (parsed.action === 'datos_iniciales_contactos') {
                procesarDatosIniciales(parsed.data);
            }
        }
    });
})(window, window.jQuery);