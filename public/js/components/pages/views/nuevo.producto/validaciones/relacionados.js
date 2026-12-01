function Validacion_Productos_Relacionados(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual = 9,
        siguienteSeccionTimeline = 'form-producto-ubicacion-sucursales',
        permitirVacio = true
    } = opciones || {};

    const $seccion = $('#form-productos-relacionados');
    const $contenedor = $('#contenedor-productos-relacionados');
    const $inputBuscar = $('#input-buscar-producto-relacionado');

    const mostrarErrorRelacionados = (mensaje, $campo = null) => {
        if ($seccion.length) {
            $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
            const $msg = $seccion.find('.error-produ-msg').first();
            if ($msg.length) {
                $msg.text(mensaje).show();
            }
        }
        if ($campo && $campo.length) {
            $campo.addClass('is-invalid input-error');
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

    if ($seccion.length) {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg').hide().text('');
    }

    const idProductoActualNum = typeof idProductoActual !== 'undefined' ? Number(idProductoActual) : 0;
    const idsVistos = new Set();
    const relacionadosRecolectados = [];
    let errorDetectado = false;

    $contenedor.find('.chip-producto-relacionado').each(function () {
        if (errorDetectado) return;

        const $chip = $(this);
        const rawData = $chip.data('producto');
        const baseObj = rawData && typeof rawData === 'object'
            ? rawData
            : {
                id: $chip.attr('data-id') ?? $chip.data('id') ?? '',
                nombre: $chip.attr('data-nombre') ?? $chip.data('nombre') ?? '',
                codigo: $chip.attr('data-codigo') ?? $chip.data('codigo') ?? '',
                sku: $chip.attr('data-sku') ?? $chip.data('sku') ?? '',
                precio: $chip.attr('data-precio') ?? $chip.data('precio') ?? 0,
                imagen: $chip.attr('data-imagen') ?? $chip.data('imagen') ?? ''
            };

        const idStr = String(baseObj.id ?? '').trim();
        const idNum = Number(idStr);
        const nombre = String(baseObj.nombre ?? '').trim();
        const codigo = String(baseObj.codigo ?? '').trim();
        const sku = String(baseObj.sku ?? '').trim();
        const precioNum = Number(baseObj.precio);
        const imagen = String(baseObj.imagen ?? '').trim();

        if (!idStr && !nombre) {
            mostrarErrorRelacionados('Uno de los productos relacionados no tiene identificación válida.', $inputBuscar);
            errorDetectado = true;
            return;
        }

        if (Number.isFinite(idProductoActualNum) && idProductoActualNum > 0 && idNum === idProductoActualNum) {
            mostrarErrorRelacionados('No puedes vincular el mismo producto como relacionado.', $inputBuscar);
            errorDetectado = true;
            return;
        }

        const claveUnica = idStr || `${nombre.toLowerCase()}|${codigo.toLowerCase()}|${sku.toLowerCase()}`;
        if (idsVistos.has(claveUnica)) {
            mostrarErrorRelacionados(`El producto "${nombre || idStr}" está duplicado en relacionados.`, $inputBuscar);
            errorDetectado = true;
            return;
        }

        idsVistos.add(claveUnica);

        relacionadosRecolectados.push({
            id: Number.isFinite(idNum) && idNum > 0 ? idNum : idStr,
            nombre,
            codigo,
            sku,
            precio: Number.isFinite(precioNum) ? precioNum : 0,
            imagen
        });
    });

    if (errorDetectado) {
        return false;
    }

    if (!permitirVacio && !relacionadosRecolectados.length) {
        mostrarErrorRelacionados('Agrega al menos un producto relacionado antes de continuar.', $inputBuscar);
        return false;
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const relacionadosClonados = clonar(relacionadosRecolectados, []);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.relacionados = clonar(relacionadosClonados, []);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.relacionados = clonar(relacionadosClonados, []);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.relacionados = clonar(relacionadosClonados, []);
    }

    if (typeof _Alternar_Estado_Vacio_Relacionados === 'function') {
        _Alternar_Estado_Vacio_Relacionados();
    }

    if (typeof _Actualizar_Exclusiones_Buscador_Relacionados === 'function') {
        _Actualizar_Exclusiones_Buscador_Relacionados();
    }

    const pasoFinal = Math.max(1, Math.min(11, Number(pasoActual) || 9));

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'relacionados',
            valorSeccion: relacionadosClonados,
            pasoActual: pasoFinal
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador de relacionados con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de relacionados:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON || {})
            : { ...(window._estadoBorradorJSON || {}) };

        Guardar_Borrador_JSON_Local(
            { ...baseActual, relacionados: relacionadosClonados },
            {
                paso_actual: pasoFinal,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    if (typeof Emitir_Estado_Actualizado === 'function') {
        Emitir_Estado_Actualizado('relacionados');
    } else {
        $(document).trigger('estadoProductoActualizado', [
            { origen: 'relacionados', payload: window._estadoBorradorPayload || {} }
        ]);
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}