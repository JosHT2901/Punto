/**
 * Bandeja de correo — INTERFAZ (visor de mensaje, adjuntos, eventos e inicio).
 * Requiere correo-bandeja.state.js, correo-bandeja.format.js,
 * correo-bandeja.render.js y correo-bandeja.sync.js cargados antes (y DOMPurify para el cuerpo HTML).
 */
$(document).ready(function () {
    'use strict';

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
        escaparHtml,
        obtenerInicial,
        obtenerColorAvatar,
        normalizarAdjuntos,
        aplicarFiltroLocal,
        actualizarBarraSeleccion,
        obtenerTotalItems,
        renderizarBandeja,
        carpetasParaSincronizar,
        cargarBandeja,
        sincronizarCarpetas
    } = window.CorreoBandeja;

    /* ---------- Seguridad del cuerpo HTML ---------- */

    let hookEnlacesRegistrado = false;

    function sanitizarHtmlCorreo(html) {
        const texto = String(html ?? '');

        if (window.DOMPurify) {
            if (!hookEnlacesRegistrado) {
                window.DOMPurify.addHook('afterSanitizeAttributes', function (nodo) {
                    if (nodo.tagName === 'A' && nodo.hasAttribute('href')) {
                        nodo.setAttribute('target', '_blank');
                        nodo.setAttribute('rel', 'noopener noreferrer');
                    }
                });
                hookEnlacesRegistrado = true;
            }
            return window.DOMPurify.sanitize(texto, {
                USE_PROFILES: { html: true },
                FORBID_TAGS: ['style', 'form', 'iframe', 'object', 'embed'],
                FORBID_ATTR: ['style']
            });
        }

        console.warn('[Correo] DOMPurify no está cargado; el cuerpo se muestra como texto plano.');
        const doc = new DOMParser().parseFromString(texto, 'text/html');
        return escaparHtml(doc.body ? doc.body.textContent : '').replace(/\r?\n/g, '<br>');
    }

    /* ---------- Visualización y descarga de adjuntos con FileViewer ---------- */

    const blobUrlsCreados = new Set();

    function limpiarBlobUrlsVisor() {
        blobUrlsCreados.forEach((u) => {
            try {
                URL.revokeObjectURL(u);
            } catch (_) {}
        });
        blobUrlsCreados.clear();
    }

    function base64AObjectUrl(base64Str, mimeType = 'application/octet-stream') {
        const limpio = String(base64Str || '').includes(',')
            ? String(base64Str).split(',').pop().replace(/\s+/g, '')
            : String(base64Str || '').replace(/\s+/g, '');

        if (!limpio) return '';

        const binario = atob(limpio);
        const bytes = new Uint8Array(binario.length);
        for (let i = 0; i < binario.length; i++) {
            bytes[i] = binario.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mimeType || 'application/octet-stream' });
        const objectUrl = URL.createObjectURL(blob);
        blobUrlsCreados.add(objectUrl);
        return objectUrl;
    }

    function resolverUrlDesdeRutaRelativa(rutaRelativa) {
        const limp = String(rutaRelativa || '').trim().replace(/^\/+/, '');
        if (!limp) return '';
        if (/^(https?:\/\/|blob:|data:)/i.test(limp)) {
            return limp;
        }

        const matchRaiz = window.location.pathname.match(/^(.*?\/)(?:src|public|views|pages)\b/i);
        const baseApp = window.GC_BASE_URL
            ? String(window.GC_BASE_URL).replace(/\/+$/, '') + '/'
            : (matchRaiz ? matchRaiz[1] : '/punto_1/');

        const conStorage = limp.toLowerCase().startsWith('storage/') ? limp : `storage/${limp}`;
        return `${window.location.origin}${baseApp}${conStorage}`.replace(/([^:]\/)\/+/g, '$1');
    }

    function formatearFuenteFileViewer(adj, extra = null) {
        const datosExtra = extra && typeof extra === 'object' ? extra : {};
        const nombre = datosExtra.nombre
            || datosExtra.nombre_original
            || adj?.nombre_original
            || adj?.nombre
            || 'Adjunto';

        const mime = datosExtra.mime
            || datosExtra.mime_type
            || adj?.mime_type
            || adj?.tipo_mime
            || adj?.mime
            || 'application/octet-stream';

        const rutaRel = datosExtra.ruta_relativa
            || adj?.ruta_relativa
            || '';

        const b64 = datosExtra.contenido_base64
            || datosExtra.base64
            || adj?.contenido_base64
            || adj?.base64
            || '';

        let blobUrl = '';
        if (b64) {
            blobUrl = base64AObjectUrl(b64, mime);
        } else if (typeof adj?.blob === 'string' && adj.blob.startsWith('blob:')) {
            blobUrl = adj.blob;
        }

        const urlExplicita = datosExtra.url
            || datosExtra.descarga_url
            || datosExtra.download_url
            || adj?.url
            || adj?.url_publica
            || '';

        const rutaResuelta = blobUrl
            || (/^https?:\/\//i.test(urlExplicita) ? urlExplicita : '')
            || (rutaRel ? resolverUrlDesdeRutaRelativa(rutaRel) : '');

        return {
            ...adj,
            id: adj?.id ?? datosExtra.id ?? null,
            nombre_original: nombre,
            tipo_mime: mime,
            ruta_relativa: rutaRel,
            contenido_base64: b64 || adj?.contenido_base64 || '',
            blob: blobUrl,
            ruta: rutaResuelta
        };
    }

    function abrirUrlAdjunto(url) {
        if (!url) return;
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.target = '_blank';
        enlace.rel = 'noopener noreferrer';
        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();
    }

    function ocultarCargando() {
        if (!estadoUI.sincronizando) {
            $('#contenedor-cargando').addClass('d-none');
        }
    }

    async function lanzarFileViewer(itemActual, listaAdjuntos = []) {
        const fuentePrincipal = itemActual?.blob || itemActual?.ruta || '';
        if (!fuentePrincipal) {
            alert('No se pudo obtener una ruta o archivo válido para abrir en el visor.');
            return;
        }

        const lista = (Array.isArray(listaAdjuntos) && listaAdjuntos.length > 0
            ? listaAdjuntos
            : [itemActual]
        ).map((a) => {
            if (a === itemActual || (a?.id != null && itemActual?.id != null && String(a.id) === String(itemActual.id))) {
                return itemActual;
            }
            return formatearFuenteFileViewer(a);
        });

        if (window.FileViewer && typeof window.FileViewer.open === 'function') {
            await window.FileViewer.open(itemActual, lista);
            return;
        }

        abrirUrlAdjunto(fuentePrincipal);
    }

    async function abrirAdjunto(adj) {
        if (!adj) return;

        const sinIdReal = adj.id === null || adj.id === undefined || adj.id === '';
        const tieneBase64 = Boolean(adj.contenido_base64 || adj.base64);
        const tieneBlob = Boolean(typeof adj.blob === 'string' && adj.blob.startsWith('blob:'));

        if (tieneBase64 || tieneBlob) {
            const item = formatearFuenteFileViewer(adj);
            await lanzarFileViewer(item, estadoUI.adjuntosVisor);
            return;
        }

        const svc = window.CorreoIonosService;
        const params = {
            mensaje_id: estadoUI.mensajeAbiertoId,
            id: adj.id,
            adjunto_id: adj.id,
            indice: adj.indice,
            parte: adj.indice,
            nombre: adj.nombre
        };

        if (!sinIdReal && svc) {
            const fn = svc.obtenerAdjunto || svc.descargarAdjunto || svc.adjunto || null;
            if (typeof fn === 'function') {
                $('#contenedor-cargando').removeClass('d-none');
                try {
                    const resp = await Promise.resolve(fn.call(svc, params));
                    const data = resp?.data?.adjunto || resp?.data || resp;

                    if (typeof data === 'string' && /^https?:\/\//i.test(data)) {
                        const item = formatearFuenteFileViewer(adj, { url: data });
                        await lanzarFileViewer(item, estadoUI.adjuntosVisor);
                        return;
                    }

                    if (data && typeof data === 'object') {
                        const item = formatearFuenteFileViewer(adj, data);
                        if (item.blob || item.ruta) {
                            const idxEnLista = estadoUI.adjuntosVisor.findIndex(
                                (x) => x === adj || (x?.id != null && item.id != null && String(x.id) === String(item.id))
                            );
                            if (idxEnLista !== -1) {
                                estadoUI.adjuntosVisor[idxEnLista] = item;
                            }
                            await lanzarFileViewer(item, estadoUI.adjuntosVisor);
                            return;
                        }
                    }

                    alert('No se recibió un archivo visualizable para este adjunto.');
                } catch (err) {
                    alert(err?.mensaje || err?.message || 'No se pudo abrir el adjunto.');
                } finally {
                    ocultarCargando();
                }
                return;
            }
        }

        if (estadoUI.mensajeAbiertoId && svc && typeof svc.obtener === 'function') {
            $('#contenedor-cargando').removeClass('d-none');
            try {
                const respMsg = await Promise.resolve(svc.obtener({ id: estadoUI.mensajeAbiertoId }));
                const dataMsg = respMsg?.data;
                const detalle = dataMsg?.mensaje || (dataMsg && typeof dataMsg === 'object' ? dataMsg : respMsg);
                if (detalle && typeof detalle === 'object') {
                    const adjuntosDetalle = detalle.adjuntos ?? detalle.archivos ?? detalle.attachments ?? dataMsg?.adjuntos ?? [];
                    const normalizados = normalizarAdjuntos({ ...detalle, adjuntos: adjuntosDetalle });
                    renderizarAdjuntosVisor(normalizados);
                    const idx = Number.isFinite(parseInt(adj.indice, 10)) ? parseInt(adj.indice, 10) : 0;
                    const candidato = normalizados[idx] || normalizados[0] || null;
                    if (candidato && candidato.id !== null && candidato.id !== undefined && candidato.id !== '') {
                        await abrirAdjunto(candidato);
                        return;
                    }
                }
                alert('No se encontraron adjuntos cargados para este mensaje.');
            } catch (err) {
                alert(err?.mensaje || err?.message || 'No se pudieron cargar los adjuntos del mensaje.');
            } finally {
                ocultarCargando();
            }
            return;
        }

        const itemRespaldo = formatearFuenteFileViewer(adj);
        if (itemRespaldo.blob || itemRespaldo.ruta) {
            await lanzarFileViewer(itemRespaldo, estadoUI.adjuntosVisor);
            return;
        }

        alert('Abre el mensaje para cargar sus adjuntos y vuelve a intentarlo.');
    }

    /* ---------- Visor de mensaje ---------- */

    function obtenerEstiloTipoAdjunto(nombreArchivo = '', mimeType = '') {
        const nombre = String(nombreArchivo || '').toLowerCase();
        const mime = String(mimeType || '').toLowerCase();
        const ext = nombre.includes('.') ? nombre.split('.').pop() : '';

        if (ext === 'pdf' || mime.includes('pdf')) {
            return {
                badge: 'PDF',
                icono: 'ph-file-pdf',
                bg: 'rgba(217, 48, 37, 0.12)',
                bgSuave: 'rgba(217, 48, 37, 0.04)',
                color: '#c5221f',
                borde: 'rgba(217, 48, 37, 0.32)'
            };
        }
        if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext) || mime.startsWith('image/')) {
            return {
                badge: (ext || 'IMG').toUpperCase(),
                icono: 'ph-image',
                bg: 'rgba(26, 115, 232, 0.12)',
                bgSuave: 'rgba(26, 115, 232, 0.04)',
                color: '#1967d2',
                borde: 'rgba(26, 115, 232, 0.32)'
            };
        }
        if (['xls', 'xlsx', 'csv'].includes(ext) || mime.includes('sheet') || mime.includes('excel')) {
            return {
                badge: (ext || 'XLS').toUpperCase(),
                icono: 'ph-file-xls',
                bg: 'rgba(30, 142, 62, 0.12)',
                bgSuave: 'rgba(30, 142, 62, 0.04)',
                color: '#137333',
                borde: 'rgba(30, 142, 62, 0.32)'
            };
        }
        if (['doc', 'docx', 'rtf', 'txt'].includes(ext) || mime.includes('word') || mime.startsWith('text/')) {
            return {
                badge: (ext || 'DOC').toUpperCase(),
                icono: 'ph-file-doc',
                bg: 'rgba(132, 48, 206, 0.12)',
                bgSuave: 'rgba(132, 48, 206, 0.04)',
                color: '#7627bb',
                borde: 'rgba(132, 48, 206, 0.32)'
            };
        }
        if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mime.includes('zip') || mime.includes('compressed')) {
            return {
                badge: (ext || 'ZIP').toUpperCase(),
                icono: 'ph-file-zip',
                bg: 'rgba(227, 116, 0, 0.12)',
                bgSuave: 'rgba(227, 116, 0, 0.04)',
                color: '#b06000',
                borde: 'rgba(227, 116, 0, 0.32)'
            };
        }

        return {
            badge: (ext || 'FILE').slice(0, 4).toUpperCase(),
            icono: 'ph-file',
            bg: 'rgba(95, 99, 104, 0.12)',
            bgSuave: 'rgba(95, 99, 104, 0.04)',
            color: '#4b5563',
            borde: 'rgba(95, 99, 104, 0.28)'
        };
    }

    function renderizarAdjuntosVisor(adjuntosDetallados) {
        const lista = Array.isArray(adjuntosDetallados)
            ? adjuntosDetallados.filter((adj) => !adj?.placeholder)
            : [];

        estadoUI.adjuntosVisor = lista;
        const $cont = $('#gc-visor-adjuntos');

        if (!lista.length) {
            $cont.empty().removeClass('gc-visor-adjuntos-bloque');
            return;
        }

        $cont.addClass('gc-visor-adjuntos-bloque');

        const etiquetaTotal = lista.length === 1
            ? '1 archivo adjunto'
            : `${lista.length} archivos adjuntos`;

        const tarjetasHtml = lista.map((adj, idx) => {
            const nombreArchivo = adj.nombre_original || adj.nombre || `Adjunto ${idx + 1}`;
            const estilo = obtenerEstiloTipoAdjunto(nombreArchivo, adj.mime_type || adj.mime);
            const tamanoTexto = adj.tamano ? adj.tamano : '';

            return `
                <button type="button"
                        class="gc-adjunto-card gc-btn-abrir-adjunto"
                        data-adj-idx="${idx}"
                        title="Vista previa de ${escaparHtml(nombreArchivo)}"
                        style="--gc-adj-bg: ${estilo.bg}; --gc-adj-bg-suave: ${estilo.bgSuave}; --gc-adj-color: ${estilo.color}; --gc-adj-borde: ${estilo.borde};">
                    <span class="gc-adjunto-icono-caja">
                        <i class="ph-duotone ${estilo.icono}"></i>
                    </span>
                    <span class="gc-adjunto-info">
                        <span class="gc-adjunto-nombre">${escaparHtml(nombreArchivo)}</span>
                        <span class="gc-adjunto-meta">
                            <span class="gc-adjunto-badge">${escaparHtml(estilo.badge)}</span>
                            ${tamanoTexto ? `<span class="gc-adjunto-peso">${escaparHtml(tamanoTexto)}</span>` : ''}
                        </span>
                    </span>
                    <span class="gc-adjunto-accion" aria-hidden="true">
                        <i class="ph ph-eye"></i>
                    </span>
                </button>
            `;
        }).join('');

        $cont.html(`
            <div class="gc-visor-adjuntos-header">
                <i class="ph ph-paperclip"></i>
                <span>${escaparHtml(etiquetaTotal)}</span>
            </div>
            <div class="gc-visor-adjuntos-grid">
                ${tarjetasHtml}
            </div>
        `);
    }

    function cerrarVisorMensaje() {
        limpiarBlobUrlsVisor();
        estadoUI.mensajeAbiertoId = null;
        estadoUI.adjuntosVisor = [];
        $('#gc-visor-mensaje').addClass('d-none');
        $('#contenedor-resultados').removeClass('d-none');
    }

    function pintarVisorMensaje(m) {
        if (!m) return;

        const id = String(m.id ?? '');
        estadoUI.mensajeAbiertoId = id;

        const remitente = m.de_texto || m.de_email || '(Sin remitente)';
        const para = m.para_texto || m.para_email || '';
        const asunto = m.asunto || '(Sin asunto)';
        const fecha = m.fecha_mensaje || '';
        const destacado = Boolean(Number(m.destacado));
        const adjuntosDetallados = normalizarAdjuntos(m);

        $('#gc-visor-asunto').text(asunto);
        $('#gc-visor-remitente').text(remitente);
        $('#gc-visor-para').text(para ? `Para: ${para}` : '');
        $('#gc-visor-fecha').text(fecha);

        $('#gc-visor-avatar')
            .text(obtenerInicial(remitente))
            .css('background-color', obtenerColorAvatar(m.de_email || remitente));

        $('#gc-visor-destacar i')
            .toggleClass('ph-fill text-warning', destacado)
            .toggleClass('ph text-gray-500', !destacado);

        renderizarAdjuntosVisor(adjuntosDetallados);

        const cuerpoHtml = m.cuerpo_html || m.html || m.cuerpo || m.body || m.snippet || '';
        if (/<[a-z][\s\S]*>/i.test(String(cuerpoHtml))) {
            $('#gc-visor-cuerpo').html(sanitizarHtmlCorreo(cuerpoHtml));
        } else {
            $('#gc-visor-cuerpo').html(escaparHtml(cuerpoHtml).replace(/\r?\n/g, '<br>'));
        }

        $('#contenedor-resultados').addClass('d-none');
        $('#gc-visor-mensaje').removeClass('d-none');
    }

    /* ---------- Redactar correo (CorreoComposerService) ---------- */

    let composerInstance = window.correoComposer || null;

    function obtenerInstanciaComposer() {
        if (composerInstance) {
            return composerInstance;
        }

        if (window.correoComposer) {
            composerInstance = window.correoComposer;
            return composerInstance;
        }

        if (typeof CorreoComposerService !== 'function') {
            console.error('CorreoComposerService no está disponible.');
            return null;
        }

        composerInstance = new CorreoComposerService({
            usuarioId: 48,
            urlEnviar: 'api/correo_enviar.php',
            urlGuardarBorrador: 'api/correo_borrador_guardar.php',
            urlObtenerBorrador: 'api/correo_borrador_obtener.php'
        });

        window.correoComposer = composerInstance;
        window.composer = composerInstance;

        return composerInstance;
    }

    function abrirComposerNuevoCorreo() {
        const instancia = obtenerInstanciaComposer();
        if (instancia && typeof instancia.nuevoCorreo === 'function') {
            instancia.nuevoCorreo();
        }
    }

    /* ---------- Eventos ---------- */

    $('#contenedor-filtros').on('click', '.gc-nav-item[data-carpeta]', function (ev) {
        ev.preventDefault();
        const $btn = $(this);
        const estabaSincronizando = estadoUI.sincronizando;

        cerrarVisorMensaje();
        estadoUI.carpeta = String($btn.data('carpeta') || 'inbox');
        estadoUI.pagina = 1;
        estadoUI.totalServidor = null;

        $('#contenedor-filtros .gc-nav-item').removeClass('is-active activo');
        $btn.addClass('is-active');

        estadoUI.seleccionados.clear();
        actualizarBarraSeleccion();
        cargarBandeja(true);

        if (estabaSincronizando) {
            sincronizarCarpetas(carpetasParaSincronizar(estadoUI.carpeta), false);
        }
    });

    $('#gc-filtros-rapidos').on('click', '.gc-filtro-chip[data-filtro]', function (ev) {
        ev.preventDefault();
        const $btn = $(this);
        const nuevoFiltro = String($btn.data('filtro') || 'todos');
        if (!FILTROS_VALIDOS.includes(nuevoFiltro)) return;

        estadoUI.filtro = nuevoFiltro;
        estadoUI.pagina = 1;

        $('#gc-filtros-rapidos .gc-filtro-chip').removeClass('is-active');
        $btn.addClass('is-active');

        renderizarBandeja(estadoUI.mensajes, true);
    });

    $('#btn-sincronizar-correo').on('click', function (ev) {
        ev.preventDefault();
        sincronizarCarpetas(carpetasParaSincronizar(estadoUI.carpeta), false);
    });

    $('#buscador-correo').on('input', function () {
        const texto = String($(this).val() || '').trim();
        $('#btn-reset-buscador-correo').toggle(texto.length > 0);

        clearTimeout(estadoUI.timerBusqueda);
        estadoUI.timerBusqueda = setTimeout(function () {
            cerrarVisorMensaje();
            estadoUI.buscar = texto;
            estadoUI.pagina = 1;
            cargarBandeja(false);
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
        renderizarBandeja(estadoUI.mensajes, false);
    });

    $(document).on('change', SELECTOR_LIMITE, function () {
        manejarCambioLimite($(this).val());
    });

    $(document).on('click', '#gc-pag-primera', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        if (estadoUI.pagina > 1) {
            estadoUI.pagina = 1;
            renderizarBandeja(estadoUI.mensajes, true);
        }
    });

    $(document).on('click', '#gc-pag-anterior', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        if (estadoUI.pagina > 1) {
            estadoUI.pagina--;
            renderizarBandeja(estadoUI.mensajes, true);
        }
    });

    $(document).on('click', '#gc-pag-siguiente', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        const totalReal = obtenerTotalItems(aplicarFiltroLocal(estadoUI.mensajes));
        const totalPaginas = Math.max(1, Math.ceil(totalReal / estadoUI.limite));
        if (estadoUI.pagina < totalPaginas) {
            estadoUI.pagina++;
            renderizarBandeja(estadoUI.mensajes, true);
        }
    });

    $(document).on('click', '#gc-pag-ultima', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        const totalReal = obtenerTotalItems(aplicarFiltroLocal(estadoUI.mensajes));
        const totalPaginas = Math.max(1, Math.ceil(totalReal / estadoUI.limite));
        if (estadoUI.pagina < totalPaginas) {
            estadoUI.pagina = totalPaginas;
            renderizarBandeja(estadoUI.mensajes, true);
        }
    });

    $(document).on('click', '#gc-pag-numeros .gc-paginador-btn[data-pagina]', function (ev) {
        ev.preventDefault();
        if ($(this).is(':disabled')) return;
        const targetPage = parseInt($(this).data('pagina'), 10);
        if (Number.isFinite(targetPage) && targetPage !== estadoUI.pagina) {
            estadoUI.pagina = targetPage;
            renderizarBandeja(estadoUI.mensajes, true);
        }
    });

    $(window).on('popstate', function () {
        const estadoUrl = leerUrlInicial();
        const cambioCarpeta = estadoUrl.carpeta !== estadoUI.carpeta;
        const cambioBusqueda = estadoUrl.buscar !== estadoUI.buscar;

        cerrarVisorMensaje();
        estadoUI.carpeta = estadoUrl.carpeta;
        estadoUI.filtro = estadoUrl.filtro;
        estadoUI.vista = estadoUrl.vista;
        estadoUI.pagina = estadoUrl.pagina;
        estadoUI.limite = estadoUrl.limite;
        estadoUI.buscar = estadoUrl.buscar;

        aplicarControlesDeEstado();

        if (cambioCarpeta || cambioBusqueda) {
            estadoUI.seleccionados.clear();
            actualizarBarraSeleccion();
            cargarBandeja(false);
        } else {
            renderizarBandeja(estadoUI.mensajes, false);
        }
    });

    $('#contenedor-tarjetas').on('change', '.gc-check-correo', function (ev) {
        ev.stopPropagation();
        const id = String($(this).val() || '');
        if (!id) return;

        if (this.checked) {
            estadoUI.seleccionados.add(id);
        } else {
            estadoUI.seleccionados.delete(id);
        }
        actualizarBarraSeleccion();
    });

    $('#contenedor-tarjetas').on('click', '.gc-check-correo, .gc-btn-destacar', function (ev) {
        ev.stopPropagation();
    });

    $('#contenedor-tarjetas').on('click', '.gc-fila-correo', function () {
        const id = $(this).data('id');
        const mensaje = estadoUI.mensajes.find((item) => String(item.id) === String(id)) || null;
        $(document).trigger('correo:abrir_mensaje', [mensaje, id]);
    });

    $(document).on('correo:abrir_mensaje', function (_ev, mensaje, id) {
        const msgId = String(id ?? mensaje?.id ?? '');
        const baseMsg = mensaje || estadoUI.mensajes.find((item) => String(item.id) === msgId) || null;

        if (baseMsg) {
            baseMsg.leido = 1;
            pintarVisorMensaje(baseMsg);
            renderizarBandeja(estadoUI.mensajes, false);
            $('#contenedor-resultados').addClass('d-none');
            $('#gc-visor-mensaje').removeClass('d-none');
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
                        const idx = estadoUI.mensajes.findIndex((item) => String(item.id) === msgId);
                        if (idx !== -1) estadoUI.mensajes[idx] = fusionado;
                        pintarVisorMensaje(fusionado);
                    }
                })
                .catch(() => {})
                .finally(ocultarCargando);
        }
    });

    $(document).on('correo:enviado', function () {
        const syncSent = typeof sincronizarCarpetas === 'function'
            ? sincronizarCarpetas(['sent'], true)
            : Promise.resolve();

        Promise.resolve(syncSent).finally(function () {
            if (estadoUI.mensajeAbiertoId === null) {
                cargarBandeja(false);
            }
        });
    });

    $(document).on('click', '.gc-btn-abrir-adjunto', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const idx = parseInt($(this).data('adj-idx'), 10);
        const adj = estadoUI.adjuntosVisor[idx];
        abrirAdjunto(adj);
    });

    $(document).on('click', '#gc-btn-volver-bandeja', function (ev) {
        ev.preventDefault();
        cerrarVisorMensaje();
    });

    $(document).on('keydown', function (ev) {
        if (ev.key === 'Escape' && estadoUI.mensajeAbiertoId !== null) {
            if ($('#file-viewer-modal').is(':visible')) return;
            cerrarVisorMensaje();
        }
    });

    $(window).on('beforeunload', function () {
        limpiarBlobUrlsVisor();
    });

    $('#contenedor-tarjetas').on('click', '.gc-btn-reintentar', function (ev) {
        ev.preventDefault();
        cargarBandeja(false);
    });

    $('#btn-nuevo-correo, #boton-correo').on('click', function (ev) {
        ev.preventDefault();
        abrirComposerNuevoCorreo();
        $(document).trigger('correo:nuevo', [composerInstance]);
    });

    /* ---------- Inicio ---------- */

    inicializarSelectorLimite();

    aplicarControlesDeEstado();

    sincronizarUrl(false);

    cargarBandeja(false).then(() => {
        sincronizarCarpetas(CARPETAS_INICIALES, false);
    });
});