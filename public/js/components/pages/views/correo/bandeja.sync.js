/**
 * Bandeja de correo — CARGA, SINCRONIZACIÓN Y MANEJO DE LÍMITE/SELECCIÓN.
 * Cargar después de correo-bandeja.render.js y antes de correo-bandeja.ui.js.
 */
$(document).ready(function () {
    'use strict';

    window.CorreoBandeja = window.CorreoBandeja || {};
    const ns = window.CorreoBandeja;

    ns.manejarCambioLimite = function manejarCambioLimite(valor) {
        const parsed = parseInt(valor, 10);
        const nuevoLimite = ns.LIMITES_VALIDOS.includes(parsed) ? parsed : 24;
        if (nuevoLimite === ns.estadoUI.limite) return;

        ns.estadoUI.limite = nuevoLimite;
        ns.estadoUI.pagina = 1;
        ns.renderizarBandeja(ns.estadoUI.mensajes, true);
    };

    ns.extraerMensajesDeRespuesta = function extraerMensajesDeRespuesta(resp) {
        if (Array.isArray(resp)) {
            return { mensajes: resp, meta: {}, totalServidor: null };
        }

        const d = resp?.data;
        const clavesLista = ['mensajes', 'items', 'registros', 'correos', 'data', 'rows'];

        let lista = [];
        if (Array.isArray(d)) {
            lista = d;
        } else if (d && typeof d === 'object') {
            for (const clave of clavesLista) {
                if (Array.isArray(d[clave])) {
                    lista = d[clave];
                    break;
                }
            }
        }

        if (!lista.length && resp && typeof resp === 'object') {
            for (const clave of clavesLista) {
                if (Array.isArray(resp[clave])) {
                    lista = resp[clave];
                    break;
                }
            }
        }

        const meta = (d && typeof d === 'object' && !Array.isArray(d)) ? d : (resp || {});
        const totalCandidato = meta?.total ?? meta?.total_registros ?? meta?.totalMensajes ?? meta?.count ?? null;
        const totalNum = totalCandidato !== null && totalCandidato !== undefined && Number.isFinite(Number(totalCandidato))
            ? Number(totalCandidato)
            : null;

        return { mensajes: lista, meta, totalServidor: totalNum };
    };

    ns.carpetasParaSincronizar = function carpetasParaSincronizar(carpeta) {
        return carpeta === 'starred' || carpeta === 'all' ? ns.CARPETAS_INICIALES : [carpeta];
    };

    ns.cargarBandeja = function cargarBandeja(usarPushUrl = false) {
        if (!window.CorreoIonosService) {
            ns.renderizarEstadoVacio('Servicio no disponible', 'No se encontró CorreoIonosService.', true);
            return Promise.resolve();
        }

        const miCarga = ++ns.estadoUI.cargaToken;
        $('#contenedor-cargando').removeClass('d-none');

        return window.CorreoIonosService.listar({
            carpeta: ns.estadoUI.carpeta,
            filtro: ns.estadoUI.filtro,
            buscar: ns.estadoUI.buscar,
            pagina: ns.estadoUI.pagina,
            limite: ns.estadoUI.limite
        })
            .then((resp) => {
                if (miCarga !== ns.estadoUI.cargaToken) return;
                const { mensajes, meta, totalServidor } = ns.extraerMensajesDeRespuesta(resp);
                ns.estadoUI.totalServidor = totalServidor;
                ns.actualizarContadoresPestanas(meta);
                ns.renderizarBandeja(mensajes, usarPushUrl);
            })
            .catch((err) => {
                if (miCarga !== ns.estadoUI.cargaToken) return;
                const msg = err?.mensaje || 'No se pudieron cargar los correos.';
                ns.renderizarEstadoVacio('Error al cargar la bandeja', msg, true);
            })
            .finally(() => {
                if (!ns.estadoUI.sincronizando) {
                    $('#contenedor-cargando').addClass('d-none');
                }
            });
    };

    ns.sincronizarCarpetas = function sincronizarCarpetas(carpetas = ns.CARPETAS_INICIALES, forzar = false) {
        if (!window.CorreoIonosService) return Promise.resolve();

        const listaCarpetas = Array.isArray(carpetas) && carpetas.length ? carpetas : ns.CARPETAS_INICIALES;
        const $btn = $('#btn-sincronizar-correo');
        const $icono = $btn.find('i').first();

        const miToken = ++ns.estadoUI.syncToken;
        const cancelada = () => miToken !== ns.estadoUI.syncToken;

        if (ns.estadoUI.syncAbort) ns.estadoUI.syncAbort.abort();
        const controlador = new AbortController();
        ns.estadoUI.syncAbort = controlador;

        ns.estadoUI.sincronizando = true;
        $btn.prop('disabled', true).addClass('is-syncing');
        $icono.addClass('gc-spin');
        $('#contenedor-cargando').removeClass('d-none');

        let huboCambios = false;

        const peticion = listaCarpetas.length > 1
            ? window.CorreoIonosService.sincronizarTodas({
                forzar: forzar ? 1 : 0,
                signal: controlador.signal
            })
            : window.CorreoIonosService.sincronizar({
                carpeta: listaCarpetas[0],
                forzar: forzar ? 1 : 0,
                signal: controlador.signal
            });

        const cadena = peticion
            .then((resp) => {
                if (cancelada()) return;
                const stats = resp?.data || {};
                ns.actualizarContadoresPestanas(stats);
                const nuevos = Number(stats.insertados || 0);
                const act = Number(stats.actualizados || 0);
                if (nuevos > 0 || act > 0) {
                    huboCambios = true;
                }
                if (stats.errores && Object.keys(stats.errores).length) {
                    console.warn('[Correo IONOS] Carpetas con error:', stats.errores);
                }
            })
            .catch((err) => {
                if (window.CorreoIonosService.esAbortado(err) || cancelada()) return;
                console.warn(`[Correo IONOS] Error al sincronizar (${listaCarpetas.join(', ')}):`, err?.mensaje || err);
            });

        return cadena.finally(() => {
            if (cancelada()) return;

            ns.estadoUI.sincronizando = false;
            $btn.prop('disabled', false).removeClass('is-syncing');
            $icono.removeClass('gc-spin');
            $('#contenedor-cargando').addClass('d-none');

            if (huboCambios && ns.estadoUI.mensajeAbiertoId === null) {
                ns.cargarBandeja(false);
            }
        });
    };

    ns.asegurarCheckboxSeleccionTodos();

    $(document).on('change', '.gc-check-maestro', function (ev) {
        ev.stopPropagation();
        ns.alternarSeleccionTodos(this.checked);
    });

    $(document).on('click', '#btn-deseleccionar-todos, #btn-cancelar-seleccion', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ns.limpiarSeleccion();
    });
});