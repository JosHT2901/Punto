/**
 * Bandeja de correo — RENDERIZADO Y SELECCIÓN.
 * Cargar después de correo-bandeja.format.js.
 */
(function (window, $) {
    'use strict';

    window.CorreoBandeja = window.CorreoBandeja || {};
    const ns = window.CorreoBandeja;

    const CARPETAS_FALLBACK = ['inbox', 'starred', 'sent', 'drafts', 'spam', 'trash'];
    const SELECTOR_CHECK_TODOS_FALLBACK = '#gc-check-seleccionar-todos, #gc-check-seleccionar-todos-activo';

    function obtenerCarpetasValidas() {
        return Array.isArray(ns.CARPETAS_VALIDAS) && ns.CARPETAS_VALIDAS.length
            ? ns.CARPETAS_VALIDAS
            : CARPETAS_FALLBACK;
    }

    function obtenerSelectorCheckTodos() {
        return ns.SELECTOR_CHECK_TODOS || SELECTOR_CHECK_TODOS_FALLBACK;
    }

    function sanitizarColorCss(color) {
        const valor = String(color ?? '').trim();
        if (/^#[0-9a-fA-F]{3,8}$/.test(valor) || /^rgba?\(\s*[\d.\s,%]+\)$/.test(valor)) {
            return valor;
        }
        return '#3b82f6';
    }

    const verificarPermiso = (permiso) => {
        if (window.PermisosService && typeof window.PermisosService.tienePermiso === 'function') {
            return Boolean(window.PermisosService.tienePermiso(permiso));
        }
        return true;
    };

    ns.obtenerPermisosCorreo = function obtenerPermisosCorreo() {
        const permisos = {
            ver: verificarPermiso('ver_correo'),
            enviar: verificarPermiso('enviar_correo'),
            sincronizar: verificarPermiso('sincronizar_correo'),
            eliminar: verificarPermiso('eliminar_correo')
        };

        window.permiso_ver_correo = permisos.ver;
        window.permiso_enviar_correo = permisos.enviar;
        window.permiso_sincronizar_correo = permisos.sincronizar;
        window.permiso_eliminar_correo = permisos.eliminar;

        return permisos;
    };

    ns.actualizarContadoresPestanas = function actualizarContadoresPestanas(dataResp = {}) {
        const carpetasValidas = obtenerCarpetasValidas();
        ns.estadoUI.conteos = ns.estadoUI.conteos || {};

        const contadoresApi = dataResp?.contadores || dataResp?.totales || dataResp?.resumen || null;
        if (contadoresApi && typeof contadoresApi === 'object') {
            Object.keys(contadoresApi).forEach((clave) => {
                const keyNorm = String(clave).toLowerCase();
                if (carpetasValidas.includes(keyNorm)) {
                    ns.estadoUI.conteos[keyNorm] = Number(contadoresApi[clave] || 0);
                }
            });
        }

        if (!ns.estadoUI.buscar && ns.estadoUI.filtro === 'todos' && ns.estadoUI.carpeta) {
            const totalReal = ns.estadoUI.totalServidor !== null && ns.estadoUI.totalServidor !== undefined
                ? Number(ns.estadoUI.totalServidor)
                : (Array.isArray(ns.estadoUI.mensajes) ? ns.estadoUI.mensajes.length : 0);
            ns.estadoUI.conteos[ns.estadoUI.carpeta] = totalReal;
        }

        carpetasValidas.forEach((carpeta) => {
            const $el = $(`#contador-${carpeta}`);
            if (!$el.length) return;
            const valor = Number(ns.estadoUI.conteos[carpeta] ?? 0);
            const textoFormateado = typeof ns.formatearContadorPestana === 'function'
                ? ns.formatearContadorPestana(valor)
                : (valor > 0 ? String(valor) : '');
            $el.text(textoFormateado);
        });
    };

    function extraerNombreAdjunto(adjunto) {
        if (typeof adjunto === 'string') return adjunto.trim();
        if (adjunto && typeof adjunto === 'object') {
            return String(
                adjunto.nombre
                || adjunto.nombre_original
                || adjunto.filename
                || adjunto.name
                || adjunto.archivo
                || ''
            ).trim();
        }
        return '';
    }

    function obtenerMetaChipAdjunto(adjunto = '') {
        const limp = extraerNombreAdjunto(adjunto);
        const sinQuery = limp.split('?')[0];
        const ext = sinQuery.includes('.') ? sinQuery.split('.').pop().toLowerCase() : '';

        if (ext === 'pdf') {
            return { tipo: 'pdf', etiqueta: 'PDF', icono: 'ph-file-pdf' };
        }
        if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) {
            return { tipo: 'img', etiqueta: ext.toUpperCase(), icono: 'ph-image' };
        }
        if (['xls', 'xlsx', 'csv'].includes(ext)) {
            return { tipo: 'xls', etiqueta: ext.toUpperCase(), icono: 'ph-file-xls' };
        }
        if (['doc', 'docx', 'rtf', 'txt'].includes(ext)) {
            return { tipo: 'doc', etiqueta: ext.toUpperCase(), icono: 'ph-file-doc' };
        }
        if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
            return { tipo: 'zip', etiqueta: ext.toUpperCase(), icono: 'ph-file-zip' };
        }

        return {
            tipo: 'adj',
            etiqueta: 'Adjuntos',
            icono: 'ph-paperclip'
        };
    }

    ns.renderizarChipsAdjuntos = function renderizarChipsAdjuntos(adjuntos) {
        if (!Array.isArray(adjuntos) || !adjuntos.length) return '';

        const visibles = adjuntos.slice(0, 2);
        const extra = adjuntos.length - visibles.length;

        const chipsHtml = visibles.map((adjunto) => {
            const nombre = extraerNombreAdjunto(adjunto) || 'Adjuntos';
            const meta = obtenerMetaChipAdjunto(adjunto);
            return `
                <span class="gc-adjunto-chip gc-adjunto-chip--${meta.tipo}" title="${ns.escaparHtml(nombre)}">
                    <span class="gc-adjunto-chip-ext">${ns.escaparHtml(meta.etiqueta)}</span>
                    <i class="ph ${meta.icono}"></i>
                    <span class="gc-adjunto-chip-nombre">${ns.escaparHtml(nombre)}</span>
                </span>
            `;
        }).join('');

        const extraHtml = extra > 0
            ? `<span class="gc-adjunto-chip gc-adjunto-chip--mas" title="${extra} adjuntos más">+${extra}</span>`
            : '';

        return `<div class="gc-adjuntos-lista">${chipsHtml}${extraHtml}</div>`;
    };

    ns.asegurarCheckboxSeleccionTodos = function asegurarCheckboxSeleccionTodos() {
        const $barraNormal = $('#barra-filtros-normal');
        if ($barraNormal.length && !$('#gc-check-seleccionar-todos').length) {
            $barraNormal.prepend(`
                <label class="btn btn-secondary p-2 fw-600 items-center gap-2 cursor-pointer select-none m-0"
                       title="Seleccionar todos los correos visibles">
                    <input type="checkbox"
                           id="gc-check-seleccionar-todos"
                           class="form-check-input m-0 shrink-0 gc-check-maestro checkbox-round"
                           aria-label="Seleccionar todos los correos visibles">
                    <span class="gc-seleccion-todos-texto fs-3">Todos</span>
                </label>
            `);
        }

        const $barraSeleccion = $('#barra-seleccion-correo');
        if ($barraSeleccion.length && !$('#gc-check-seleccionar-todos-activo').length) {
            $barraSeleccion.prepend(`
                <label class="gc-seleccion-todos-wrap gc-seleccion-todos-wrap--activa inline-flex items-center gap-2 cursor-pointer select-none m-0"
                       title="Seleccionar o deseleccionar todos los correos visibles">
                    <input type="checkbox"
                           id="gc-check-seleccionar-todos-activo"
                           class="form-check-input m-0 shrink-0 gc-check-maestro checkbox-round"
                           aria-label="Seleccionar o deseleccionar todos los correos visibles">
                </label>
            `);
        }
    };

    ns.obtenerIdsVisiblesPagina = function obtenerIdsVisiblesPagina() {
        const ids = [];
        $('#contenedor-tarjetas .gc-fila-correo').each(function () {
            const id = String($(this).data('id') ?? '').trim();
            if (id !== '') ids.push(id);
        });
        if (ids.length) return ids;

        return (ns.estadoUI.mensajesVisiblesPagina || [])
            .map((m) => String(m?.id ?? '').trim())
            .filter((id) => id !== '');
    };

    ns.limpiarSeleccion = function limpiarSeleccion() {
        ns.estadoUI.seleccionados.clear();
        ns.actualizarBarraSeleccion();
    };

    ns.alternarSeleccionTodos = function alternarSeleccionTodos(marcarTodos) {
        if (!marcarTodos) {
            ns.limpiarSeleccion();
            return;
        }

        const idsVisibles = ns.obtenerIdsVisiblesPagina();
        if (!idsVisibles.length) return;

        idsVisibles.forEach((id) => ns.estadoUI.seleccionados.add(id));
        ns.actualizarBarraSeleccion();
    };

    ns.actualizarBarraSeleccion = function actualizarBarraSeleccion() {
        const permisos = ns.obtenerPermisosCorreo();
        ns.asegurarCheckboxSeleccionTodos();

        const idsVisibles = ns.obtenerIdsVisiblesPagina();
        const totalVisibles = idsVisibles.length;
        const visiblesSeleccionados = idsVisibles.filter((id) => ns.estadoUI.seleccionados.has(id)).length;
        const totalSeleccionados = ns.estadoUI.seleccionados.size;

        const totalSel = Number(totalSeleccionados) || 0;
        $('#contador-seleccion').text(`${totalSel} seleccionado${totalSel === 1 ? '' : 's'}`);
        $('#barra-seleccion-correo').toggleClass('d-none', totalSeleccionados === 0);
        $('#barra-filtros-normal').toggleClass('d-none', totalSeleccionados > 0);

        $('[data-permiso="enviar_correo"], .gc-btn-redactar, #btn-redactar-correo').toggle(permisos.enviar);
        $('[data-permiso="sincronizar_correo"], .gc-btn-sincronizar, #btn-sincronizar-correo').toggle(permisos.sincronizar);
        $('[data-permiso="eliminar_correo"], .gc-btn-eliminar, #btn-eliminar-seleccionados, #boton-eliminar-seleccionados').toggle(permisos.eliminar);

        $('#contenedor-tarjetas .gc-fila-correo').each(function () {
            const $fila = $(this);
            const id = String($fila.data('id') ?? '');
            const estaMarcada = ns.estadoUI.seleccionados.has(id);
            $fila.toggleClass('activo', estaMarcada);
            $fila.find('.gc-check-correo').prop('checked', estaMarcada);
        });

        const $checksMaestros = $(obtenerSelectorCheckTodos());
        if ($checksMaestros.length) {
            const todosMarcados = totalVisibles > 0 && visiblesSeleccionados === totalVisibles;
            const parcial = visiblesSeleccionados > 0 && visiblesSeleccionados < totalVisibles;

            $checksMaestros.each(function () {
                this.disabled = totalVisibles === 0;
                this.checked = todosMarcados;
                this.indeterminate = parcial;
            });
        }
    };

    ns.renderizarEstadoVacio = function renderizarEstadoVacio(titulo, subtitulo, esError = false) {
        ns.estadoUI.mensajesVisiblesPagina = [];
        const icono = esError ? 'ph-warning-circle text-danger' : 'ph-tray text-gray-500';
        const colorTexto = esError ? 'text-danger' : 'text-gray-600';
        const botonReintentar = esError
            ? `<button type="button" class="btn btn-sm btn-outline-primary mt-2 gc-btn-reintentar">
                   <i class="ph ph-arrow-clockwise me-1"></i>Reintentar
               </button>`
            : '';

        $('#contador-total').text('0 mensajes');
        if (typeof ns.actualizarPaginador === 'function') {
            ns.actualizarPaginador(0);
        }

        $('#contenedor-tarjetas')
            .removeClass('gc-vista-tarjetas gc-vista-lista')
            .html(`
                <div class="w-p-100 py-5 px-4 text-center flex flex-column items-center justify-center gap-2 gc-estado-vacio">
                    <i class="ph ${icono}" style="font-size: 2.4rem;"></i>
                    <div class="fs-4 fw-600 ${colorTexto}">${ns.escaparHtml(titulo)}</div>
                    ${subtitulo ? `<div class="fs-3 text-gray-500">${ns.escaparHtml(subtitulo)}</div>` : ''}
                    ${botonReintentar}
                </div>
            `);

        ns.actualizarBarraSeleccion();
    };

    ns.renderizarBandeja = function renderizarBandeja(mensajes, usarPushUrl = false) {
        const permisos = ns.obtenerPermisosCorreo();
        const $contenedor = $('#contenedor-tarjetas');

        if (!permisos.ver) {
            ns.renderizarEstadoVacio(
                'Acceso restringido',
                'No tienes permiso para ver la bandeja de correo.',
                false
            );
            if (typeof ns.sincronizarUrl === 'function') {
                ns.sincronizarUrl(usarPushUrl);
            }
            return;
        }

        const listaBase = Array.isArray(mensajes) ? mensajes : [];
        ns.estadoUI.mensajes = listaBase;

        const listaFiltrada = typeof ns.aplicarFiltroLocal === 'function'
            ? ns.aplicarFiltroLocal(listaBase)
            : listaBase;
        const totalReal = typeof ns.obtenerTotalItems === 'function'
            ? ns.obtenerTotalItems(listaFiltrada)
            : listaFiltrada.length;
        const totalNum = Number(totalReal) || 0;
        $('#contador-total').text(`${totalNum} mensaje${totalNum === 1 ? '' : 's'}`);
        ns.actualizarContadoresPestanas();

        if (!listaFiltrada.length) {
            const detalle = ns.estadoUI.buscar
                ? `No se encontraron resultados para "${ns.estadoUI.buscar}".`
                : (ns.estadoUI.filtro !== 'todos'
                    ? 'No hay correos que coincidan con el filtro seleccionado.'
                    : 'No hay correos en esta carpeta.');
            ns.renderizarEstadoVacio('Bandeja vacía', detalle, false);
            if (typeof ns.sincronizarUrl === 'function') {
                ns.sincronizarUrl(usarPushUrl);
            }
            return;
        }

        const limitePagina = Math.max(1, Number(ns.estadoUI.limite) || 25);
        const totalPaginas = Math.max(1, Math.ceil(totalNum / limitePagina));
        if (ns.estadoUI.pagina > totalPaginas) {
            ns.estadoUI.pagina = totalPaginas;
        }
        if (ns.estadoUI.pagina < 1) {
            ns.estadoUI.pagina = 1;
        }

        const yaVienePaginado = ns.estadoUI.filtro === 'todos' &&
            ns.estadoUI.totalServidor !== null &&
            ns.estadoUI.totalServidor > listaFiltrada.length &&
            listaFiltrada.length <= limitePagina;

        const inicio = yaVienePaginado ? 0 : (ns.estadoUI.pagina - 1) * limitePagina;
        const paginaItems = yaVienePaginado ? listaFiltrada : listaFiltrada.slice(inicio, inicio + limitePagina);
        ns.estadoUI.mensajesVisiblesPagina = paginaItems;

        const esTarjetas = ns.estadoUI.vista === 'tarjetas';
        $contenedor
            .toggleClass('gc-vista-tarjetas', esTarjetas)
            .toggleClass('gc-vista-lista', !esTarjetas);

        const html = paginaItems.map((m) => {
            const id = String(m.id ?? '');
            const leido = Boolean(Number(m.leido));
            const destacado = Boolean(Number(m.destacado));
            const adjuntos = typeof ns.obtenerListaAdjuntos === 'function' ? ns.obtenerListaAdjuntos(m) : [];
            const tieneAdjuntos = adjuntos.length > 0;
            const seleccionada = ns.estadoUI.seleccionados.has(id);
            const checked = seleccionada ? 'checked' : '';

            const estadoLecturaClase = leido ? 'gc-leido' : 'gc-no-leido';
            const selClase = seleccionada ? 'activo' : '';
            const conAdjuntoClase = tieneAdjuntos ? 'gc-con-adjuntos' : '';

            const remitenteCrudo = m.de_texto || m.de_email || '(Sin remitente)';
            const remitente = ns.escaparHtml(remitenteCrudo);
            const asunto = ns.escaparHtml(m.asunto || '(Sin asunto)');
            const snippet = ns.escaparHtml(m.snippet || '');
            const fecha = ns.escaparHtml(typeof ns.formatearFecha === 'function' ? ns.formatearFecha(m.fecha_mensaje) : String(m.fecha_mensaje || ''));
            const inicial = ns.escaparHtml(typeof ns.obtenerInicial === 'function' ? ns.obtenerInicial(remitenteCrudo) : remitenteCrudo.charAt(0).toUpperCase());
            const colorAvatar = sanitizarColorCss(typeof ns.obtenerColorAvatar === 'function' ? ns.obtenerColorAvatar(m.de_email || remitenteCrudo) : '#3b82f6');

            const iconoEstrella = destacado
                ? 'ph-fill ph-star text-warning fs-5'
                : 'ph ph-star text-gray-500 fs-5';

            const nombresAdjuntos = adjuntos.map(extraerNombreAdjunto).filter(Boolean);
            const tituloAdjuntos = nombresAdjuntos.length ? nombresAdjuntos.join(', ') : 'Adjuntos';
            const metaAdjuntoLista = tieneAdjuntos ? obtenerMetaChipAdjunto(adjuntos[0]) : null;
            const etiquetaLista = tieneAdjuntos
                ? (metaAdjuntoLista.tipo === 'adj'
                    ? 'Adjuntos'
                    : metaAdjuntoLista.etiqueta)
                : '';

            const clipListaHtml = tieneAdjuntos
                ? `<span class="gc-adjunto-badge-lista gc-adjunto-badge-lista--${metaAdjuntoLista.tipo}"
                         title="${ns.escaparHtml(tituloAdjuntos)}">
                       <i class="ph ${metaAdjuntoLista.icono}"></i>
                       <span class="gc-adjunto-badge-ext">${ns.escaparHtml(etiquetaLista)}</span>
                       ${adjuntos.length > 1 ? `<span class="gc-adjunto-badge-count">+${adjuntos.length}</span>` : ''}
                   </span>`
                : '';

            const chipsTarjetaHtml = tieneAdjuntos ? ns.renderizarChipsAdjuntos(adjuntos) : '';

            const puntoNoLeidoHtml = !leido
                ? '<span class="gc-punto-no-leido shrink-0" title="No leído" aria-hidden="true"></span>'
                : '';

            const checkboxHtml = `
                <input type="checkbox" class="form-check-input m-0 shrink-0 gc-check-correo checkbox-round"
                       value="${ns.escaparHtml(id)}" aria-label="Seleccionar correo ${asunto}" ${checked}>
            `;

            if (esTarjetas) {
                return `
                    <article class="tarjeta-correo rounded-8 gc-fila-correo gc-fila-tarjeta ${conAdjuntoClase} cursor-pointer ${estadoLecturaClase} ${selClase}"
                             data-id="${ns.escaparHtml(id)}">
                        <div class="gc-tarjeta-cabecera flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2 gc-tarjeta-remitente-wrap">
                                ${checkboxHtml}
                                ${puntoNoLeidoHtml}
                                <span class="text-truncate fs-4 gc-remitente-col">${remitente}</span>
                            </div>
                            <span class="flex items-center gap-2 shrink-0 fs-3 text-gray-600 fw-400 gc-tarjeta-fecha-wrap">
                                <span>${fecha}</span>
                            </span>
                        </div>
                        <div class="gc-tarjeta-cuerpo">
                            <div class="text-truncate fs-4 gc-asunto-texto">${asunto}</div>
                            ${snippet ? `<div class="text-truncate fs-3 gc-snippet-texto mt-1">${snippet}</div>` : ''}
                            ${chipsTarjetaHtml}
                        </div>
                    </article>
                `;
            }

            const avatarHtml = `
                <span class="gc-avatar shrink-0 inline-flex items-center justify-center rounded-circle text-white fw-600 fs-3"
                      style="width: 28px; height: 28px; background-color: ${colorAvatar};"
                      aria-hidden="true">${inicial}</span>
            `;

            const estrellaHtml = `
                <button type="button" class="btn btn-ghost p-1 rounded-circle shrink-0 gc-btn-destacar"
                        data-id="${ns.escaparHtml(id)}" title="Destacar">
                    <i class="${iconoEstrella}"></i>
                </button>
            `;

            return `
                <div class="gc-fila-correo gc-fila-lista ${conAdjuntoClase} cursor-pointer ${estadoLecturaClase} ${selClase}"
                     data-id="${ns.escaparHtml(id)}">
                    <div class="gc-lista-izq">
                        ${checkboxHtml}
                        ${estrellaHtml}
                        ${avatarHtml}
                        <span class="gc-remitente-col text-truncate fs-4">${remitente}</span>
                    </div>
                    <div class="gc-lista-cuerpo">
                        <div class="gc-lista-cuerpo-principal text-truncate fs-4">
                            ${puntoNoLeidoHtml}
                            <span class="gc-asunto-texto">${asunto}</span>
                            ${snippet ? `<span class="gc-snippet-texto"> — ${snippet}</span>` : ''}
                        </div>
                        ${clipListaHtml ? `<div class="gc-lista-adjuntos-abajo">${clipListaHtml}</div>` : ''}
                    </div>
                    <div class="gc-lista-der">
                        <span class="gc-fecha-col fs-3">${fecha}</span>
                    </div>
                </div>
            `;
        }).join('');

        $contenedor.html(html).scrollTop(0);
        ns.actualizarBarraSeleccion();
        if (typeof ns.actualizarPaginador === 'function') {
            ns.actualizarPaginador(totalNum);
        }
        if (typeof ns.sincronizarUrl === 'function') {
            ns.sincronizarUrl(usarPushUrl);
        }
    };
})(window, jQuery);