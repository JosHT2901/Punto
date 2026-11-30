/**
 * Crea una ventana modal que carga un archivo externo vía Iframe
 */
function CrearVentanaIframe(
    titulo,
    url,
    altura,
    cerrar = true,
    transparencia = true,
    onLoadCallback = null
) {
    const $iframe = $('#plantilla-iframe-html').children().clone();

    const iframeId = 'iframe_' + Date.now();
    $iframe.attr({
        'id': iframeId,
        'src': url
    });

    if (typeof onLoadCallback === 'function') {
        $iframe.on('load', function () {
            try {
                $(this).contents().find('body').css({
                    'margin': '0',
                    'padding': '0',
                    'overflow-x': 'hidden'
                });
            } catch (e) {
                console.warn("No se pudo acceder al DOM interno del iframe debido a políticas CORS.");
            }

            onLoadCallback(this);
        });
    }

    ModalAPI.abrir({
        titulo: titulo,
        contenido: $iframe,
        altura: altura,
        color: true,
        cerrarBtn: cerrar,
        transparencia: transparencia,
        padding: false
    });
}