function Validacion_Informacion_Basica(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual = 2,
        siguienteSeccionTimeline = 'form-producto-imagenes'
    } = opciones;

    const $inputNombre = $('#producto-input-nombre');
    const $inputDescripcion = $('#producto-textarea-descripcion');
    const $seccion = $inputNombre.closest('form, .js-paso-producto, #form-producto-basico');

    if ($seccion.length) {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg').hide().text('');
    } else {
        $inputNombre.removeClass('is-invalid input-error');
        $inputDescripcion.removeClass('is-invalid input-error');
    }

    const notificarError = (mensaje, $campo = null) => {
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
            MostrarAlerta(mensaje, 230, false);
        } else {
            console.warn(mensaje);
        }
    };

    const nombreNormalizado = String($inputNombre.val() || '').trim().toUpperCase();
    const descripcionNormalizada = String($inputDescripcion.val() || '').trim().toUpperCase();

    if ($inputNombre.length && $inputNombre.val() !== nombreNormalizado) {
        $inputNombre.val(nombreNormalizado);
    }
    if ($inputDescripcion.length && $inputDescripcion.val() !== descripcionNormalizada) {
        $inputDescripcion.val(descripcionNormalizada);
    }

    let categoriaRaw = '';
    if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
        categoriaRaw = String(window.CustomSelect.getValue('#select-categoria') ?? '').trim();
    }
    if (!categoriaRaw) {
        categoriaRaw = String($('#select-categoria').attr('data-value') ?? $('#select-categoria').val() ?? '').trim();
    }

    let marcaRaw = '';
    if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
        marcaRaw = String(window.CustomSelect.getValue('#select-marca') ?? '').trim();
    }
    if (!marcaRaw) {
        marcaRaw = String($('#select-marca').attr('data-value') ?? $('#select-marca').val() ?? '').trim();
    }

    if (!nombreNormalizado) {
        notificarError('Ingresa el nombre del producto', $inputNombre);
        return false; // Detiene el avance del acordeón
    }

    if (categoriaRaw === '') {
        notificarError('Selecciona una categoría', $('#select-categoria .custom-select-trigger').first());
        return false; // Detiene el avance del acordeón
    }

    if (marcaRaw === '') {
        notificarError('Selecciona una marca', $('#select-marca .custom-select-trigger').first());
        return false; // Detiene el avance del acordeón
    }

    // Resuelve el ID real de categoría si CustomSelect devolvió índice o ID
    const listaCategorias = Array.isArray(window.categorias) ? window.categorias : [];
    const catEncontrada = listaCategorias.find((c, idx) =>
        String(c?.ID ?? c?.id ?? idx) === categoriaRaw || String(idx) === categoriaRaw
    );
    const rawCatId = catEncontrada?.ID ?? catEncontrada?.id ?? categoriaRaw;
    const categoriaId = /^\d+$/.test(String(rawCatId)) ? Number(rawCatId) : rawCatId;

    const listaMarcas = Array.isArray(window.marcas) ? window.marcas : [];
    const marcaEncontrada = listaMarcas.find((m) => String(m?.ID ?? m?.id ?? '') === marcaRaw);
    const rawMarcaId = marcaEncontrada?.ID ?? marcaEncontrada?.id ?? marcaRaw;
    const marcaId = /^\d+$/.test(String(rawMarcaId)) ? Number(rawMarcaId) : rawMarcaId;

    window.nombre = nombreNormalizado;
    window.descripcion = descripcionNormalizada;
    window.categoria_seleccionada = categoriaId;
    window.marca_seleccionada = marcaId;
    window.borradorProducto = {
        ...(window.borradorProducto || {}),
        nombre: nombreNormalizado
    };

    const basicosData = {
        nombre: nombreNormalizado,
        descripcion: descripcionNormalizada,
        categoria_id: categoriaId,
        marca_id: marcaId
    };

    const datosAEnviar = {
        nombre: nombreNormalizado,
        basicos: { ...basicosData }
    };

    if (window.empaqueGlobal && Array.isArray(window.empaqueGlobal.niveles)) {
        datosAEnviar.empaque = {
            unidad_base: window.empaqueGlobal.unidad_base || 'PIEZA',
            niveles: window.empaqueGlobal.niveles.map((n, idx) => ({ ...n, nivel: idx + 1 })),
            total_piezas_nivel_1: window.empaqueGlobal.total_piezas_nivel_1 ?? 0
        };
    }

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'basicos',
            valorSeccion: basicosData,
            datos: datosAEnviar,
            pasoActual,
            nombre: nombreNormalizado
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador de información básica con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de información básica:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(window._estadoBorradorJSON, {})
            : (window._estadoBorradorJSON || {});
        Guardar_Borrador_JSON_Local(
            { ...baseActual, ...datosAEnviar },
            {
                nombre: nombreNormalizado,
                paso_actual: pasoActual,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}