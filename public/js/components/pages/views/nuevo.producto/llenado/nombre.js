function Llenar_Nombre(borrador = window.borradorProducto) {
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

    const nombre = String(
        datos.basicos?.nombre ?? datos.nombre ?? local?.nombre ?? borrador?.nombre ?? window.nombre ?? ''
    ).trim().toUpperCase();

    if (nombre) {
        $('#producto-input-nombre').val(nombre).removeClass('is-invalid input-error');
        window.nombre = nombre;
    }

    return Boolean(nombre);
}