function Validacion_Ubicacion_Sucursales(opciones = {}) {
    const {
        pasoActual = 10,
        siguienteSeccionTimeline = 'form-producto-existencias'
    } = opciones;

    const $contenedor = $('#contenedor-ubicacion-sucursales');
    const $seccion = $('#form-producto-ubicacion-sucursales');
    const $scope = $seccion.length ? $seccion : $contenedor;

    if ($scope.length) {
        $scope.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $scope.find('.error-produ-msg').hide().text('');
    }

    const sucursalActual = typeof Obtener_Sucursal_Actual === 'function'
        ? Obtener_Sucursal_Actual()
        : {
            id: window.PreferenciasUsuario?.sucursal_default_id
                ? Number(window.PreferenciasUsuario.sucursal_default_id)
                : null,
            nombre: String(window.PreferenciasUsuario?.sucursal_nombre || '').trim()
        };

    const $cards = $contenedor.find('.js-sucursal-ubicacion-card');
    if (!$cards.length) {
        MostrarAlerta('No hay sucursales configuradas para asignar ubicación.', 250, false);
        return false;
    }

    let $cardActual = null;
    if (sucursalActual.id !== null && Number.isFinite(sucursalActual.id)) {
        $cardActual = $cards.filter(`[data-sucursal-id="${sucursalActual.id}"]`).first();
    }
    if (!$cardActual || !$cardActual.length) {
        $cardActual = $cards.filter('[data-es-actual="1"]').first();
    }
    if (!$cardActual || !$cardActual.length) {
        $cardActual = $cards.first();
    }

    const nombreActual = String(
        $cardActual.find('.js-sucursal-nombre').text().trim() ||
        sucursalActual.nombre ||
        'la sucursal actual'
    );

    const $inputActual = $cardActual.find('.js-sucursal-ubicacion');
    const ubicacionActual = String($inputActual.val() || '').trim().toUpperCase();

    if (!ubicacionActual) {
        $inputActual.addClass('is-invalid input-error').trigger('focus');
        MostrarAlerta(`Ingresa la ubicación física para la sucursal actual (${nombreActual}).`, 250, false);
        return false;
    }

    const ubicacionesData = {};
    const ubicacionesLista = [];

    $cards.each(function () {
        const $card = $(this);
        const sid = String($card.attr('data-sucursal-id') ?? $card.data('sucursal-id') ?? '').trim();
        if (!sid) return;

        const esActual = String($card.attr('data-es-actual') ?? '') === '1';
        const snombre = String($card.find('.js-sucursal-nombre').text() || '').trim();
        const $control = $card.find('.js-sucursal-activa');
        const activa = esActual
            ? true
            : ($control.is(':checkbox') ? $control.is(':checked') : Number($control.val() || 0) === 1);
        const rawUb = String($card.find('.js-sucursal-ubicacion').val() || '').trim().toUpperCase();
        const ubicacion = activa ? rawUb : '';

        ubicacionesData[sid] = {
            sucursal_id: Number(sid) || sid,
            nombre: snombre,
            activa: activa ? 1 : 0,
            ubicacion
        };

        if (activa) {
            ubicacionesLista.push({
                sucursal_id: Number(sid) || sid,
                nombre: snombre,
                activa: 1,
                ubicacion
            });
        }
    });

    if (window._estadoBorradorPayload && typeof window._estadoBorradorPayload === 'object') {
        window._estadoBorradorPayload.sucursales = ubicacionesData;
        window._estadoBorradorPayload.ubicacion_sucursales = ubicacionesLista;
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.sucursales = ubicacionesData;
        window.datos.ubicacion_sucursales = ubicacionesLista;
    }

    if (window.MemoriaLocal && typeof window.MemoriaLocal.Guardar === 'function') {
        const productoIdActual = window.borradorProducto?.producto_id ?? null;
        const idBorrador = String(
            productoIdActual ??
            window.borradorProducto?.id ??
            window._idBorradorLocal ??
            'borrador_actual'
        );
        window._idBorradorLocal = idBorrador;

        const registroPrevio = typeof window.MemoriaLocal.ObtenerPorId === 'function'
            ? (window.MemoriaLocal.ObtenerPorId('borrador_producto', idBorrador) || {})
            : {};

        const objetoLocalBorrador = {
            ...registroPrevio,
            id: idBorrador,
            producto_id: registroPrevio.producto_id ?? productoIdActual,
            pasoActual,
            datos: {
                ...(registroPrevio.datos && typeof registroPrevio.datos === 'object' ? registroPrevio.datos : {}),
                sucursales: ubicacionesData,
                ubicacion_sucursales: ubicacionesLista
            }
        };

        window.MemoriaLocal.Guardar('borrador_producto', objetoLocalBorrador, 'id');
    }

    if (typeof Guardar_Seccion_Borrador === 'function') {
        Guardar_Seccion_Borrador(
            jQuery,
            {
                sucursales: ubicacionesData,
                ubicacion_sucursales: ubicacionesLista
            },
            {
                pasoActual
            }
        ).then((resp) => {
            if (!resp) {
                console.warn('No se pudo guardar el borrador de ubicación en sucursales.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de ubicación en sucursales:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}
