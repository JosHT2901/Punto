window.gestorGaleriaProducto = window.gestorGaleriaProducto || null;

/**
 * Inicializa (o reinicia limpiamente) la instancia de ImageGalleryManager
 * para el contenedor de imágenes del producto.
 */
function Inicializar_Galeria_Producto(configExtra = {}) {
    const contenedorId = configExtra.contenedorId || 'contenedor-galeria-productos';
    const $contenedor = $(`#${contenedorId}`);

    if (!$contenedor.length) {
        console.warn(`No se encontró el contenedor #${contenedorId}`);
        return null;
    }

    // Evita duplicar el <input type="file"> oculto en el body si se vuelve a ejecutar
    if (window.gestorGaleriaProducto) {
        if (typeof window.gestorGaleriaProducto.destroy === 'function') {
            window.gestorGaleriaProducto.destroy();
        }
        window.gestorGaleriaProducto = null;
    }

    // Instanciar (pasa el ID del contenedor, sin '#')
    const gestorGaleria = new ImageGalleryManager(contenedorId, {
        size: configExtra.size || '120px',
        maxFiles: configExtra.maxFiles || 12
    });

    window.gestorGaleriaProducto = gestorGaleria;
    return gestorGaleria;
}

/**
 * Configura y sincroniza los eventos/estado de la página de imágenes del producto.
 */
function Eventos_Pagina_Imagenes() {
    const gestorGaleria =
        window.gestorGaleriaProducto && $('#contenedor-galeria-productos').length
            ? window.gestorGaleriaProducto
            : Inicializar_Galeria_Producto();

    if (!gestorGaleria) return;

    // Hidratar imágenes ya guardadas en el borrador si existen y aún no están cargadas
    const galeriaBorrador =
        window._estadoBorradorPayload?.imagenes?.galeria ??
        window.borradorProducto?.datos?.imagenes?.galeria ??
        [];

    if (Array.isArray(galeriaBorrador) && galeriaBorrador.length) {
        const urlsExistentes = galeriaBorrador
            .slice()
            .sort((a, b) => (Number(a?.orden ?? 0) - Number(b?.orden ?? 0)))
            .map((item) => (typeof item === 'string' ? item : (item?.url || item?.preview)))
            .filter((url) => typeof url === 'string' && url.trim() !== '' && !url.startsWith('data:'));

        if (urlsExistentes.length && typeof gestorGaleria.cargarImagenesExistentes === 'function') {
            gestorGaleria.imagenesSubidas = [];
            gestorGaleria.cargarImagenesExistentes(urlsExistentes);
        }
    }
}
/**
 * Extrae del ImageGalleryManager los archivos nuevos (File) y el estado/orden de la galería
 * para enviarlos a Guardar_Borrador_Frontend.
 */
function Preparar_Galeria_Para_Borrador(galeriaInstancia) {
    if (!galeriaInstancia || typeof galeriaInstancia.getAllData !== 'function') {
        return {
            payloadImagenes: {
                imagenes: {
                    galeria: []
                }
            },
            archivosNuevos: []
        };
    }

    const rawData = galeriaInstancia.getAllData();
    const items = Array.isArray(rawData) ? rawData : [];
    const archivosNuevos = [];

    const payloadGaleria = items.map((item, indice) => {
        const esExistente = Boolean(item?.esExistente);
        const archivoReal = (!esExistente && item?.file instanceof File) ? item.file : null;
        const tieneArchivoNuevo = Boolean(archivoReal);
        const campoArchivo = `imagenes.galeria[${indice}]`;

        if (tieneArchivoNuevo) {
            archivosNuevos.push({
                campo: campoArchivo,
                archivo: archivoReal,
                nombre: archivoReal.name || `imagen_${indice + 1}.jpg`
            });
        }

        // Evita guardar cadenas base64 ("data:...") en el borrador JSON
        const candidataUrl = item?.url || item?.preview || null;
        const urlLimpia = (typeof candidataUrl === 'string' && candidataUrl.trim() !== '' && !candidataUrl.startsWith('data:'))
            ? candidataUrl.trim()
            : null;

        return {
            id: item?.id ?? `img_${indice}`,
            orden: indice,
            esPortada: indice === 0,
            esExistente: esExistente,
            nuevo: tieneArchivoNuevo,
            nombreArchivo: archivoReal ? archivoReal.name : (item?.nombreArchivo || null),
            url: esExistente ? urlLimpia : null
        };
    });

    return {
        payloadImagenes: {
            imagenes: {
                galeria: payloadGaleria
            }
        },
        archivosNuevos
    };
}

/**
 * Guarda las imágenes de `gestorGaleria` en el borrador actual.
 */
async function Guardar_Imagenes_Borrador_Desde_Galeria(galeriaInstancia, opcionesExtra = {}) {
    if (typeof Guardar_Borrador_Frontend !== 'function') {
        console.warn('Guardar_Borrador_Frontend no está definida.');
        return null;
    }

    const instancia = galeriaInstancia || window.gestorGaleriaProducto;
    const { payloadImagenes, archivosNuevos } = Preparar_Galeria_Para_Borrador(instancia);

    return await Guardar_Borrador_Frontend(
        payloadImagenes,
        {
            pasoActual: 3,
            silencioso: false,
            archivos: archivosNuevos,
            ...opcionesExtra
        }
    );
}

/**
 * Pobla `window.gestorGaleriaProducto` con las imágenes guardadas en `window.datos.imagenes`
 * utilizando Base64 (`data:image/...;base64,...`) cuando esté disponible.
 * Soporta `window.datos.imagenes.galeria` (arreglo de objetos) o `window.datos.imagenes` (arreglo directo).
 *
 * @returns {boolean}
 */
function Llenar_Imagenes_Desde_Borrador() {
    const limpiarAntes = true;
    const baseUploads = '';

    const instancia = window.gestorGaleriaProducto;
    if (!instancia || typeof instancia.cargarImagenesExistentes !== 'function') {
        console.warn('Llenar_Imagenes_Desde_Borrador: gestor de galería no disponible.');
        return false;
    }

    const origenDatos =
        (window.datos && typeof window.datos === 'object' ? window.datos : null)
        ?? (window.borradorProducto?.datos && typeof window.borradorProducto.datos === 'object' ? window.borradorProducto.datos : null)
        ?? {};

    const seccionImagenes = origenDatos?.imagenes ?? origenDatos ?? {};
    console.log(seccionImagenes);

    let listaRaw = [];
    if (Array.isArray(seccionImagenes)) {
        listaRaw = seccionImagenes;
    } else if (Array.isArray(seccionImagenes?.galeria)) {
        listaRaw = seccionImagenes.galeria;
    } else if (Array.isArray(seccionImagenes?.items)) {
        listaRaw = seccionImagenes.items;
    }

    const listaOrdenada = [...listaRaw].sort((a, b) => {
        const ordenA = (a && typeof a === 'object' && a.orden !== undefined) ? Number(a.orden) : 9999;
        const ordenB = (b && typeof b === 'object' && b.orden !== undefined) ? Number(b.orden) : 9999;
        return ordenA - ordenB;
    });

    const normalizarBase64Src = (valor, mimeHint = 'image/jpeg') => {
        const str = String(valor || '').trim();
        if (!str) return '';
        if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(str)) {
            return str;
        }
        // Si es base64 puro (sin prefijo data:image/...)
        if (/^[A-Za-z0-9+/=\s]+$/.test(str) && str.length > 64 && !/\.(jpe?g|png|webp|gif|svg|avif)$/i.test(str)) {
            const limpio = str.replace(/\s+/g, '');
            const mimeSeguro = /^image\/[a-zA-Z0-9.+-]+$/i.test(String(mimeHint || ''))
                ? String(mimeHint).toLowerCase()
                : 'image/jpeg';
            return `data:${mimeSeguro};base64,${limpio}`;
        }
        return '';
    };

    const normalizarRuta = (ruta) => {
        const str = String(ruta || '').trim();
        if (!str) return '';
        if (/^(https?:\/\/|data:image\/|blob:|\/|\.\.\/)/i.test(str) || !baseUploads) {
            return str;
        }
        return `${baseUploads.replace(/\/+$/, '')}/${str.replace(/^\/+/, '')}`;
    };

    const itemsFormateados = [];
    const clavesVistas = new Set();

    listaOrdenada.forEach((item, idx) => {
        if (!item) return;

        const esObj = typeof item === 'object';
        const mimeHint = esObj ? (item.mime || item.mimeType || item.type || 'image/jpeg') : 'image/jpeg';

        const base64Crudo = esObj
            ? (item.base64 || item.dataUrl || item.imagenBase64 || (typeof item.preview === 'string' && item.preview.startsWith('data:image/') ? item.preview : ''))
            : (typeof item === 'string' && item.startsWith('data:image/') ? item : '');

        const srcBase64 = normalizarBase64Src(base64Crudo, mimeHint);

        const rutaGuardada = esObj
            ? (item.archivoGuardado || item.ruta || item.path || '')
            : '';
        const urlOrigen = esObj ? (item.url || '') : '';
        const respaldoCrudo = esObj
            ? (item.preview || rutaGuardada || urlOrigen || '')
            : String(item);

        const previewFinal = srcBase64 || normalizarRuta(respaldoCrudo);
        if (!previewFinal) return;

        const claveUnica = `${esObj && item.id ? String(item.id) : ''}|${esObj && item.nombreArchivo ? String(item.nombreArchivo) : ''}|${previewFinal.slice(0, 120)}`;
        if (clavesVistas.has(claveUnica)) return;
        clavesVistas.add(claveUnica);

        itemsFormateados.push({
            id: esObj && item.id ? String(item.id) : `img_bd_${idx + 1}`,
            file: null,
            preview: previewFinal,
            base64: srcBase64 || null,
            url: urlOrigen || null,
            nombreArchivo: esObj ? (item.nombreArchivo || null) : null,
            archivoGuardado: rutaGuardada ? normalizarRuta(rutaGuardada) : null,
            esExistente: true,
            nuevo: false,
            orden: idx,
            esPortada: idx === 0
        });
    });

    if (limpiarAntes) {
        instancia.imagenesSubidas = [];
        if (typeof instancia.RenderizarGaleria === 'function') {
            instancia.RenderizarGaleria();
        }
    }

    instancia.cargarImagenesExistentes(itemsFormateados);
    return true;
}