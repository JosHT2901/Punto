function Eventos_Pagina_Identificacion() {
    const $inputSku = $("#input-sku");
    const $inputCodigo = $("#input-codigo");
    const $btnBlock = $("#boton-block-sku");
    const $icono = $btnBlock.find('i');

    // Estado inicial de SKU sincronizado con window.sku
    if (window.sku) {
        $inputSku.val(String(window.sku).trim().toUpperCase());
    }
    ActualizarEstadoSku($inputSku, $btnBlock, $icono, true);

    // Escanear código de barras desde modal/iframe
    $("#boton-scan-codigo").off('click').on('click', function (e) {
        e.preventDefault();
        if (typeof CrearVentanaIframe === 'function') {
            CrearVentanaIframe(
                'Escanear código',
                '../components/barcode.php',
                '480px',
                true,
                true
            );
        }
    });

    // Generar código de barras único y disparar validación
    $("#boton-generar-codigo").off('click').on('click', async function (e) {
        e.preventDefault();
        const $btn = $(this);
        if ($btn.prop('disabled')) return;

        $btn.prop('disabled', true);
        try {
            const codigo = await Generar_Codigo_Barras();
            if (codigo) {
                $inputCodigo.val(String(codigo).trim()).trigger('input.validarCodigo');
            }
        } finally {
            $btn.prop('disabled', false);
        }
    });

    // Alternar bloqueo/desbloqueo de SKU
    $btnBlock.off('click').on('click', function (e) {
        e.preventDefault();
        ActualizarEstadoSku($inputSku, $btnBlock, $icono, !window.sku_block);
        if (!window.sku_block) {
            $inputSku.trigger('focus');
        }
    });

    InputService.maxLength("#input-codigo", 14);
    InputService.soloNumeros("#input-codigo", 'Ingresa el código del producto', 'left');

    const Validar_Codigo_Duplicado = function (mostrarAlerta = true) {
        const $spanCodigo = $('#span-codigo');
        const codigoActual = String($inputCodigo.val() || '').trim().toUpperCase();

        if (!codigoActual) {
            $inputCodigo.removeClass('is-invalid');
            if ($spanCodigo.length) {
                $spanCodigo.text('').hide();
            }
            return false;
        }

        const listaProductos = Array.isArray(window.productos) ?
            window.productos :
            (window.productos ?.productos || []);

        const productoIdActual = window.borradorProducto ?.producto_id ?? null;

        const yaExiste = listaProductos.some(p => {
            if (!p || typeof p !== 'object') return false;
            const codProd = p.codigo ?? p.Codigo ?? p.sku ?? p.SKU;
            const idProd = Number(p.ID ?? p.id  ?? p.producto_id ?? 0);
            const esMismoProducto = productoIdActual && idProd === Number(productoIdActual);
            return !esMismoProducto && codProd && String(codProd).trim().toUpperCase() === codigoActual;
        });

        $inputCodigo.toggleClass('is-invalid', yaExiste);

        if ($spanCodigo.length) {
            if (yaExiste && mostrarAlerta) {
                $spanCodigo
                    .text(`El código "${codigoActual}" ya existe en el catálogo de productos.`)
                    .show();
            } else {
                $spanCodigo.text('').hide();
            }
        }

        return yaExiste;
    };
    $inputCodigo
        .off('input.validarCodigo change.validarCodigo blur.validarCodigo')
        .on('input.validarCodigo change.validarCodigo', function () {
            Validar_Codigo_Duplicado(false);
        })
        .on('blur.validarCodigo', function () {
            Validar_Codigo_Duplicado(true);
        });
}

function Llenar_Datos_Identificacion() {
    const identificacion=window.datos.identificacion
    $("#input-codigo").val(identificacion.codigo)
    $("#input-sku").val(identificacion.sku)
}