function Validar_Y_Guardar_Atributos(opciones = {}) {
    const {
        pasoActual = 8,
        siguienteSeccionTimeline = 'form-productos-relacionados'
    } = opciones;

    const $seccion = $('#form-producto-atributos');
    const $contenedor = $('#contenedor-atributos');
    const $scope = $seccion.length ? $seccion : $contenedor;
    if (!$scope.length) return false;

    $scope.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
    $scope.find('.error-produ-msg').hide().text('');

    const alertarYMarcar = (mensaje, $campoError = null, $item = null) => {
        if ($campoError && $campoError.length) {
            $campoError.addClass('is-invalid input-error');
            const $msg = $item && $item.length
                ? $item.find('.error-produ-msg').first()
                : $campoError.closest('.atributo-item, .flex-column, .w-150').find('.error-produ-msg').first();
            if ($msg.length) {
                $msg.text(mensaje).show();
            }
            const el = $campoError.get(0);
            if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            $campoError.trigger('focus');
        }

        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(mensaje, 230, false);
        } else if (typeof MostrarMensaje === 'function') {
            MostrarMensaje(mensaje, false, false, false);
        } else {
            console.warn(mensaje);
        }
    };

    const $items = $contenedor.find('.atributo-item');
    let filaValida = true;
    const valoresCompletos = [];

    $items.each(function () {
        const $item = $(this);
        const id = $item.data('atributo-id');
        const tipo = String($item.data('tipo') || '').trim().toLowerCase();
        const etiqueta = String($item.find('label').first().text() || 'atributo').trim();
        const esConUnidad = ['peso', 'volumen', 'longitud'].includes(tipo);

        let valor = null;
        let unidad = null;
        const $campoEnfoque = $item.find('.atributo-valor').first();

        if (tipo === 'texto' || tipo === 'textarea') {
            valor = String($campoEnfoque.val() ?? '').trim();
            if (valor === '') {
                alertarYMarcar(`Completa el atributo "${etiqueta}".`, $campoEnfoque, $item);
                filaValida = false;
                return false;
            }
        } else if (tipo === 'numero') {
            const rawNum = String($campoEnfoque.val() ?? '').trim().replace(/,/g, '');
            const num = Number(rawNum);
            if (rawNum === '' || !Number.isFinite(num) || num <= 0) {
                alertarYMarcar(`Ingresa un número mayor a 0 en "${etiqueta}".`, $campoEnfoque, $item);
                filaValida = false;
                return false;
            }
            valor = num;
        } else if (esConUnidad) {
            const rawVal = String($campoEnfoque.val() ?? '').trim().replace(/,/g, '');
            const numVal = Number(rawVal);
            if (rawVal === '' || !Number.isFinite(numVal) || numVal <= 0) {
                alertarYMarcar(`Ingresa una cantidad mayor a 0 en "${etiqueta}".`, $campoEnfoque, $item);
                filaValida = false;
                return false;
            }

            const $unidadContainer = $item.find(`#contenedor-unidad-${id}`);
            unidad =
                $unidadContainer.find('input[type="hidden"], select').val() ||
                $unidadContainer.find('.custom-select-input, .selected-value').val() ||
                $unidadContainer.find('.custom-select-text, .selected-text, .dropdown-toggle, .form-select').text().trim() ||
                $item.find(`input[id^="unidad-"]`).val() ||
                null;

            if (!unidad || unidad === 'Unidad...' || unidad === '') {
                const $campoUnidad = $unidadContainer.find('input, select, button, .custom-select-text').first();
                alertarYMarcar(`Selecciona la unidad para "${etiqueta}".`, $campoUnidad.length ? $campoUnidad : $campoEnfoque, $item);
                filaValida = false;
                return false;
            }

            valor = numVal;
        } else if (tipo === 'booleano') {
            const $check = $item.find('.atributo-toggle, .atributo-valor').first();
            valor = $check.is(':checked');
            if (!valor) {
                alertarYMarcar(`Activa "${etiqueta}" para continuar.`, $check, $item);
                filaValida = false;
                return false;
            }
        } else if (tipo === 'fecha') {
            const $inpFecha = $item.find('input[id^="fecha-input-"]').first();
            valor = String($inpFecha.val() ?? '').trim();
            if (valor === '') {
                alertarYMarcar(`Selecciona una fecha en "${etiqueta}".`, $inpFecha, $item);
                filaValida = false;
                return false;
            }
        } else if (tipo === 'seleccion' || tipo === 'seleccion_multiple') {
            const opciones = [];
            $item.find('.contenedor-opciones-dinamico span').each(function () {
                const valOp = $(this).data('valor');
                if (valOp !== undefined && valOp !== null && String(valOp).trim() !== '') {
                    opciones.push(valOp);
                }
            });
            if (!opciones.length) {
                const $btnOp = $item.find('.btn-agregar-opcion-modal').first();
                alertarYMarcar(`Agrega al menos una opción en "${etiqueta}".`, $btnOp, $item);
                filaValida = false;
                return false;
            }
            valor = opciones;
        } else if (tipo === 'color') {
            const colores = [];
            $item.find('.chip-color-agregado').each(function () {
                const hex = String($(this).attr('title') || '').trim();
                if (hex !== '') {
                    colores.push(hex);
                }
            });
            if (!colores.length) {
                const $btnColor = $item.find('.btn-abrir-color-dinamico').first();
                alertarYMarcar(`Selecciona al menos un color en "${etiqueta}".`, $btnColor, $item);
                filaValida = false;
                return false;
            }
            valor = colores;
        } else {
            valor = String($campoEnfoque.val() ?? '').trim();
            if (valor === '') {
                alertarYMarcar(`Completa el atributo "${etiqueta}".`, $campoEnfoque, $item);
                filaValida = false;
                return false;
            }
        }

        valoresCompletos.push({
            id,
            etiqueta,
            tipo,
            valor,
            unidad
        });
    });

    if (!filaValida) {
        return false; // ⛔️ Detiene el avance del acordeón
    }

    const idCategoria =
        window.categoria?.seleccionada ??
        window.categoria_seleccionada ??
        window.categori_seleccionada ??
        null;

    const atributosData = {
        categoria_id: idCategoria,
        items: valoresCompletos
    };

    if (window.datos && typeof window.datos === 'object') {
        window.datos.atributos = atributosData;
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
                atributos: atributosData
            }
        };

        window.MemoriaLocal.Guardar('borrador_producto', objetoLocalBorrador, 'id');
    }

    if (typeof Guardar_Seccion_Borrador === 'function') {
        Guardar_Seccion_Borrador(
            jQuery,
            {
                atributos: atributosData
            },
            {
                pasoActual
            }
        ).then((resp) => {
            if (!resp) {
                console.warn('No se pudo guardar el borrador de atributos.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de atributos:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}