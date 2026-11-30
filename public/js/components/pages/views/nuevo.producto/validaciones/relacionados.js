function Validacion_Productos_Relacionados(opciones = {}) {
    const {
        pasoActual = 9,
        siguienteSeccionTimeline = 'form-producto-ubicacion'
    } = opciones;

    const $seccion = $('#form-productos-relacionados');
    const $contenedor = $('#contenedor-productos-relacionados');
    const $scope = $seccion.length ? $seccion : $contenedor;

    if ($scope.length) {
        $scope.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $scope.find('.error-produ-msg').hide().text('');
    }

    const tiposValidos = ['complemento', 'accesorio', 'sustituto', 'similar'];
    const idActual = Number(
        window.borradorProducto?.producto_id ??
        window.borradorProducto?.ID ??
        window.productoEditandoId ??
        0
    );

    let relacionadosNormalizados = [];

    // Obtiene los productos relacionados si existen, sin bloquear si está vacío
    const instanciaBuscador =
        window.BuscadorProductosService && typeof window.BuscadorProductosService.obtener === 'function'
            ? window.BuscadorProductosService.obtener('#input-buscar-producto-relacionado')
            : null;

    if (instanciaBuscador && typeof instanciaBuscador.getVinculados === 'function') {
        relacionadosNormalizados = instanciaBuscador.getVinculados();
    } else if ($contenedor.length && $contenedor.find('.js-item-relacionado').length) {
        $contenedor.find('.js-item-relacionado').each(function (idx) {
            const $fila = $(this);
            const idRel = Number($fila.attr('data-id') ?? $fila.data('id') ?? 0);
            if (!Number.isFinite(idRel) || idRel <= 0) return;
            if (idActual > 0 && idRel === idActual) return;

            const tipoRaw = String($fila.find('.js-tipo-relacion').val() || 'complemento').trim().toLowerCase();
            const tipoRelacion = tiposValidos.includes(tipoRaw) ? tipoRaw : 'complemento';

            relacionadosNormalizados.push({
                producto_relacionado_id: idRel,
                tipo_relacion: tipoRelacion,
                orden: idx,
                habilitado: 1
            });
        });
    } else {
        const respaldo =
            window._estadoBorradorPayload?.productos_relacionados ??
            window.datos?.productos_relacionados ??
            [];

        if (Array.isArray(respaldo)) {
            relacionadosNormalizados = respaldo
                .map((item, idx) => {
                    const idRel = Number(item?.producto_relacionado_id ?? item?.id ?? item?.ID ?? 0);
                    if (!Number.isFinite(idRel) || idRel <= 0) return null;
                    if (idActual > 0 && idRel === idActual) return null;

                    const tipoRaw = String(item?.tipo_relacion || 'complemento').trim().toLowerCase();
                    return {
                        producto_relacionado_id: idRel,
                        tipo_relacion: tiposValidos.includes(tipoRaw) ? tipoRaw : 'complemento',
                        orden: Number.isFinite(Number(item?.orden)) ? Number(item.orden) : idx,
                        habilitado: item?.habilitado === 0 ? 0 : 1
                    };
                })
                .filter(Boolean);
        }
    }

    // Elimina duplicados preservando el primer orden y reindexando
    const vistos = new Set();
    const relacionadosData = [];
    relacionadosNormalizados.forEach((item) => {
        const idRel = Number(item.producto_relacionado_id ?? item.id ?? 0);
        if (!Number.isFinite(idRel) || idRel <= 0 || vistos.has(idRel)) return;
        if (idActual > 0 && idRel === idActual) return;
        vistos.add(idRel);

        const tipoRaw = String(item.tipo_relacion || 'complemento').trim().toLowerCase();
        relacionadosData.push({
            producto_relacionado_id: idRel,
            tipo_relacion: tiposValidos.includes(tipoRaw) ? tipoRaw : 'complemento',
            orden: relacionadosData.length,
            habilitado: 1
        });
    });

    if (window.datos && typeof window.datos === 'object') {
        window.datos.productos_relacionados = relacionadosData;
    }

    // Guardar en objeto local dentro de window.MemoriaLocal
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
                productos_relacionados: relacionadosData
            }
        };

        window.MemoriaLocal.Guardar('borrador_producto', objetoLocalBorrador, 'id');
    }

    if (typeof Guardar_Seccion_Borrador === 'function') {
        Guardar_Seccion_Borrador(
            jQuery,
            {
                productos_relacionados: relacionadosData
            },
            {
                pasoActual
            }
        ).then((resp) => {
            if (!resp) {
                console.warn('No se pudo guardar el borrador de productos relacionados.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de productos relacionados:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}
