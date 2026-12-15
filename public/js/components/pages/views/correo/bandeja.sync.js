/**
 * Bandeja de correo — CARGA, SINCRONIZACIÓN Y MANEJO DE LÍMITE/SELECCIÓN.
 * Cargar después de correo-bandeja.render.js y antes de correo-bandeja.ui.js.
 */
$(document).ready(function () {
    'use strict';

    window.CorreoBandeja = window.CorreoBandeja || {};
    const ns = window.CorreoBandeja;
    ns.estadoUI = ns.estadoUI || {};
    ns.estadoUI.fechasSyncCarpetas = ns.estadoUI.fechasSyncCarpetas || {};

    const CARPETAS_FALLBACK = ['inbox', 'sent', 'drafts', 'spam', 'trash'];

    const tienePermiso = (permiso) => {
        if (typeof ns.tienePermisoCorreo === 'function') {
            return ns.tienePermisoCorreo(permiso);
        }
        if (window.PermisosService && typeof window.PermisosService.tienePermiso === 'function') {
            return Boolean(window.PermisosService.tienePermiso(permiso));
        }
        return true;
    };

    function obtenerEtiquetaCarpetaSync(carpeta) {
        const etiquetas = {
            inbox: 'Recibidos',
            starred: 'Recibidos (Destacados)',
            sent: 'Enviados',
            drafts: 'Borradores',
            spam: 'Spam',
            trash: 'Papelera'
        };
        const slug = String(carpeta || 'inbox').toLowerCase().trim();
        return etiquetas[slug] || slug;
    }

    function formatearFechaSyncPie(fechaRaw) {
        if (!fechaRaw) return '';
        const fecha = new Date(String(fechaRaw).replace(' ', 'T'));
        if (Number.isNaN(fecha.getTime())) return String(fechaRaw);

        const ahora = new Date();
        const esHoy = fecha.toDateString() === ahora.toDateString();

        const ayer = new Date(ahora);
        ayer.setDate(ahora.getDate() - 1);
        const esAyer = fecha.toDateString() === ayer.toDateString();

        const hora = fecha.toLocaleTimeString('es-MX', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });

        if (esHoy) return `hoy ${hora}`;
        if (esAyer) return `ayer ${hora}`;

        const diaMes = fecha.toLocaleDateString('es-MX', {
            day: '2-digit',
            month: '2-digit'
        });
        return `${diaMes} ${hora}`;
    }

    ns.refrescarPieActualizacionCarpeta = function refrescarPieActualizacionCarpeta(carpetaActiva = null) {
        const $texto = $('#gc-sync-texto-carpeta');
        const $pie = $('#gc-sync-estado-carpeta');
        if (!$texto.length) return;

        const carpeta = String(carpetaActiva || ns.estadoUI?.carpeta || 'inbox').toLowerCase().trim();
        const claveConsulta = carpeta === 'starred' ? 'inbox' : carpeta;
        const mapa = ns.estadoUI?.fechasSyncCarpetas || {};
        const info = mapa[claveConsulta] || mapa[carpeta] || null;
        const fechaRaw = typeof info === 'string'
            ? info
            : (info?.ultima_sync || info?.fecha_sync || '');

        const nombreCarpeta = obtenerEtiquetaCarpetaSync(carpeta);
        const fechaFormateada = formatearFechaSyncPie(fechaRaw);

        if (fechaFormateada) {
            $texto.text(`${nombreCarpeta}: act. ${fechaFormateada}`);
            $pie.attr('title', `Última actualización de ${nombreCarpeta}: ${fechaRaw}`);
        } else {
            $texto.text(`${nombreCarpeta}: sin sincronizar`);
            $pie.attr('title', `Carpeta ${nombreCarpeta} sin fecha de actualización`);
        }
    };

    ns.actualizarFechasSincronizacionCarpetas = function actualizarFechasSincronizacionCarpetas(syncMap = {}) {
        if (!syncMap || typeof syncMap !== 'object') return;

        ns.estadoUI.fechasSyncCarpetas = Object.assign(
            {},
            ns.estadoUI.fechasSyncCarpetas || {},
            syncMap
        );

        if (typeof ns.refrescarPieActualizacionCarpeta === 'function') {
            ns.refrescarPieActualizacionCarpeta(ns.estadoUI.carpeta);
        }
    };

    ns.manejarCambioLimite = function manejarCambioLimite(valor) {
        const parsed = parseInt(valor, 10);
        const nuevoLimite = Array.isArray(ns.LIMITES_VALIDOS) && ns.LIMITES_VALIDOS.includes(parsed) ? parsed : 24;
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
        const base = Array.isArray(ns.CARPETAS_INICIALES) && ns.CARPETAS_INICIALES.length
            ? ns.CARPETAS_INICIALES
            : CARPETAS_FALLBACK;
        return carpeta === 'starred' || carpeta === 'all' ? base : [carpeta];
    };

    function detectarCambiosEnSync(stats = {}) {
        if (!stats || typeof stats !== 'object') return false;

        let insertados = Number(stats.insertados || 0);
        let actualizados = Number(stats.actualizados || 0);

        if (stats.carpetas && typeof stats.carpetas === 'object') {
            Object.values(stats.carpetas).forEach((infoCarpeta) => {
                if (infoCarpeta && typeof infoCarpeta === 'object') {
                    insertados += Number(infoCarpeta.insertados || 0);
                    actualizados += Number(infoCarpeta.actualizados || 0);
                }
            });
        }

        return (insertados + actualizados) > 0;
    }

    function extraerMapaSyncDeRespuesta(stats = {}, carpetasConsultadas = []) {
        if (!stats || typeof stats !== 'object') return {};

        if (stats.sync_carpetas && typeof stats.sync_carpetas === 'object') {
            return stats.sync_carpetas;
        }

        const mapa = {};
        if (stats.carpetas && typeof stats.carpetas === 'object') {
            Object.entries(stats.carpetas).forEach(([slug, info]) => {
                mapa[slug] = info?.ultima_sync || new Date().toISOString();
            });
            return mapa;
        }

        if (stats.carpeta) {
            mapa[stats.carpeta] = stats.ultima_sync || new Date().toISOString();
            return mapa;
        }

        if (Array.isArray(carpetasConsultadas) && carpetasConsultadas.length === 1) {
            mapa[carpetasConsultadas[0]] = stats.ultima_sync || new Date().toISOString();
        }

        return mapa;
    }

    ns.cargarBandeja = function cargarBandeja(usarPushUrl = false) {
        if (!tienePermiso('ver_correo')) {
            ns.renderizarEstadoVacio(
                'Acceso restringido',
                'No tienes permiso para ver los correos.',
                false
            );
            return Promise.resolve();
        }

        if (!window.CorreoIonosService || typeof window.CorreoIonosService.listar !== 'function') {
            ns.renderizarEstadoVacio('Servicio no disponible', 'No se encontró CorreoIonosService.', true);
            return Promise.resolve();
        }

        const miCarga = ++ns.estadoUI.cargaToken;
        $('#contenedor-cargando').removeClass('d-none');

        const limiteSeguro = typeof ns.obtenerLimiteSeguro === 'function'
            ? ns.obtenerLimiteSeguro()
            : (Number(ns.estadoUI.limite) || 24);

        return window.CorreoIonosService.listar({
            carpeta: ns.estadoUI.carpeta,
            filtro: ns.estadoUI.filtro,
            buscar: ns.estadoUI.buscar,
            pagina: ns.estadoUI.pagina,
            limite: limiteSeguro
        })
            .then((resp) => {
                if (miCarga !== ns.estadoUI.cargaToken) return;
                const { mensajes, meta, totalServidor } = ns.extraerMensajesDeRespuesta(resp);
                ns.estadoUI.totalServidor = totalServidor;
                if (typeof ns.actualizarContadoresPestanas === 'function') {
                    ns.actualizarContadoresPestanas(meta);
                }
                if (meta && meta.sync_carpetas) {
                    ns.actualizarFechasSincronizacionCarpetas(meta.sync_carpetas);
                } else if (typeof ns.refrescarPieActualizacionCarpeta === 'function') {
                    ns.refrescarPieActualizacionCarpeta(ns.estadoUI.carpeta);
                }
                ns.renderizarBandeja(mensajes, usarPushUrl);
            })
            .catch((err) => {
                if (miCarga !== ns.estadoUI.cargaToken) return;
                const msg = err?.mensaje || err?.message || 'No se pudieron cargar los correos.';
                ns.renderizarEstadoVacio('Error al cargar la bandeja', msg, true);
            })
            .finally(() => {
                if (miCarga === ns.estadoUI.cargaToken && !ns.estadoUI.sincronizando) {
                    $('#contenedor-cargando').addClass('d-none');
                }
            });
    };

    ns.sincronizarCarpetas = function sincronizarCarpetas(carpetas = ns.CARPETAS_INICIALES, forzar = false) {
        if (!tienePermiso('sincronizar_correo')) {
            console.warn('[Correo IONOS] Sincronización bloqueada por falta de permiso sincronizar_correo.');
            return Promise.resolve();
        }

        if (!window.CorreoIonosService) return Promise.resolve();

        const baseCarpetas = Array.isArray(ns.CARPETAS_INICIALES) && ns.CARPETAS_INICIALES.length
            ? ns.CARPETAS_INICIALES
            : CARPETAS_FALLBACK;
        const listaCarpetas = Array.isArray(carpetas) && carpetas.length ? carpetas : baseCarpetas;
        const $btn = $('#btn-sincronizar-correo');
        const $icono = $btn.find('i').first();

        const miToken = ++ns.estadoUI.syncToken;
        const cancelada = () => miToken !== ns.estadoUI.syncToken;

        if (ns.estadoUI.syncAbort) {
            ns.estadoUI.syncAbort.abort();
        }
        const controlador = typeof AbortController !== 'undefined' ? new AbortController() : null;
        ns.estadoUI.syncAbort = controlador;

        ns.estadoUI.sincronizando = true;
        $btn.prop('disabled', true).addClass('is-syncing');
        $icono.addClass('gc-spin');
        $('#contenedor-cargando').removeClass('d-none');

        let huboCambios = false;

        const peticion = listaCarpetas.length > 1 && typeof window.CorreoIonosService.sincronizarTodas === 'function'
            ? window.CorreoIonosService.sincronizarTodas({
                forzar: forzar ? 1 : 0,
                signal: controlador ? controlador.signal : undefined
            })
            : window.CorreoIonosService.sincronizar({
                carpeta: listaCarpetas[0],
                forzar: forzar ? 1 : 0,
                signal: controlador ? controlador.signal : undefined
            });

        const cadena = Promise.resolve(peticion)
            .then((resp) => {
                if (cancelada()) return;
                const stats = resp?.data || {};
                if (typeof ns.actualizarContadoresPestanas === 'function') {
                    ns.actualizarContadoresPestanas(stats);
                }
                const mapaSync = extraerMapaSyncDeRespuesta(stats, listaCarpetas);
                ns.actualizarFechasSincronizacionCarpetas(mapaSync);
                huboCambios = detectarCambiosEnSync(stats);

                if (stats.errores && Object.keys(stats.errores).length) {
                    console.warn('[Correo IONOS] Carpetas con error:', stats.errores);
                }
            })
            .catch((err) => {
                if ((window.CorreoIonosService.esAbortado && window.CorreoIonosService.esAbortado(err)) || cancelada()) {
                    return;
                }
                console.warn(`[Correo IONOS] Error al sincronizar (${listaCarpetas.join(', ')}):`, err?.mensaje || err);
            });

        return cadena.finally(() => {
            if (ns.estadoUI.syncAbort === controlador) {
                ns.estadoUI.syncAbort = null;
            }

            if (cancelada()) return;

            ns.estadoUI.sincronizando = false;
            $btn.prop('disabled', false).removeClass('is-syncing');
            $icono.removeClass('gc-spin');
            $('#contenedor-cargando').addClass('d-none');

            if (huboCambios) {
                if (typeof window.ObtenerMensajesNoLeidosAPI === 'function') {
                    window.ObtenerMensajesNoLeidosAPI();
                }
                if (ns.estadoUI.mensajeAbiertoId === null) {
                    ns.cargarBandeja(false);
                }
            }
        });
    };

    if (typeof ns.asegurarCheckboxSeleccionTodos === 'function') {
        ns.asegurarCheckboxSeleccionTodos();
    }

    $(document).on('change', '.gc-check-maestro', function (ev) {
        ev.stopPropagation();
        if (typeof ns.alternarSeleccionTodos === 'function') {
            ns.alternarSeleccionTodos(this.checked);
        }
    });

    $(document).on('click', '#btn-deseleccionar-todos, #btn-cancelar-seleccion', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ns.limpiarSeleccion === 'function') {
            ns.limpiarSeleccion();
        }
    });
});