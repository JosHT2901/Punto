function Llenar_Identificacion(borrador = window.borradorProducto) {
    let datosLocales = null;
    if (window.localStorage) {
        try {
            const idRef = borrador?.ID ?? borrador?.id_borrador ?? window.borradorProducto?.ID ?? window.borradorProducto?.id_borrador ?? null;
            const tokenRef = borrador?.token ?? window.borradorProducto?.token ?? new URLSearchParams(window.location.search || '').get('token') ?? null;
            const ref = idRef || tokenRef || 'ultimo';
            const raw = window.localStorage.getItem(`borrador_producto_json_${String(ref)}`)
                || window.localStorage.getItem('borrador_producto_json_ultimo');
            if (raw) {
                const parsed = JSON.parse(raw);
                datosLocales = parsed?.datos && typeof parsed.datos === 'object' ? parsed.datos : parsed;
            }
        } catch (_err) {
            datosLocales = null;
        }
    }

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
        ...(typeof datosLocales === 'object' && datosLocales !== null ? datosLocales : {})
    };

    console.log(datos)
    const codigo = String(
        datos.identificacion?.codigo ?? datos.codigo ?? borrador?.codigo ?? ''
    ).trim().toUpperCase();

    const sku = String(
        datos.identificacion?.sku ?? datos.sku ?? borrador?.sku ?? ''
    ).trim().toUpperCase();

    if (codigo) $('#input-codigo').val(codigo);
    if (sku) $('#input-sku').val(sku);

    return Boolean(codigo || sku);
}