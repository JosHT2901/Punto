function Validacion_Identificacion(opciones = {}) {
    const {
        pasoActual = 1,
        siguienteSeccionTimeline = 'form-producto-basico'
    } = opciones;

    const $inputCodigo = $('#input-codigo');
    const $inputSku = $('#input-sku');
    const $seccion = $inputCodigo.closest('form, .js-paso-producto, #form-producto-identificacion');

    if ($seccion.length) {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg').hide().text('');
    } else {
        $inputCodigo.removeClass('is-invalid input-error');
        $inputSku.removeClass('is-invalid input-error');
    }

    const notificarError = (mensaje, $campo) => {
        if ($campo && $campo.length) {
            $campo.addClass('is-invalid input-error');
            const $msg = $campo.closest('.row-gap-0, .flex-1, .form-group').find('.error-produ-msg').first();
            if ($msg.length) {
                $msg.text(mensaje).show();
            }
            const el = $campo.get(0);
            if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            $campo.trigger('focus');
        }

        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(mensaje, 250, false);
        } else {
            console.warn(mensaje);
        }
    };

    const codigo = String($inputCodigo.val() || '').trim().toUpperCase();
    const sku = String($inputSku.val() || '').trim().toUpperCase();

    if ($inputCodigo.length && $inputCodigo.val() !== codigo) {
        $inputCodigo.val(codigo);
    }
    if ($inputSku.length && $inputSku.val() !== sku) {
        $inputSku.val(sku);
    }

    if (!codigo) {
        notificarError('Ingresa el código del producto', $inputCodigo);
        return false; // Detiene el avance del acordeón
    }

    if (!sku) {
        notificarError('Ingresa el SKU del producto', $inputSku);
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
            notificarError(`El código "${codigo}" ya existe en el catálogo.`, $inputCodigo);
        } else {
            notificarError(`El SKU "${sku}" ya existe en el catálogo.`, $inputSku);
        }
        return false; // Detiene el avance por duplicidad
    }

    window.codigo = codigo;
    window.sku = sku;

    const identificacionData = {
        codigo,
        sku
    };

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.identificacion = { ...identificacionData };

    if (window.datos && typeof window.datos === 'object') {
        window.datos.codigo = codigo;
        window.datos.sku = sku;
        window.datos.identificacion = { ...identificacionData };
    }

    if (typeof Guardar_Seccion_Borrador === 'function') {
        const datosAEnviar = {
            codigo,
            sku,
            identificacion: { ...identificacionData }
        };

        if (window.empaqueGlobal && Array.isArray(window.empaqueGlobal.niveles)) {
            datosAEnviar.empaque = {
                unidad_base: window.empaqueGlobal.unidad_base || 'PIEZA',
                niveles: window.empaqueGlobal.niveles.map((n, idx) => ({ ...n, nivel: idx + 1 })),
                total_piezas_nivel_1: window.empaqueGlobal.total_piezas_nivel_1 ?? 0
            };
        }

        Guardar_Seccion_Borrador(
            jQuery,
            datosAEnviar,
            {
                pasoActual,
                codigo,
                reemplazarEmpaque: Boolean(datosAEnviar.empaque),
                reemplazarNiveles: Boolean(datosAEnviar.empaque)
            }
        ).then((resp) => {
            if (!resp) {
                console.warn('No se pudo guardar el borrador de identificación.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de identificación:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}