function Normalizar_A_Data_URL(valor, mimeFallback = 'image/jpeg') {
    const str = String(valor || '').trim();
    if (!str) return null;
    if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(str)) {
        return str;
    }
    // Si es base64 puro sin prefijo data:
    if (/^[A-Za-z0-9+/=]+$/.test(str.replace(/\s+/g, '')) && str.length > 100) {
        return `data:${mimeFallback};base64,${str.replace(/\s+/g, '')}`;
    }
    return null;
}

function Blob_A_Data_URL(blob) {
    return new Promise((resolve, reject) => {
        if (!blob || !(blob instanceof Blob)) {
            reject(new Error('Blob inválido'));
            return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => resolve(String(ev.target?.result || ''));
        reader.onerror = () => reject(new Error('Error al convertir Blob a Base64'));
        reader.readAsDataURL(blob);
    });
}

async function Resolver_Base64_Imagen(img, urlRespaldo) {
    const mime = String(img?.mime || img?.tipoMime || 'image/jpeg').trim() || 'image/jpeg';

    const directo = Normalizar_A_Data_URL(
        img?.base64 || img?.dataUrl || img?.preview || img?.url,
        mime
    );
    if (directo) {
        return directo;
    }

    if (urlRespaldo && typeof fetch === 'function') {
        try {
            const resp = await fetch(urlRespaldo, { credentials: 'same-origin' });
            if (resp.ok) {
                const blob = await resp.blob();
                const dataUrl = await Blob_A_Data_URL(blob);
                if (dataUrl.startsWith('data:')) {
                    return dataUrl;
                }
            }
        } catch (_err) {
            // Si falla por CORS o ruta, se usa el respaldo
        }
    }

    return urlRespaldo || null;
}

async function Llenar_Imagenes(borrador = window.borradorProducto) {
    const gestor = window.gestorGaleriaProducto;
    if (!gestor || typeof gestor.cargarImagenesExistentes !== 'function') {
        return false;
    }

    const local = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(
            borrador?.ID ?? borrador?.id_borrador ?? null,
            borrador?.token ?? null
        )
        : null;

    let datosBorrador = borrador?.datos;
    if (typeof datosBorrador === 'string') {
        try {
            datosBorrador = JSON.parse(datosBorrador);
        } catch (_e) {
            datosBorrador = {};
        }
    }

    const datos = {
        ...(typeof datosBorrador === 'object' && datosBorrador !== null ? datosBorrador : {}),
        ...(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
        ...(typeof local?.datos === 'object' && local?.datos !== null ? local.datos : {})
    };

    const rawGaleria = Array.isArray(datos.imagenes?.galeria)
        ? datos.imagenes.galeria
        : (Array.isArray(datos.imagenes) ? datos.imagenes : []);

    const actuales = typeof gestor.getAllData === 'function'
        ? (gestor.getAllData() || [])
        : [];

    const clavesActuales = new Set(
        actuales.map((item) => String(item?.archivoGuardado || item?.nombreArchivo || item?.id || '').trim())
    );

    const candidatos = rawGaleria
        .filter((img) => {
            if (!img || typeof img !== 'object') return false;
            const esNuevaSinArchivo = img.nuevo === true || img.esExistente === false;
            const ref = String(
                img.base64 || img.dataUrl || img.archivoGuardado || img.url || img.preview || ''
            ).trim();
            if (esNuevaSinArchivo || !ref) return false;
            const claveUnica = String(img.archivoGuardado || img.id || img.nombreArchivo || ref).trim();
            return !clavesActuales.has(claveUnica);
        })
        .sort((a, b) => (Number(a?.orden ?? 0) - Number(b?.orden ?? 0)));

    if (candidatos.length === 0) {
        return actuales.length > 0;
    }

    const imagenesParaCargar = [];

    for (let idx = 0; idx < candidatos.length; idx++) {
        const img = candidatos[idx];
        const archivo = img.archivoGuardado ? String(img.archivoGuardado).trim() : null;
        const urlRaw = String(img.url || img.preview || archivo || '').trim();
        const esUrlCompleta = /^(https?:\/\/|data:|blob:|\.\.\/|\/)/i.test(urlRaw);
        const urlRespaldo = urlRaw
            ? (esUrlCompleta ? urlRaw : `../../../${urlRaw.replace(/^(\.\.\/)+/, '')}`)
            : null;

        const previewBase64 = await Resolver_Base64_Imagen(img, urlRespaldo);
        if (!previewBase64) continue;

        imagenesParaCargar.push({
            id: img.id ? String(img.id) : `img_srv_${idx + 1}`,
            orden: Number.isFinite(Number(img.orden)) ? Number(img.orden) : idx,
            esExistente: true,
            nuevo: false,
            nombreArchivo: img.nombreArchivo || (archivo ? archivo.split('/').pop() : `imagen_${idx + 1}`),
            archivoGuardado: archivo,
            preview: previewBase64
        });
    }

    if (imagenesParaCargar.length === 0) {
        return actuales.length > 0;
    }

    gestor.cargarImagenesExistentes(imagenesParaCargar);
    return true;
}