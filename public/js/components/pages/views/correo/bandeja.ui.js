/**
 * Bandeja de correo — INTERFAZ (eventos e inicio).
 * Requiere correo-bandeja.state.js, correo-bandeja.format.js,
 * correo-bandeja.render.js, correo-bandeja.sync.js y correo-bandeja.visor.js
 * cargados antes.
 */
$(document).ready(function () {
    'use strict';

    const ns = window.CorreoBandeja || {};
    const {
        CARPETAS_INICIALES,
        FILTROS_VALIDOS,
        SELECTOR_LIMITE,
        leerUrlInicial,
        estadoUI,
        manejarCambioLimite,
        inicializarSelectorLimite,
        sincronizarUrl,
        aplicarControlesDeEstado,
        aplicarFiltroLocal,
        actualizarBarraSeleccion,
        obtenerTotalItems,
        renderizarEstadoVacio,
        renderizarBandeja,
        carpetasParaSincronizar,
        cargarBandeja,
        sincronizarCarpetas
    } = ns;

    const visor = ns.visor || {};
    const {
        tienePermiso,
        aplicarVisibilidadPorPermisos,
        actualizarBadgeNavbarTrasLectura,
        limpiarBlobUrlsVisor,
        ocultarCargando,
        abrirAdjunto,
        cerrarVisorMensaje,
        pintarVisorMensaje,
        abrirComposerNuevoCorreo,
        obtenerComposerActual
    } = visor;

    const URL_CONTROLADOR_CORREO = '../../../src/controllers/php/controllers/correo.php';

    function verificarPermisoSeguro(permiso) {
        if (typeof tienePermiso === 'function') {
            return Boolean(tienePermiso(permiso));
        }
        if (window.PermisosService && typeof window.PermisosService.tienePermiso === 'function') {
            return Boolean(window.PermisosService.tienePermiso(permiso));
        }
        return true;
    }

    function actualizarPieCarpetaSeguro(carpeta = null) {
        if (typeof ns.refrescarPieActualizacionCarpeta === 'function') {
            ns.refrescarPieActualizacionCarpeta(carpeta || estadoUI.carpeta);
        }
    }

    function marcarLeidoEnMemoria(ids = []) {
        const setIds = new Set(
            (Array.isArray(ids) ? ids : [ids])
                .map((x) => String(x ?? '').trim())
                .filter(Boolean)
        );
        if (!setIds.size) return;

        (estadoUI.mensajes || []).forEach((m) => {
            if (m && setIds.has(String(m.id ?? '').trim())) {
                m.leido = 1;
            }
        });

        (estadoUI.mensajesVisiblesPagina || []).forEach((m) => {
            if (m && setIds.has(String(m.id ?? '').trim())) {
                m.leido = 1;
            }
        });
    }

    function refrescarContadorNoLeidos() {
        if (typeof window.ObtenerMensajesNoLeidosAPI === 'function') {
            try {
                window.ObtenerMensajesNoLeidosAPI();
            } catch (e) {
                console.warn('[Correo IONOS] Error al refrescar no leídos:', e);
            }
        }
    }

    /* ---------- Marcar leído y eliminar en IONOS ---------- */

    function marcarLeidoEnServidor(msgId, mensaje = null, leido = 1) {
        const idLimpio = String(msgId ?? '').trim();
        if (!idLimpio) return Promise.resolve();

        const svc = window.CorreoIonosService;
        const payload = {
            id: idLimpio,
            mensaje_id: idLimpio,
            leido: leido ? 1 : 0,
            carpeta: mensaje?.carpeta || estadoUI.carpeta || 'inbox'
        };

        if (svc) {
            const fn = svc.marcarLeido
                || svc.marcarComoLeido
                || svc.marcarEstadoLeido
                || svc.cambiarEstadoLeido
                || svc.actualizarEstado
                || svc.marcar
                || null;

            if (typeof fn === 'function') {
                return Promise.resolve(fn.call(svc, payload)).catch((err) => {
                    console.warn('[Correo IONOS] No se pudo marcar como leído en servidor:', err?.mensaje || err?.message || err);
                });
            }
        }

        if (window.AjaxService && typeof window.AjaxService.enviar === 'function') {
            return Promise.resolve(
                window.AjaxService.enviar(URL_CONTROLADOR_CORREO, {
                    accion: 'marcar_leido',
                    ...payload
                })
            ).catch(() => {});
        }

        return new Promise((resolve) => {
            $.ajax({
                url: URL_CONTROLADOR_CORREO,
                type: 'POST',
                dataType: 'json',
                data: {
                    accion: 'marcar_leido',
                    ...payload
                }
            }).always(() => resolve());
        });
    }

    function marcarVariosLeidosEnServidor(ids = []) {
        const listaIds = (Array.isArray(ids) ? ids : [])
            .map((x) => String(x ?? '').trim())
            .filter(Boolean);

        if (!listaIds.length) {
            return Promise.resolve();
        }

        const svc = window.CorreoIonosService;
        const carpetaActual = estadoUI.carpeta || 'inbox';

        if (svc && typeof svc.marcarLeidos === 'function') {
            return Promise.resolve(svc.marcarLeidos({ ids: listaIds, leido: 1, carpeta: carpetaActual }));
        }

        return listaIds.reduce((cadena, msgId) => {
            const msgObj = (estadoUI.mensajes || []).find((m) => String(m?.id ?? '') === msgId) || null;
            return cadena.then(() => marcarLeidoEnServidor(msgId, msgObj, 1));
        }, Promise.resolve());
    }

    function eliminarMensajesEnServidor(ids = []) {
        const listaIds = (Array.isArray(ids) ? ids : [])
            .map((x) => String(x ?? '').trim())
            .filter(Boolean);

        if (!listaIds.length) {
            return Promise.reject(new Error('No hay correos seleccionados para eliminar.'));
        }

        const svc = window.CorreoIonosService;
        const carpetaActual = estadoUI.carpeta || 'inbox';

        if (svc) {
            if (listaIds.length > 1 && typeof svc.eliminarMensajes === 'function') {
                return Promise.resolve(svc.eliminarMensajes({ ids: listaIds, carpeta: carpetaActual }));
            }
            if (listaIds.length > 1 && typeof svc.eliminarSeleccionados === 'function') {
                return Promise.resolve(svc.eliminarSeleccionados({ ids: listaIds, carpeta: carpetaActual }));
            }

            const fnIndividual = svc.eliminar
                || svc.eliminarMensaje
                || svc.moverPapelera
                || svc.borrar
                || null;

            if (typeof fnIndividual === 'function') {
                return listaIds.reduce((cadena, msgId) => {
                    return cadena.then(() => Promise.resolve(
                        fnIndividual.call(svc, { id: msgId, mensaje_id: msgId, carpeta: carpetaActual })
                    ));
                }, Promise.resolve());
            }
        }

        if (window.AjaxService && typeof window.AjaxService.enviar === 'function') {
            return Promise.resolve(
                window.AjaxService.enviar(URL_CONTROLADOR_CORREO, {
                    accion: 'eliminar_mensajes',
                    ids: listaIds,
                    carpeta: carpetaActual
                })
            );
        }

        return new Promise((resolve, reject) => {
            $.ajax({
                url: URL_CONTROLADOR_CORREO,
                type: 'POST',
                dataType: 'json',
                data: {
                    accion: 'eliminar_mensajes',
                    ids: listaIds,
                    carpeta: carpetaActual
                }
            })
                .done((resp) => {
                    if (resp && resp.ok === false && resp.status === false) {
                        reject(new Error(resp.mensaje || 'No se pudieron eliminar los correos.'));
                        return;
                    }
                    resolve(resp);
                })
                .fail((xhr) => {
                    reject(new Error(xhr?.responseJSON?.mensaje || 'No se pudieron eliminar los correos.'));
                });
        });
    }

    async function confirmarAccionEliminacion(idsSeleccionados) {
        const cantidad = idsSeleccionados.length;
        const esEliminacionDefinitiva = String(estadoUI.carpeta || '').toLowerCase() === 'trash';
        const textoPregunta = esEliminacionDefinitiva
            ? `¿Eliminar permanentemente ${cantidad} correo${cantidad === 1 ? '' : 's'}?`
            : `¿Mover ${cantidad} correo${cantidad === 1 ? '' : 's'} a la papelera?`;

        if (typeof window.MostrarPregunta === 'function') {
            return Boolean(await window.MostrarPregunta({
                titulo: esEliminacionDefinitiva ? 'Eliminar permanentemente' : 'Mover a la papelera',
                texto: textoPregunta,
                icono: 'vf-ic_fluent_delete_24_filled',
                confirmarText: esEliminacionDefinitiva ? 'Eliminar' : 'Mover',
                cancelarText: 'Cancelar',
                colorConfirmar: 'btn-danger',
                altura: 320
            }));
        }

        return window.confirm(textoPregunta);
    }

    /* ---------- Eventos ---------- */

    $('#contenedor-filtros-correo, #contenedor-filtros').on('click', '.gc-nav-item[data-carpeta]', function (ev) {
        ev.preventDefault();
        const $btn = $(this);
        const estabaSincronizando = Boolean(estadoUI.sincronizando);

        if (typeof cerrarVisorMensaje === 'function') {
            cerrarVisorMensaje();
        }
        estadoUI.carpeta = String($btn.data('carpeta') || 'inbox');
        estadoUI.pagina = 1;
        estadoUI.totalServidor = null;

        $('#contenedor-filtros-correo .gc-nav-item, #contenedor-filtros .gc-nav-item').removeClass('is-active activo');
        $btn.addClass('is-active');

        actualizarPieCarpetaSeguro(estadoUI.carpeta);

        if (estadoUI.seleccionados && typeof estadoUI.seleccionados.clear === 'function') {
            estadoUI.seleccionados.clear();
        }
        if (typeof actualizarBarraSeleccion === 'function') {
            actualizarBarraSeleccion();
        }
        if (typeof cargarBandeja === 'function') {
            cargarBandeja(true);
        }

        if (estabaSincronizando && verificarPermisoSeguro('sincronizar_correo') && typeof sincronizarCarpetas === 'function') {
            sincronizarCarpetas(carpetasParaSincronizar(estadoUI.carpeta), false);
        }
    });

    $('#gc-filtros-rapidos').on('click', '.gc-filtro-chip[data-filtro]', function (ev) {
        ev.preventDefault();
        const $btn = $(this);
        const nuevoFiltro = String($btn.data('filtro') || 'todos');
        if (!Array.isArray(FILTROS_VALIDOS) || !FILTROS_VALIDOS.includes(nuevoFiltro)) return;

        estadoUI.filtro = nuevoFiltro;
        estadoUI.pagina = 1;

        $('#gc-filtros-rapidos .gc-filtro-chip').removeClass('is-active');
        $btn.addClass('is-active');

        if (typeof renderizarBandeja === 'function') {
            renderizarBandeja(estadoUI.mensajes, true);
        }
    });

    $('#btn-sincronizar-correo').on('click', function (ev) {
        ev.preventDefault();
        if (!verificarPermisoSeguro('sincronizar_correo')) {
            alert('No tienes permiso para sincronizar correos.');
            return;
        }
        if (typeof sincronizarCarpetas === 'function') {
            sincronizarCarpetas(carpetasParaSincronizar(estadoUI.carpeta), false);
        }
    });

    $(document).on('click', '#boton-eliminar-seleccionados, #btn-eliminar-seleccionados', async function (ev) {
        ev.preventDefault();
        ev.stopPropagation();

        if (!verificarPermisoSeguro('eliminar_correo')) {
            alert('No tienes permiso para eliminar correos.');
            return;
        }

        const idsSeleccionados = Array.from(estadoUI.seleccionados || [])
            .map((x) => String(x ?? '').trim())
            .filter(Boolean);

        if (!idsSeleccionados.length) return;

        const confirmado = await confirmarAccionEliminacion(idsSeleccionados);
        if (!confirmado) {
            return;
        }

        const $btn = $(this);
        $btn.prop('disabled', true);
        $('#contenedor-cargando').removeClass('d-none');

        eliminarMensajesEnServidor(idsSeleccionados)
            .then(() => {
                idsSeleccionados.forEach((idEliminado) => {
                    if (estadoUI.seleccionados && typeof estadoUI.seleccionados.delete === 'function') {
                        estadoUI.seleccionados.delete(idEliminado);
                    }
                    if (typeof actualizarBadgeNavbarTrasLectura === 'function') {
                        actualizarBadgeNavbarTrasLectura(idEliminado);
                    }
                    if (String(estadoUI.mensajeAbiertoId) === idEliminado && typeof cerrarVisorMensaje === 'function') {
                        cerrarVisorMensaje();
                    }
                });

                estadoUI.mensajes = (estadoUI.mensajes || []).filter(
                    (m) => !idsSeleccionados.includes(String(m?.id ?? '').trim())
                );

                if (estadoUI.totalServidor !== null && estadoUI.totalServidor > 0) {
                    estadoUI.totalServidor = Math.max(0, estadoUI.totalServidor - idsSeleccionados.length);
                }

                if (typeof actualizarBarraSeleccion === 'function') {
                    actualizarBarraSeleccion();
                }
                if (typeof renderizarBandeja === 'function') {
                    renderizarBandeja(estadoUI.mensajes, false);
                }

                refrescarContadorNoLeidos();

                if (typeof cargarBandeja === 'function') {
                    return cargarBandeja(false);
                }
                return undefined;
            })
            .catch((err) => {
                console.error('[Correo IONOS] Error al eliminar seleccionados:', err);
                alert(err?.mensaje || err?.message || 'No se pudieron eliminar los correos seleccionados.');
            })
            .finally(() => {
                $btn.prop('disabled', false);
                if (typeof ocultarCargando === 'function') {
                    ocultarCargando();
                } else {
                    $('#contenedor-cargando').addClass('d-none');
                }
            });
    });

    $(document).on('click', '#boton-marcar-leidos-seleccionados', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();

        if (!verificarPermisoSeguro('ver_correo')) {
            alert('No tienes permiso para gestionar correos.');
            return;
        }

        const idsSeleccionados = Array.from(estadoUI.seleccionados || [])
            .map((x) => String(x ?? '').trim())
            .filter(Boolean);

        if (!idsSeleccionados.length) return;

        const $btn = $(this);
        $btn.prop('disabled', true);
        $('#contenedor-cargando').removeClass('d-none');

        marcarVariosLeidosEnServidor(idsSeleccionados)
            .then(() => {
                marcarLeidoEnMemoria(idsSeleccionados);

                idsSeleccionados.forEach((idLeido) => {
                    if (typeof actualizarBadgeNavbarTrasLectura === 'function') {
                        actualizarBadgeNavbarTrasLectura(idLeido);
                    }
                    if (estadoUI.seleccionados && typeof estadoUI.seleccionados.delete === 'function') {
                        estadoUI.seleccionados.delete(idLeido);
                    }
                });

                if (typeof actualizarBarraSeleccion === 'function') {
                    actualizarBarraSeleccion();
                }
                if (typeof renderizarBandeja === 'function') {
                    renderizarBandeja(estadoUI.mensajes, false);
                }

                refrescarContadorNoLeidos();
            })
            .catch((err) => {
                console.error('[Correo IONOS] Error al marcar como leídos:', err);
                alert(err?.mensaje || err?.message || 'No se pudieron marcar los correos seleccionados como leídos.');
            })
            .finally(() => {
                $btn.prop('disabled', false);
                if (typeof ocultarCargando === 'function') {
                    ocultarCargando();
                } else {
                    $('#contenedor-cargando').addClass('d-none');
                }
            });
    });

    $('#buscador-correo').on('input', function () {
        const texto = String($(this).val() || '').trim();
        $('#btn-reset-buscador-correo').toggle(texto.length > 0);

        clearTimeout(estadoUI.timerBusqueda);
        estadoUI.timerBusqueda = setTimeout(function () {
            if (typeof cerrarVisorMensaje === 'function') {
                cerrarVisorMensaje();
            }
            estadoUI.buscar = texto;
            estadoUI.pagina = 1;
            if (typeof cargarBandeja === 'function') {
                cargarBandeja(false);
            }
        }, 300);
    });

    $('#btn-reset-buscador-correo').on('click', function (ev) {
        ev.preventDefault();
        $('#buscador-correo').val('').trigger('input');
    });

    $('#boton-vista-lista, #boton-vista-tarjetas').on('click', function (ev) {
        ev.preventDefault();
        const esLista = this.id === 'boton-vista-lista';
        estadoUI.vista = esLista ? 'lista' : 'tarjetas';

        $('#boton-vista-lista').toggleClass('activo', esLista);
        $('#boton-vista-tarjetas').toggleClass('activo', !esLista);
        if (typeof renderizarBandeja === 'function') {
            renderizarBandeja(estadoUI.mensajes, false);
        }
    });

    $(document).on('change', SELECTOR_LIMITE, function () {
        if (typeof manejarCambioLimite === 'function') {
            manejarCambioLimite($(this).val());
        }
    });

    $(document).on('click', '#gc-pag-primera', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        if (estadoUI.pagina > 1) {
            estadoUI.pagina = 1;
            if (typeof renderizarBandeja === 'function') {
                renderizarBandeja(estadoUI.mensajes, true);
            }
        }
    });

    $(document).on('click', '#gc-pag-anterior', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        if (estadoUI.pagina > 1) {
            estadoUI.pagina--;
            if (typeof renderizarBandeja === 'function') {
                renderizarBandeja(estadoUI.mensajes, true);
            }
        }
    });

    $(document).on('click', '#gc-pag-siguiente', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        const totalReal = obtenerTotalItems(aplicarFiltroLocal(estadoUI.mensajes));
        const totalPaginas = Math.max(1, Math.ceil(totalReal / estadoUI.limite));
        if (estadoUI.pagina < totalPaginas) {
            estadoUI.pagina++;
            if (typeof renderizarBandeja === 'function') {
                renderizarBandeja(estadoUI.mensajes, true);
            }
        }
    });

    $(document).on('click', '#gc-pag-ultima', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        const totalReal = obtenerTotalItems(aplicarFiltroLocal(estadoUI.mensajes));
        const totalPaginas = Math.max(1, Math.ceil(totalReal / estadoUI.limite));
        if (estadoUI.pagina < totalPaginas) {
            estadoUI.pagina = totalPaginas;
            if (typeof renderizarBandeja === 'function') {
                renderizarBandeja(estadoUI.mensajes, true);
            }
        }
    });

    $(document).on('click', '#gc-pag-numeros .gc-paginador-btn[data-pagina]', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        const targetPage = parseInt($(this).data('pagina'), 10);
        if (Number.isFinite(targetPage) && targetPage !== estadoUI.pagina) {
            estadoUI.pagina = targetPage;
            if (typeof renderizarBandeja === 'function') {
                renderizarBandeja(estadoUI.mensajes, true);
            }
        }
    });

    $(window).on('popstate', function () {
        if (typeof leerUrlInicial !== 'function') return;
        const estadoUrl = leerUrlInicial();
        const cambioCarpeta = estadoUrl.carpeta !== estadoUI.carpeta;
        const cambioBusqueda = estadoUrl.buscar !== estadoUI.buscar;

        if (typeof cerrarVisorMensaje === 'function') {
            cerrarVisorMensaje();
        }
        estadoUI.carpeta = estadoUrl.carpeta;
        estadoUI.filtro = estadoUrl.filtro;
        estadoUI.vista = estadoUrl.vista;
        estadoUI.pagina = estadoUrl.pagina;
        estadoUI.limite = estadoUrl.limite;
        estadoUI.buscar = estadoUrl.buscar;

        actualizarPieCarpetaSeguro(estadoUI.carpeta);

        if (typeof aplicarControlesDeEstado === 'function') {
            aplicarControlesDeEstado();
        }

        if (cambioCarpeta || cambioBusqueda) {
            if (estadoUI.seleccionados && typeof estadoUI.seleccionados.clear === 'function') {
                estadoUI.seleccionados.clear();
            }
            if (typeof actualizarBarraSeleccion === 'function') {
                actualizarBarraSeleccion();
            }
            if (typeof cargarBandeja === 'function') {
                cargarBandeja(false);
            }
        } else if (typeof renderizarBandeja === 'function') {
            renderizarBandeja(estadoUI.mensajes, false);
        }
    });

    $('#contenedor-tarjetas').on('change', '.gc-check-correo', function (ev) {
        ev.stopPropagation();
        const id = String($(this).val() ?? '').trim();
        if (!id || !estadoUI.seleccionados) return;

        if (this.checked) {
            estadoUI.seleccionados.add(id);
        } else {
            estadoUI.seleccionados.delete(id);
        }
        if (typeof actualizarBarraSeleccion === 'function') {
            actualizarBarraSeleccion();
        }
    });

    $('#contenedor-tarjetas').on('click', '.gc-check-correo, .gc-btn-destacar', function (ev) {
        ev.stopPropagation();
    });

    $('#contenedor-tarjetas').on('click', '.gc-fila-correo', function () {
        const id = String($(this).data('id') ?? '').trim();
        const mensaje = (estadoUI.mensajes || []).find((item) => String(item?.id ?? '').trim() === id) || null;
        $(document).trigger('correo:abrir_mensaje', [mensaje, id]);
    });

    $(document).on('correo:abrir_mensaje', function (_ev, mensaje, id) {
        if (!verificarPermisoSeguro('ver_correo')) {
            alert('No tienes permiso para leer correos.');
            return;
        }

        const msgId = String(id ?? mensaje?.id ?? '').trim();
        const baseMsg = mensaje || (estadoUI.mensajes || []).find((item) => String(item?.id ?? '').trim() === msgId) || null;
        const estabaNoLeido = baseMsg ? !Boolean(Number(baseMsg.leido)) : true;

        if (baseMsg) {
            marcarLeidoEnMemoria(msgId);
            baseMsg.leido = 1;
            if (estabaNoLeido && typeof actualizarBadgeNavbarTrasLectura === 'function') {
                actualizarBadgeNavbarTrasLectura(msgId);
            }
            if (typeof pintarVisorMensaje === 'function') {
                pintarVisorMensaje(baseMsg);
            }
            if (typeof renderizarBandeja === 'function') {
                renderizarBandeja(estadoUI.mensajes, false);
            }
            $('#contenedor-resultados').addClass('d-none');
            $('#gc-visor-mensaje').removeClass('d-none');
        }

        if (msgId && estabaNoLeido) {
            marcarLeidoEnServidor(msgId, baseMsg, 1).then(() => {
                refrescarContadorNoLeidos();
            });
        }

        if (msgId && window.CorreoIonosService && typeof window.CorreoIonosService.obtener === 'function') {
            $('#contenedor-cargando').removeClass('d-none');
            window.CorreoIonosService.obtener({ id: msgId })
                .then((resp) => {
                    const data = resp?.data;
                    const detalle = data?.mensaje || (data && typeof data === 'object' ? data : resp);
                    if (detalle && typeof detalle === 'object' && String(estadoUI.mensajeAbiertoId) === msgId) {
                        const adjuntosDetalle = detalle.adjuntos ?? detalle.archivos ?? detalle.attachments ?? data?.adjuntos ?? baseMsg?.adjuntos;
                        const fusionado = Object.assign({}, baseMsg || {}, detalle, {
                            adjuntos: adjuntosDetalle,
                            leido: 1
                        });
                        const idx = (estadoUI.mensajes || []).findIndex((item) => String(item?.id ?? '').trim() === msgId);
                        if (idx !== -1) estadoUI.mensajes[idx] = fusionado;
                        if (typeof pintarVisorMensaje === 'function') {
                            pintarVisorMensaje(fusionado);
                        }
                    }
                })
                .catch(() => {})
                .finally(() => {
                    if (typeof ocultarCargando === 'function') {
                        ocultarCargando();
                    } else {
                        $('#contenedor-cargando').addClass('d-none');
                    }
                });
        }
    });

    $(document).on('correo:enviado', function () {
        const syncSent = (verificarPermisoSeguro('sincronizar_correo') && typeof sincronizarCarpetas === 'function')
            ? sincronizarCarpetas(['sent'], true)
            : Promise.resolve();

        Promise.resolve(syncSent).finally(function () {
            if (estadoUI.mensajeAbiertoId === null && typeof cargarBandeja === 'function') {
                cargarBandeja(false);
            }
        });
    });

    $(document).on('click', '.gc-btn-abrir-adjunto', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const idx = parseInt($(this).data('adj-idx'), 10);
        const adj = (estadoUI.adjuntosVisor || [])[idx];
        if (typeof abrirAdjunto === 'function') {
            abrirAdjunto(adj);
        }
    });

    $(document).on('click', '#gc-btn-volver-bandeja', function (ev) {
        ev.preventDefault();
        if (typeof cerrarVisorMensaje === 'function') {
            cerrarVisorMensaje();
        }
    });

    $(document).on('keydown', function (ev) {
        if (ev.key === 'Escape' && estadoUI.mensajeAbiertoId !== null) {
            if ($('#file-viewer-modal').is(':visible')) return;
            if (typeof cerrarVisorMensaje === 'function') {
                cerrarVisorMensaje();
            }
        }
    });

    $(window).on('beforeunload', function () {
        if (typeof limpiarBlobUrlsVisor === 'function') {
            limpiarBlobUrlsVisor();
        }
    });

    $('#contenedor-tarjetas').on('click', '.gc-btn-reintentar', function (ev) {
        ev.preventDefault();
        if (typeof cargarBandeja === 'function') {
            cargarBandeja(false);
        }
    });

    $('#btn-nuevo-correo, #boton-correo').on('click', function (ev) {
        ev.preventDefault();
        if (typeof abrirComposerNuevoCorreo === 'function') {
            abrirComposerNuevoCorreo();
        }
        const composer = typeof obtenerComposerActual === 'function' ? obtenerComposerActual() : null;
        if (composer) {
            $(document).trigger('correo:nuevo', [composer]);
        }
    });

    /* ---------- Inicio ---------- */

    let inicioEjecutado = false;

    function iniciarModuloCorreo() {
        if (inicioEjecutado) return;
        inicioEjecutado = true;

        if (typeof inicializarSelectorLimite === 'function') {
            inicializarSelectorLimite();
        }
        if (typeof aplicarControlesDeEstado === 'function') {
            aplicarControlesDeEstado();
        }
        if (typeof sincronizarUrl === 'function') {
            sincronizarUrl(false);
        }

        actualizarPieCarpetaSeguro(estadoUI.carpeta);

        const estadoPermisos = typeof aplicarVisibilidadPorPermisos === 'function'
            ? aplicarVisibilidadPorPermisos()
            : {
                puedeVer: verificarPermisoSeguro('ver_correo'),
                puedeSincronizar: verificarPermisoSeguro('sincronizar_correo')
            };

        const puedeVer = Boolean(estadoPermisos?.puedeVer);
        const puedeSincronizar = Boolean(estadoPermisos?.puedeSincronizar);

        if (!puedeVer) {
            if (typeof renderizarEstadoVacio === 'function') {
                renderizarEstadoVacio('Acceso restringido', 'No tienes permiso para ver la bandeja de correo.', false);
            }
            return;
        }

        const cargaInicial = typeof cargarBandeja === 'function' ? cargarBandeja(false) : Promise.resolve();
        Promise.resolve(cargaInicial).then(() => {
            if (puedeSincronizar && typeof sincronizarCarpetas === 'function') {
                sincronizarCarpetas(CARPETAS_INICIALES, false);
            }
        });
    }

    const permisosListos = !window.PermisosService
        || Boolean(window.PermisosService.inicializado)
        || (Array.isArray(window.PermisosService.permisos) && window.PermisosService.permisos.length > 0);

    if (permisosListos) {
        iniciarModuloCorreo();
    } else {
        $(document).one('app:inicializada', iniciarModuloCorreo);
        setTimeout(iniciarModuloCorreo, 1500);
    }
});