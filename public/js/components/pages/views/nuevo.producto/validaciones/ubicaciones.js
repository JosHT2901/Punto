function Validacion_Ubicacion_Sucursales(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual = 10,
        siguienteSeccionTimeline = 'form-producto-existencias',
        requerirUbicacionEnActivas = true
    } = opciones || {};

    const $seccion = $('#form-producto-ubicacion-sucursales');
    const $contenedor = $('#contenedor-ubicacion-sucursales');

    const mostrarErrorUbicacion = (mensaje, $campo = null, $card = null) => {
        if ($seccion.length) {
            $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
            const $msg = $seccion.find('.error-produ-msg').first();
            if ($msg.length) {
                $msg.text(mensaje).show();
            }
        }
        if ($card && $card.length) {
            $card.css('border-color', 'var(--danger-500, #dc2626)');
        }
        if ($campo && $campo.length) {
            $campo.prop('disabled', false).addClass('is-invalid input-error');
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

    const $cards = $contenedor.length ? $contenedor.find('.js-sucursal-ubicacion-card') : $();
    if (!$cards.length) {
        mostrarErrorUbicacion('No se encontraron sucursales configuradas para asignar ubicación.');
        return false;
    }

    const sucursalesRecolectadas = [];
    let algunaActiva = false;
    let errorDetectado = false;

    $cards.each(function () {
        if (errorDetectado) return;

        const $card = $(this);
        const sidRaw = String($card.attr('data-sucursal-id') ?? $card.data('sucursal-id') ?? '').trim();
        if (!sidRaw) return;

        const esActual = $card.attr('data-es-actual') === '1';
        const $check = $card.find('.js-sucursal-activa').first();
        const activa = esActual
            ? true
            : ($check.is(':checkbox') ? Boolean($check.is(':checked')) : Boolean(Number($check.val()) === 1));

        const nombre = String(
            $card.find('.js-sucursal-nombre').first().text() ||
            $card.attr('data-sucursal-nombre') ||
            `Sucursal ${sidRaw}`
        ).trim();

        const $inputUbic = $card.find('.js-sucursal-ubicacion').first();
        const ubicacionLimpia = activa
            ? String($inputUbic.val() ?? '').trim().toUpperCase()
            : '';

        if (activa) {
            algunaActiva = true;
            if ($inputUbic.length) {
                $inputUbic.val(ubicacionLimpia);
            }

            if (requerirUbicacionEnActivas && !ubicacionLimpia) {
                mostrarErrorUbicacion(
                    `Ingresa la ubicación física para "${nombre}".`,
                    $inputUbic,
                    $card
                );
                errorDetectado = true;
                return;
            }
        }

        const idNum = Number(sidRaw);

        sucursalesRecolectadas.push({
            sucursal_id: Number.isFinite(idNum) && idNum > 0 ? idNum : sidRaw,
            nombre,
            activa,
            ubicacion: ubicacionLimpia,
            es_actual: esActual
        });
    });

    if (errorDetectado) {
        return false;
    }

    if (!algunaActiva) {
        mostrarErrorUbicacion('Activa al menos una sucursal para continuar.');
        return false;
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const ubicacionClonada = clonar(sucursalesRecolectadas, []);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.ubicacion_sucursales = clonar(ubicacionClonada, []);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.ubicacion_sucursales = clonar(ubicacionClonada, []);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.ubicacion_sucursales = clonar(ubicacionClonada, []);
    }

    const pasoFinal = Math.max(1, Math.min(11, Number(pasoActual) || 10));

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'ubicacion_sucursales',
            valorSeccion: ubicacionClonada,
            pasoActual: pasoFinal
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar la ubicación en sucursales con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de ubicación en sucursales:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON || {})
            : { ...(window._estadoBorradorJSON || {}) };

        Guardar_Borrador_JSON_Local(
            { ...baseActual, ubicacion_sucursales: ubicacionClonada },
            {
                paso_actual: pasoFinal,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    if (typeof Emitir_Estado_Actualizado === 'function') {
        Emitir_Estado_Actualizado('ubicacion_sucursales');
    } else {
        $(document).trigger('estadoProductoActualizado', [
            { origen: 'ubicacion_sucursales', payload: window._estadoBorradorPayload || {} }
        ]);
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}
