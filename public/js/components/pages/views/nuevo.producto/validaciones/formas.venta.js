/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 8/8 · Validación y guardado al avanzar al Paso 8
 * Requiere: 01 a 07
 * Dependencias externas: MostrarAlerta, Guardar_Seccion_Borrador (opcional),
 *                        ActualizarTimelineActivo (opcional)
 * ========================================================================== */

/**
 * Empaque normalizado para guardar junto con los precios.
 * Fuente: window.empaqueGlobal > _estadoBorradorPayload.empaque > datos.empaque.
 * Devuelve null si no hay un empaque válido (así no se pisa el guardado existente).
 */
function Obtener_Empaque_Normalizado_Precios() {
    const fuente = [
        window.empaqueGlobal,
        window._estadoBorradorPayload?.empaque,
        window.datos?.empaque
    ].find((e) => e && typeof e === 'object' && Array.isArray(e.niveles));

    if (!fuente) return null;

    return {
        unidad_base: fuente.unidad_base || 'PIEZA',
        niveles: fuente.niveles.map((n, idx) => ({ ...n, nivel: idx + 1 })),
        total_piezas_nivel_1: fuente.total_piezas_nivel_1 ?? 0
    };
}

function Validacion_Precios() {
    const MARGEN_MAXIMO = 1000;                 // tope de cordura para el margen %
    const BLOQUEAR_GANANCIA_NEGATIVA = true;    // false = permite vender con pérdida
    const TOLERANCIA_GANANCIA = 0.005;          // evita falsos negativos por redondeo (medio centavo)

    const $seccion = $('#form-producto-precios');
    const $tarjetas = $('#contenedor-precios-presentaciones .js-precio-presentacion');

    // Marca el error en la tarjeta (mensaje + borde) y hace scroll hacia ella
    const marcarError = ($card, $input, mensaje) => {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg').hide().text('');
        if ($input && $input.length) $input.addClass('input-error is-invalid');
        $card.find('.error-produ-msg').text(mensaje).show();
        if ($card[0] && typeof $card[0].scrollIntoView === 'function') {
            $card[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if ($input && $input.length) $input.focus();
        MostrarAlerta(mensaje, 230, false);
    };

    if (!$tarjetas.length) {
        MostrarAlerta('No hay presentaciones para fijar precios. Revisa el empaque y los costos', 230, false);
        return false; // Detiene el avance del acordeón
    }

    // Garantiza que el estado refleje exactamente lo que hay en pantalla
    const estadoPrecios = Sincronizar_Estado_Precios();
    const presentaciones = estadoPrecios?.presentaciones || {};

    const codigoGeneral = Obtener_Codigo_General_Producto();
    if (!codigoGeneral) {
        MostrarAlerta('Falta el código general del producto (Paso 1)', 230, false);
        return false; // Detiene el avance del acordeón
    }

    let habilitadas = 0;
    let error = null;
    const codigosPropios = new Map(); // codigo -> nombre de la presentación que lo usa

    $tarjetas.each(function () {
        const $card = $(this);
        const clave = String($card.attr('data-presentacion') || '').trim();
        const p = presentaciones[clave];
        if (!p) return;

        const nombre = p.nombre || clave;
        const $venta = $card.find('.js-precio-venta');
        const $margen = $card.find('.js-precio-margen');
        const $codigo = $card.find('.js-precio-codigo');

        // Un código propio no puede repetirse (ni coincidir con el general),
        // aunque la presentación esté deshabilitada
        if (p.codigo_personalizado) {
            if (p.codigo_personalizado === codigoGeneral) {
                error = { $card, $input: $codigo, msg: `El código de ${nombre} no puede ser igual al código general` };
                return false;
            }
            if (codigosPropios.has(p.codigo_personalizado)) {
                error = { $card, $input: $codigo, msg: `El código ${p.codigo_personalizado} se repite en ${codigosPropios.get(p.codigo_personalizado)} y ${nombre}` };
                return false;
            }
            codigosPropios.set(p.codigo_personalizado, nombre);
        }

        if (!p.habilitado) return; // las deshabilitadas no se validan más
        habilitadas++;

        if (!p.codigo) {
            error = { $card, $input: $codigo, msg: `Ingresa un código para ${nombre}` };
            return false;
        }
        if (!(p.precio_final > 0)) {
            error = { $card, $input: $venta, msg: `Ingresa un precio de venta mayor a 0 para ${nombre}` };
            return false;
        }
        if (!Number.isFinite(p.margen_pct) || p.margen_pct < 0 || p.margen_pct > MARGEN_MAXIMO) {
            error = { $card, $input: $margen, msg: `El margen de ${nombre} no es válido` };
            return false;
        }
        if (BLOQUEAR_GANANCIA_NEGATIVA && p.ganancia < -TOLERANCIA_GANANCIA) {
            error = { $card, $input: $venta, msg: `${nombre} se vende con pérdida. Sube el precio o el margen` };
            return false;
        }
    });

    if (error) {
        marcarError(error.$card, error.$input, error.msg);
        return false; // Detiene el avance del acordeón
    }

    if (habilitadas === 0) {
        MostrarAlerta('Habilita al menos una presentación para la venta', 230, false);
        return false; // Detiene el avance del acordeón
    }

    const preciosData = {
        ...estadoPrecios,
        presentaciones: Object.fromEntries(
            Object.entries(presentaciones).map(([k, val]) => [
                k,
                val && typeof val === 'object' ? { ...val } : val
            ])
        )
    };

    const empaque = Obtener_Empaque_Normalizado_Precios();

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.precios = preciosData;
    if (empaque) window._estadoBorradorPayload.empaque = empaque;

    if (window.datos && typeof window.datos === 'object') {
        window.datos.precios = preciosData;
    }

    if (typeof Guardar_Seccion_Borrador === 'function') {
        const datosAEnviar = { precios: preciosData };
        const opcionesGuardado = { pasoActual: 8 };

        // Solo se reemplaza el empaque guardado si realmente se envía uno;
        // de lo contrario se podría borrar el existente.
        if (empaque) {
            datosAEnviar.empaque = empaque;
            opcionesGuardado.reemplazarEmpaque = true;
            opcionesGuardado.reemplazarNiveles = true;
        }

        Guardar_Seccion_Borrador(jQuery, datosAEnviar, opcionesGuardado)
            .then((resp) => {
                if (!resp) console.warn('No se pudo guardar el borrador de precios.');
            })
            .catch((err) => {
                console.error('Error al guardar borrador de precios:', err);
            });
    }

    if (typeof ActualizarTimelineActivo === 'function') {
        ActualizarTimelineActivo('form-producto-atributos'); // ← cambia por el id real del Paso 8
    }

    return true;
}