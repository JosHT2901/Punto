/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 6/7 · Eventos del Paso 7 e hidratación desde el borrador
 * Requiere: 01 a 05
 * ========================================================================== */

/**
 * Hidrata el Paso 7 desde `datos.precios`.
 */
function Rellenar_Datos_Precios_Borrador(preciosData = {}) {
    if (!preciosData || typeof preciosData !== 'object') return false;

    const margenGuardado = parseFloat(preciosData.margen_general);
    const margenGen = Number.isFinite(margenGuardado) ? margenGuardado : MARGEN_GENERAL_DEFECTO;

    const hayBoton = $('#botones-margen-general [data-m]').filter(function () {
        return parseFloat($(this).attr('data-m')) === margenGen;
    }).length > 0;

    $('#venta-margen-custom').val(hayBoton ? '' : margenGen);

    // Restaura el switch "Permitir decimales" guardado en el borrador (o el antiguo `solo_enteros`, invertido).
    let permitirGuardado = null;
    if (preciosData.permitir_decimales !== undefined && preciosData.permitir_decimales !== null) {
        permitirGuardado = Es_Verdadero_Precios(preciosData.permitir_decimales);
    } else if (preciosData.solo_enteros !== undefined && preciosData.solo_enteros !== null) {
        permitirGuardado = !Es_Verdadero_Precios(preciosData.solo_enteros);
    }
    if (permitirGuardado !== null) {
        $('#precios-permitir-decimales').prop('checked', permitirGuardado);
        $('#precios-permitir-decimales-texto').text(Texto_Permitir_Decimales(permitirGuardado));
    }

    Calcular_Y_Pintar_Precios({
        margenGeneralForzado: margenGen,
        ajustesExternos: preciosData.presentaciones || null
    });

    return true;
}

/**
 * Inicializa los eventos del Paso 7 (#form-producto-precios).
 */
function Eventos_Pagina_Precios() {
    const $seccion = $('#form-producto-precios');
    if (!$seccion.length) return;

    const limpiarErrores = ($ctx) => {
        $ctx.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $ctx.find('.error-produ-msg').hide().text('');
    };

    const aplicarMargenGeneral = (margen) => {
        limpiarErrores($seccion);
        Calcular_Y_Pintar_Precios({ margenGeneralForzado: margen, reemplazarAjustes: true });
        Emitir_Estado_Actualizado('venta');
    };

    Calcular_Y_Pintar_Precios();

    // Switch único "Permitir decimales" (no afecta el cálculo de precios, solo se guarda en el borrador)
    $(document)
        .off('change.preciosDecimales')
        .on('change.preciosDecimales', '#precios-permitir-decimales', function () {
            $('#precios-permitir-decimales-texto').text(Texto_Permitir_Decimales($(this).is(':checked')));
            Sincronizar_Estado_Precios();
            Emitir_Estado_Actualizado('venta');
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
                aplicarMargenGeneral(MARGEN_GENERAL_DEFECTO);
                return;
            }
            const val = Parsear_Numero_Precios(raw, NaN);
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
                Recalcular_Tarjeta_Precio($card, origen, e.type === 'change');
                Emitir_Estado_Actualizado('venta');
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
            if ($this.is('.js-precio-habilitado')) Aplicar_Estado_Habilitado_Tarjeta($tarjeta);
            Sincronizar_Estado_Precios();
            Emitir_Estado_Actualizado('venta');
        });

    $(document)
        .off('borradorRellenado.precios')
        .on('borradorRellenado.precios', function (_e, borrador) {
            const datos = borrador?.datos || {};
            if (datos.precios) {
                Rellenar_Datos_Precios_Borrador(datos.precios);
            } else {
                Calcular_Y_Pintar_Precios();
            }
        });
}