function MostrarCargando(texto = 'Cargando...', transparencia = true) {
    const $contenido = $('#plantilla-cargando-html').children().clone();
    if ($contenido.length) {
        $contenido.find('.js-loading-text').text(texto);
    }

    ModalAPI.abrir({
        titulo: '',
        cerrarBtn: false,
        overlayClick: false,
        altura: 200,
        transparencia: transparencia,
        textoCarga: texto,
        contenido: $contenido,
        padding: false,
        color: transparencia ? true : false,
        esCargando: true
    });
}

/**
 * Quita el modal de carga de forma segura sin cerrar otros modales o iframes
 */
function OcultarCargando() {
    try {
        if (typeof ModalAPI !== 'undefined' && typeof ModalAPI.cerrarCargando === 'function') {
            ModalAPI.cerrarCargando();
        }

        const $contenedorCarga = $("#contenedor-carga");
        if ($contenedorCarga.length) {
            $contenedorCarga.remove();
        }
    } catch (e) {
        console.log("Error al cerrar modal de carga:", e);
    }
}