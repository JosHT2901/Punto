/**
 * Bandeja de correo — VISOR (permisos, seguridad del cuerpo HTML, adjuntos,
 * visor de mensaje y composer).
 * Requiere correo-bandeja.state.js, correo-bandeja.format.js,
 * correo-bandeja.render.js y correo-bandeja.sync.js cargados antes
 * (y DOMPurify para el cuerpo HTML).
 * Debe cargarse ANTES de correo-bandeja.ui.js.
 * Expone sus funciones en window.CorreoBandeja.visor.
 */
$(document).ready(function () {
    'use strict';

    const ns = window.CorreoBandeja = window.CorreoBandeja || {};
    ns.estadoUI = ns.estadoUI || {};
    const { estadoUI } = ns;

    const escaparHtml = typeof ns.escaparHtml === 'function'
        ? ns.escaparHtml
        : (val) => String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

    const obtenerInicial = typeof ns.obtenerInicial === 'function'
        ? ns.obtenerInicial
        : (texto) => {
            const limp = String(texto ?? '').trim();
            return limp ? limp.charAt(0).toUpperCase() : '?';
        };

    const obtenerColorAvatar = typeof ns.obtenerColorAvatar === 'function'
        ? ns.obtenerColorAvatar
        : () => '#3b82f6';

    const normalizarAdjuntos = typeof ns.normalizarAdjuntos === 'function'
        ? ns.normalizarAdjuntos
        : (msg) => {
            const raw = msg?.adjuntos || msg?.archivos || msg?.attachments || [];
            return Array.isArray(raw) ? raw : [];
        };

    function sanitizarColorCss(color, fallback = '#3b82f6') {
        const valor = String(color ?? '').trim();
        if (
            /^#[0-9a-fA-F]{3,8}$/.test(valor)
            || /^rgba?\(\s*[\d.\s,%]+\)$/i.test(valor)
            || /^hsla?\(\s*[\d.\s,%]+\)$/i.test(valor)
        ) {
            return valor;
        }
        return fallback;
    }

    function notificarAlerta(mensaje, duracion = 250, esExito = false) {
        if (typeof window.MostrarAlerta === 'function') {
            window.MostrarAlerta(mensaje, duracion, esExito);
            return;
        }
        alert(mensaje);
    }

    /* ---------- Permisos ---------- */

    const tienePermiso = (permiso) => {
        if (typeof ns.tienePermisoCorreo === 'function') {
            return Boolean(ns.tienePermisoCorreo(permiso));
        }
        if (window.PermisosService && typeof window.PermisosService.tienePermiso === 'function') {
            return Boolean(window.PermisosService.tienePermiso(permiso));
        }
        return true;
    };

    function aplicarVisibilidadPorPermisos() {
        const puedeVer = tienePermiso('ver_correo');
        const puedeEnviar = tienePermiso('enviar_correo');
        const puedeSincronizar = tienePermiso('sincronizar_correo');
        const puedeEliminar = tienePermiso('eliminar_correo');

        $('#btn-nuevo-correo, #boton-correo, #btn-redactar-correo, .gc-btn-redactar, [data-permiso="enviar_correo"]').toggle(puedeEnviar);
        $('#btn-sincronizar-correo, .gc-btn-sincronizar, [data-permiso="sincronizar_correo"]').toggle(puedeSincronizar);
        $('#btn-eliminar-seleccionados, #gc-visor-eliminar, .gc-btn-eliminar, [data-permiso="eliminar_correo"]').toggle(puedeEliminar);

        return { puedeVer, puedeEnviar, puedeSincronizar, puedeEliminar };
    }

    function actualizarBadgeNavbarTrasLectura(msgId) {
        if (!Array.isArray(window.MensajesNoLeidosCache)) return;
        const idTarget = String(msgId ?? '').trim();
        if (!idTarget) return;

        const antes = window.MensajesNoLeidosCache.length;
        window.MensajesNoLeidosCache = window.MensajesNoLeidosCache.filter(
            (item) => String(item?.id ?? '').trim() !== idTarget
        );
        if (window.MensajesNoLeidosCache.length !== antes && typeof window.RenderizarMensajesNoLeidosNavbar === 'function') {
            window.RenderizarMensajesNoLeidosNavbar(window.MensajesNoLeidosCache);
        }
    }

    /* ---------- Seguridad del cuerpo HTML ---------- */

    let hookEnlacesRegistrado = false;

    function sanitizarHtmlCorreo(html) {
        const texto = String(html ?? '');

        if (window.DOMPurify && typeof window.DOMPurify.sanitize === 'function') {
            if (!hookEnlacesRegistrado && typeof window.DOMPurify.addHook === 'function') {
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
        const crudo = String(base64Str || '');
        const sinPrefijo = crudo.includes(',') ? crudo.split(',').pop() : crudo;
        const limpio = sinPrefijo.replace(/\s+/g, '');

        if (!limpio) return '';

        try {
            const binario = atob(limpio);
            const bytes = new Uint8Array(binario.length);
            for (let i = 0; i < binario.length; i++) {
                bytes[i] = binario.charCodeAt(i);
            }
            const tipoSeguro = String(mimeType || 'application/octet-stream').trim() || 'application/octet-stream';
            const blob = new Blob([bytes], { type: tipoSeguro });
            const objectUrl = URL.createObjectURL(blob);
            blobUrlsCreados.add(objectUrl);
            return objectUrl;
        } catch (err) {
            console.warn('[Correo] No se pudo decodificar base64 del adjunto:', err);
            return '';
        }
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
            notificarAlerta('No se pudo obtener una ruta o archivo válido para abrir en el visor.', 250, false);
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

        const sinIdReal = adj.id === null || adj.id === undefined || String(adj.id).trim() === '';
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
                            const listaActual = Array.isArray(estadoUI.adjuntosVisor) ? estadoUI.adjuntosVisor : [];
                            const idxEnLista = listaActual.findIndex(
                                (x) => x === adj || (x?.id != null && item.id != null && String(x.id) === String(item.id))
                            );
                            if (idxEnLista !== -1) {
                                listaActual[idxEnLista] = item;
                            }
                            await lanzarFileViewer(item, listaActual);
                            return;
                        }
                    }

                    notificarAlerta('No se recibió un archivo visualizable para este adjunto.', 250, false);
                } catch (err) {
                    notificarAlerta(err?.mensaje || err?.message || 'No se pudo abrir el adjunto.', 250, false);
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
                    if (candidato && candidato.id !== null && candidato.id !== undefined && String(candidato.id).trim() !== '') {
                        await abrirAdjunto(candidato);
                        return;
                    }
                }
                notificarAlerta('No se encontraron adjuntos cargados para este mensaje.', 250, false);
            } catch (err) {
                notificarAlerta(err?.mensaje || err?.message || 'No se pudieron cargar los adjuntos del mensaje.', 250, false);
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

        notificarAlerta('Abre el mensaje para cargar sus adjuntos y vuelve a intentarlo.', 250, false);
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
            const tamanoTexto = adj.tamano ? String(adj.tamano) : '';

            const bgSeguro = sanitizarColorCss(estilo.bg, 'rgba(95, 99, 104, 0.12)');
            const bgSuaveSeguro = sanitizarColorCss(estilo.bgSuave, 'rgba(95, 99, 104, 0.04)');
            const colorSeguro = sanitizarColorCss(estilo.color, '#4b5563');
            const bordeSeguro = sanitizarColorCss(estilo.borde, 'rgba(95, 99, 104, 0.28)');

            return `
                <button type="button"
                        class="gc-adjunto-card gc-btn-abrir-adjunto"
                        data-adj-idx="${idx}"
                        title="Vista previa de ${escaparHtml(nombreArchivo)}"
                        style="--gc-adj-bg: ${escaparHtml(bgSeguro)}; --gc-adj-bg-suave: ${escaparHtml(bgSuaveSeguro)}; --gc-adj-color: ${escaparHtml(colorSeguro)}; --gc-adj-borde: ${escaparHtml(bordeSeguro)};">
                    <span class="gc-adjunto-icono-caja">
                        <i class="ph-duotone ${escaparHtml(estilo.icono)}"></i>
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

        limpiarBlobUrlsVisor();

        const id = String(m.id ?? '');
        estadoUI.mensajeAbiertoId = id;

        const remitente = m.de_texto || m.de_email || '(Sin remitente)';
        const para = m.para_texto || m.para_email || '';
        const asunto = m.asunto || '(Sin asunto)';
        const fecha = m.fecha_mensaje || '';
        const destacado = Boolean(Number(m.destacado));
        const adjuntosDetallados = normalizarAdjuntos(m);
        const colorAvatar = sanitizarColorCss(obtenerColorAvatar(m.de_email || remitente), '#3b82f6');

        $('#gc-visor-asunto').text(asunto);
        $('#gc-visor-remitente').text(remitente);
        $('#gc-visor-para').text(para ? `Para: ${para}` : '');
        $('#gc-visor-fecha').text(fecha);

        $('#gc-visor-avatar')
            .text(obtenerInicial(remitente))
            .css('background-color', colorAvatar);

        $('#gc-visor-destacar i')
            .toggleClass('ph-fill text-warning', destacado)
            .toggleClass('ph text-gray-500', !destacado);

        aplicarVisibilidadPorPermisos();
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
        if (!tienePermiso('enviar_correo')) {
            console.warn('[Correo] Redacción bloqueada por falta de permiso enviar_correo.');
            return null;
        }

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

        const usuarioActualId = Number(window.usuario_actual || window.PreferenciasUsuario?.usuario_id || 48);

        composerInstance = new CorreoComposerService({
            usuarioId: usuarioActualId,
            urlEnviar: 'api/correo_enviar.php',
            urlGuardarBorrador: 'api/correo_borrador_guardar.php',
            urlObtenerBorrador: 'api/correo_borrador_obtener.php'
        });

        window.correoComposer = composerInstance;
        window.composer = composerInstance;

        return composerInstance;
    }

    function abrirComposerNuevoCorreo() {
        if (!tienePermiso('enviar_correo')) {
            notificarAlerta('No tienes permiso para redactar o enviar correos.', 250, false);
            return;
        }

        const instancia = obtenerInstanciaComposer();
        if (instancia && typeof instancia.nuevoCorreo === 'function') {
            instancia.nuevoCorreo();
        }
    }

    /* ---------- API pública del visor ---------- */

    ns.visor = {
        tienePermiso,
        aplicarVisibilidadPorPermisos,
        actualizarBadgeNavbarTrasLectura,
        limpiarBlobUrlsVisor,
        ocultarCargando,
        abrirAdjunto,
        renderizarAdjuntosVisor,
        cerrarVisorMensaje,
        pintarVisorMensaje,
        abrirComposerNuevoCorreo,
        obtenerComposerActual: () => composerInstance
    };
});