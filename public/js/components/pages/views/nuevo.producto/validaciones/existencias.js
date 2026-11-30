/**
 * Valida uno por uno los campos del Paso 10 (#form-producto-existencias);
 * si todo está bien, sincroniza existencias y manda a llamar Guardar_Producto_Frontend
 * dejando el paso en 10 y sin avanzar al siguiente paso.
 * Regresa `true` si es válido y se guardó, o `false` si hay error.
 */
async function Validar_Y_Guardar_Existencias(opciones = {}) {
    const {
        avanzarPaso = false,
        pasoDestino = 10,
        silencioso = false,
        guardarProducto = true,
        archivos = null,
        onProgress = null
    } = opciones;

    const $contenedor = $('#contenedor-existencias-sucursales');
    const $seccion = $contenedor.closest('#form-producto-existencias, .wizard-card, section, form, .js-acordeon-container');
    const $scope = $seccion.length ? $seccion : $contenedor;

    if (!$contenedor.length) return false;

    $scope.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
    $scope.find('.error-produ-msg').hide().text('');

    const alertarYMarcar = (mensaje, $campoError = null, $card = null) => {
        if ($campoError && $campoError.length) {
            $campoError.addClass('is-invalid input-error');
            const $msg = ($card && $card.length)
                ? $card.find('.error-produ-msg').first()
                : $campoError.closest('.js-sucursal-existencia-card, .flex-column, .w-150').find('.error-produ-msg').first();

            if ($msg.length) {
                $msg.text(mensaje).show();
            }

            const el = $campoError.get(0);
            if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            $campoError.trigger('focus');
        }

        if (!silencioso) {
            if (typeof MostrarAlerta === 'function') {
                MostrarAlerta(mensaje, 'error');
            } else if (typeof MostrarMensaje === 'function') {
                MostrarMensaje(mensaje, false, false, false);
            } else {
                console.warn(mensaje);
            }
        }
    };

    const $tarjetas = $contenedor.find('.js-sucursal-existencia-card');
    if (!$tarjetas.length) {
        alertarYMarcar('No hay sucursales cargadas para capturar existencias iniciales.', $contenedor);
        return false;
    }

    const obtenerMapaFactores = () => {
        const empaque = window._estadoBorradorPayload?.empaque || {};
        const niveles = Array.isArray(empaque.niveles) ? empaque.niveles : [];
        const mapa = new Map([['pieza', 1]]);

        let acumulado = 1;
        niveles
            .slice()
            .sort((a, b) => Number(a?.nivel ?? 0) - Number(b?.nivel ?? 0))
            .forEach((niv, idx) => {
                const nombreNivel = String(niv?.nombre || `NIVEL ${idx + 1}`).trim().toUpperCase();
                const qtyNivel = Math.max(1, Number(niv?.cantidad) || 1);
                const piezasTotal = Number(niv?.piezas_total);

                const factor = Number.isFinite(piezasTotal) && piezasTotal > 0
                    ? piezasTotal
                    : (acumulado * qtyNivel);

                acumulado = factor;
                const clave = nombreNivel.toLowerCase().replace(/\s+/g, '_');
                if (clave) {
                    mapa.set(clave, factor);
                }
            });

        return mapa;
    };

    const mapaFactores = obtenerMapaFactores();
    const existenciasPorId = {};
    const listaExistencias = [];
    let totalGeneralBase = 0;
    let errorValidacion = false;

    $tarjetas.each(function () {
        if (errorValidacion) return;

        const $card = $(this);
        const sid = String($card.data('sucursal-id') ?? '').trim();
        const nombreSucursal = String($card.find('.js-sucursal-nombre').first().text() || '').trim();
        const $inpCant = $card.find('.js-sucursal-existencia').first();
        const rawStr = String($inpCant.val() ?? '').trim().replace(/,/g, '');

        if (rawStr === '' || rawStr === '.') {
            errorValidacion = true;
            alertarYMarcar(
                `Captura una existencia válida (0 o mayor) para ${nombreSucursal || `sucursal ${sid}`}.`,
                $inpCant,
                $card
            );
            return;
        }

        const cantidadNum = parseFloat(rawStr);
        if (!Number.isFinite(cantidadNum) || cantidadNum < 0) {
            errorValidacion = true;
            alertarYMarcar(
                `La existencia inicial en ${nombreSucursal || `sucursal ${sid}`} no puede ser negativa.`,
                $inpCant,
                $card
            );
            return;
        }

        const presHidden = String($card.find('.js-sucursal-presentacion-valor').first().val() || '').trim();
        const presSelect = String($card.find('select.js-sucursal-presentacion').first().val() || '').trim();
        const presentacion = presHidden || presSelect || 'pieza';

        const factor = mapaFactores.get(presentacion) ?? 1;
        const existenciaBase = Math.round(cantidadNum * factor * 10000) / 10000;

        $card.find('.js-sucursal-presentacion-valor').val(presentacion);
        $card.find('.js-sucursal-existencia-base').val(existenciaBase);
        $card.find('.js-sucursal-total-base').text(`${existenciaBase.toLocaleString('es-MX')} pzas`);

        totalGeneralBase += existenciaBase;

        if (sid) {
            const itemExistencia = {
                id: Number.isFinite(Number(sid)) ? Number(sid) : sid,
                sucursal_id: Number.isFinite(Number(sid)) ? Number(sid) : sid,
                nombre: nombreSucursal,
                existencia_inicial: cantidadNum,
                presentacion_existencia: presentacion,
                factor_conversion: factor,
                existencia_base: existenciaBase
            };
            existenciasPorId[sid] = itemExistencia;
            listaExistencias.push(itemExistencia);
        }
    });

    if (errorValidacion) {
        return false;
    }

    const totalRedondeado = Math.round(totalGeneralBase * 10000) / 10000;

    const estadoExistencias = {
        por_id: existenciasPorId,
        ...existenciasPorId,
        items: listaExistencias,
        total_existencia_base: totalRedondeado
    };

    // Mantiene el paso en 10 sin avanzar automáticamente
    const pasoAGuardar = avanzarPaso ? Number(pasoDestino || 10) : 10;

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.existencias = estadoExistencias;
    window._estadoBorradorPayload.paso_actual = pasoAGuardar;

    if (window.borradorProducto && typeof window.borradorProducto === 'object') {
        window.borradorProducto.paso_actual = pasoAGuardar;
    }

    $(document).trigger('existenciasGuardadas', [estadoExistencias]);

    if (guardarProducto && typeof Guardar_Producto_Frontend === 'function') {
        const resultadoGuardado = await Guardar_Producto_Frontend(
            { existencias: estadoExistencias },
            {
                archivos,
                onProgress
            }
        );

        return Boolean(resultadoGuardado);
    }

    return true;
}