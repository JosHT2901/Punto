function Validacion_Identificacion(opciones = {}) {
    const {
        pasoActual = 1,
        siguienteSeccionTimeline = 'form-producto-basico'
    } = opciones;

    const $inputCodigo = $('#input-codigo');
    const $inputSku = $('#input-sku');

    const codigo = String($inputCodigo.val() || '').trim().toUpperCase();
    const sku = String($inputSku.val() || '').trim().toUpperCase();

    if ($inputCodigo.length && $inputCodigo.val() !== codigo) {
        $inputCodigo.val(codigo);
    }
    if ($inputSku.length && $inputSku.val() !== sku) {
        $inputSku.val(sku);
    }

    if (!codigo) {
        MostrarAlerta('Ingresa el código del producto', 250, false);
        $('#input-codigo').focus();
        return false; // Detiene el avance del acordeón
    }

    if (!sku) {
        MostrarAlerta('Ingresa el SKU del producto', 250, false);
        $('#input-sku').focus();
        return false; // Detiene el avance del acordeón
    }

    // Validar duplicidad de código o SKU contra window.productos
    const listaProductos = Array.isArray(window.productos)
        ? window.productos
        : (Array.isArray(window.productos?.productos) ? window.productos.productos : []);

    const productoIdActual = Number(window.borradorProducto?.producto_id ?? window.datos?.producto_id ?? 0) || 0;

    const duplicado = listaProductos.find((p) => {
        if (!p || typeof p !== 'object') return false;
        const idProd = Number(p.ID ?? p.id ?? p.producto_id ?? 0) || 0;
        const esMismo = productoIdActual > 0 && idProd === productoIdActual;
        if (esMismo) return false;

        const codProd = String(p.codigo ?? p.Codigo ?? '').trim().toUpperCase();
        const skuProd = String(p.sku ?? p.SKU ?? '').trim().toUpperCase();

        return (codProd && codProd === codigo) || (skuProd && skuProd === sku);
    });

    if (duplicado) {
        const codProd = String(duplicado.codigo ?? duplicado.Codigo ?? '').trim().toUpperCase();
        const skuProd = String(duplicado.sku ?? duplicado.SKU ?? '').trim().toUpperCase();

        if (codProd === codigo) {
            MostrarAlerta(`El código "${codigo}" ya existe en el catálogo.`, 250, false);
            $('#input-codigo').focus();
        } else {
            MostrarAlerta(`El SKU "${sku}" ya existe en el catálogo.`, 250, false);
            $('#input-sku').focus();
        }
        return false; // Detiene el avance por duplicidad
    }

    window.codigo = codigo;
    window.sku = sku;
    window.borradorProducto = {
        ...(window.borradorProducto || {}),
        codigo,
        sku
    };

    const identificacionData = {
        codigo,
        sku
    };

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'identificacion',
            valorSeccion: identificacionData,
            pasoActual,
            codigo,
            sku
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador de identificación con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de identificación:', err);
        });
    } else if (typeof Armar_JSON_Borrador === 'function') {
        const { jsonObj, jsonString } = Armar_JSON_Borrador('identificacion', identificacionData, {
            paso_actual: pasoActual,
            codigo
        });
        console.log(jsonString);
        if (typeof Guardar_Borrador_JSON_Local === 'function') {
            Guardar_Borrador_JSON_Local(jsonObj, {
                codigo,
                sku,
                paso_actual: pasoActual,
                estado: window.borradorProducto?.estado || 'activo'
            });
        }
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}