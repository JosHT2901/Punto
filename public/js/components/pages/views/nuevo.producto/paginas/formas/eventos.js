/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 6/7 · Eventos del Paso 7 e hidratación desde el borrador
 * Requiere: 01 a 05
 * ========================================================================== */

function _Margen_Defecto_Precios() {
    if (typeof MARGEN_GENERAL_DEFECTO !== 'undefined' && Number.isFinite(parseFloat(MARGEN_GENERAL_DEFECTO))) {
        return Math.max(0, parseFloat(MARGEN_GENERAL_DEFECTO));
    }
    if (typeof Obtener_Margen_General === 'function') {
        const m = parseFloat(Obtener_Margen_General());
        if (Number.isFinite(m) && m >= 0) return m;
    }
    return 30;
}

function _Leer_Precios_Desde_Borrador_Evento(borrador = window.borradorProducto) {
    const local = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(
            borrador?.ID ?? borrador?.id_borrador ?? null,
            borrador?.token ?? null
        )
        : null;

    let datosSrv = borrador?.datos;
    if (typeof datosSrv === 'string') {
        try {
            datosSrv = JSON.parse(datosSrv);
        } catch (_e) {
            datosSrv = {};
        }
    }

    const limpiar = (obj) =>
        typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(obj)
            : (obj && typeof obj === 'object' ? obj : {});

    const combinado = {
        ...limpiar(datosSrv),
        ...limpiar(window.datos),
        ...limpiar(window._estadoBorradorPayload),
        ...limpiar(window._estadoBorradorJSON),
        ...limpiar(local?.datos)
    };

    return combinado.precios && typeof combinado.precios === 'object'
        ? combinado.precios
        : null;
}

/**
 * Hidrata el Paso 7 desde `datos.precios` (o fuentes combinadas del borrador).
 */
function Rellenar_Datos_Precios_Borrador(preciosData = null) {
    const datosPrecios = (preciosData && typeof preciosData === 'object')
        ? preciosData
        : _Leer_Precios_Desde_Borrador_Evento();

    if (!datosPrecios || typeof datosPrecios !== 'object') return false;

    const margenDef = _Margen_Defecto_Precios();
    const margenGuardado = parseFloat(datosPrecios.margen_general);
    const margenGen = Number.isFinite(margenGuardado) && margenGuardado >= 0
        ? margenGuardado
        : margenDef;

    const hayBoton = $('#botones-margen-general [data-m]').filter(function () {
        return parseFloat($(this).attr('data-m')) === margenGen;
    }).length > 0;

    $('#venta-margen-custom').val(hayBoton ? '' : margenGen);

    const esVerdadero = typeof Es_Verdadero_Precios === 'function'
        ? Es_Verdadero_Precios
        : (v) => v === true || v === 1 || ['1', 'true'].includes(String(v).trim().toLowerCase());

    const textoDec = typeof Texto_Permitir_Decimales === 'function'
        ? Texto_Permitir_Decimales
        : (act) => (act ? 'Se pueden vender fracciones (ej. media unidad)' : 'Solo se venden unidades completas');

    // Restaura el switch "Permitir decimales" guardado en el borrador (o el antiguo `solo_enteros`, invertido).
    let permitirGuardado = null;
    if (datosPrecios.permitir_decimales !== undefined && datosPrecios.permitir_decimales !== null) {
        permitirGuardado = esVerdadero(datosPrecios.permitir_decimales);
    } else if (datosPrecios.solo_enteros !== undefined && datosPrecios.solo_enteros !== null) {
        permitirGuardado = !esVerdadero(datosPrecios.solo_enteros);
    }

    if (permitirGuardado !== null) {
        $('#precios-permitir-decimales').prop('checked', permitirGuardado);
        $('#precios-permitir-decimales-texto').text(textoDec(permitirGuardado));
    }

    if (typeof Calcular_Y_Pintar_Precios === 'function') {
        Calcular_Y_Pintar_Precios({
            margenGeneralForzado: margenGen,
            ajustesExternos: datosPrecios.presentaciones || null
        });
    }

    return true;
}

/**
 * Inicializa los eventos del Paso 7 (#form-producto-precios).
 */
function Eventos_Pagina_Precios() {
    const $seccion = $('#form-producto-precios');
    if (!$seccion.length) return;

    const limpiarErrores = ($ctx) => {
        if (!$ctx || !$ctx.length) return;
        $ctx.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $ctx.find('.error-produ-msg').hide().text('');
    };

    const emitirSiNoCascada = (origen) => {
        if (window._sincronizandoCascadaPrecios) return;
        if (typeof Emitir_Estado_Actualizado === 'function') {
            Emitir_Estado_Actualizado(origen);
        }
    };

    const aplicarMargenGeneral = (margen) => {
        limpiarErrores($seccion);
        if (typeof Calcular_Y_Pintar_Precios === 'function') {
            Calcular_Y_Pintar_Precios({ margenGeneralForzado: margen, reemplazarAjustes: true });
        }
        emitirSiNoCascada('venta');
    };

    if (typeof Calcular_Y_Pintar_Precios === 'function') {
        Calcular_Y_Pintar_Precios();
    }

    // Switch único "Permitir decimales" (no afecta el cálculo de precios, solo se guarda en el borrador)
    $(document)
        .off('change.preciosDecimales')
        .on('change.preciosDecimales', '#precios-permitir-decimales', function () {
            const activo = $(this).is(':checked');
            const textoDec = typeof Texto_Permitir_Decimales === 'function'
                ? Texto_Permitir_Decimales(activo)
                : (activo ? 'Se pueden vender fracciones (ej. media unidad)' : 'Solo se venden unidades completas');

            $('#precios-permitir-decimales-texto').text(textoDec);
            if (typeof Sincronizar_Estado_Precios === 'function') {
                Sincronizar_Estado_Precios();
            }
            emitirSiNoCascada('venta');
        });

    $seccion
        .off('click.preciosMargen', '#botones-margen-general [data-m]')
        .on('click.preciosMargen', '#botones-margen-general [data-m]', function (e) {
            e.preventDefault();
            const margen = parseFloat($(this).attr('data-m'));
            if (!Number.isFinite(margen) || margen < 0) return;
            $('#venta-margen-custom').val('');
            aplicarMargenGeneral(margen);
        });

    $seccion
        .off('input.preciosCustom change.preciosCustom', '#venta-margen-custom')
        .on('input.preciosCustom change.preciosCustom', '#venta-margen-custom', function () {
            const raw = String($(this).val() ?? '').trim();
            if (raw === '') {
                aplicarMargenGeneral(_Margen_Defecto_Precios());
                return;
            }
            const val = typeof Parsear_Numero_Precios === 'function'
                ? Parsear_Numero_Precios(raw, NaN)
                : parseFloat(raw.replace(/[^0-9.-]/g, ''));
            if (!Number.isFinite(val) || val < 0) return;
            aplicarMargenGeneral(val);
        });

    // Precio de venta / margen por tarjeta (misma lógica, distinto campo de origen)
    [['venta', 'precio'], ['margen', 'margen']].forEach(([sufijo, origen]) => {
        $seccion
            .off(`input.preciosItem${sufijo} change.preciosItem${sufijo}`, `.js-precio-${sufijo}`)
            .on(`input.preciosItem${sufijo} change.preciosItem${sufijo}`, `.js-precio-${sufijo}`, function (e) {
                const $card = $(this).closest('.js-precio-presentacion');
                limpiarErrores($card);
                if (typeof Recalcular_Tarjeta_Precio === 'function') {
                    Recalcular_Tarjeta_Precio($card, origen, e.type === 'change');
                }
                emitirSiNoCascada('venta');
            });
    });

    $seccion
        .off('input.preciosCodigo change.preciosCodigo', '.js-precio-codigo, .js-precio-habilitado')
        .on('input.preciosCodigo change.preciosCodigo', '.js-precio-codigo, .js-precio-habilitado', function () {
            const $this = $(this);
            if ($this.is('.js-precio-codigo')) {
                const upper = String($this.val() || '').toUpperCase();
                if ($this.val() !== upper) $this.val(upper);
            }
            const $tarjeta = $this.closest('.js-precio-presentacion');
            limpiarErrores($tarjeta);
            if ($this.is('.js-precio-habilitado') && typeof Aplicar_Estado_Habilitado_Tarjeta === 'function') {
                Aplicar_Estado_Habilitado_Tarjeta($tarjeta);
            }
            if (typeof Sincronizar_Estado_Precios === 'function') {
                Sincronizar_Estado_Precios();
            }
            emitirSiNoCascada('venta');
        });

    $(document)
        .off('borradorRellenado.precios')
        .on('borradorRellenado.precios', function (_e, borrador) {
            const datosPrecios = _Leer_Precios_Desde_Borrador_Evento(borrador);
            if (datosPrecios) {
                if (typeof Llenar_Precios === 'function') {
                    Llenar_Precios(borrador);
                } else {
                    Rellenar_Datos_Precios_Borrador(datosPrecios);
                }
            } else if (typeof Calcular_Y_Pintar_Precios === 'function') {
                Calcular_Y_Pintar_Precios();
            }
        });
}