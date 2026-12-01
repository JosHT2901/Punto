window.empaqueGlobal = window.empaqueGlobal || {
    unidad_base: 'PIEZA',
    niveles: [],
    total_piezas_nivel_1: 0
};

/**
 * Gestiona la jerarquía de empaques en el Paso 4 (#form-producto-empaque):
 * - Calcula de abajo hacia arriba cuántas unidades base contiene cada nivel.
 * - Actualiza etiquetas ("contiene X [SIGUIENTE_NIVEL]"), badges, nombres e índices.
 * - Permite agregar o eliminar niveles (hasta un máximo de 3).
 * - Actualiza window.empaqueGlobal, window._estadoBorradorJSON.empaque, window._estadoBorradorPayload.empaque y dispara la cascada.
 */
function Eventos_Pagina_Empaque() {
    const $seccion = $('#form-producto-empaque');
    const $contenedor = $('#contenedor-niveles-empaque');
    const $btnAgregar = $('#btn-agregar-nivel-empaque');
    const $resumen = $('#resumen-equivalencia-empaque');
    const $pendientes = $('#empaque-pendientes');
    const $unidadBaseInput = $('#empaque-unidad-base');
    const plantillaHtml = $('#plantilla-nivel-empaque').html() || '';

    if (!$seccion.length || !$contenedor.length) return;

    const MAX_NIVELES = 3;

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { locale: 'es-MX' };

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const escapar = (txt) =>
        typeof Escapar_HTML_Precios === 'function'
            ? Escapar_HTML_Precios(txt)
            : typeof Escapar_HTML_Fiscal === 'function'
                ? Escapar_HTML_Fiscal(txt)
                : String(txt ?? '')
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#39;');

    const pluralizarSimple = (texto, cantidad) => {
        const limp = String(texto || '').trim().toUpperCase();
        if (!limp) return cantidad === 1 ? 'UNIDAD' : 'UNIDADES';
        if (cantidad === 1) return limp;
        if (/(S|X|Z)$/.test(limp)) return limp;
        if (/(R|L|N|D)$/.test(limp)) return `${limp}ES`;
        return `${limp}S`;
    };

    const notificarCascadaEmpaque = (estadoEmpaque) => {
        if (typeof _sincronizandoCascadaPrecios !== 'undefined' && _sincronizandoCascadaPrecios) {
            return;
        }
        if (typeof Sincronizar_Cascada_Empaque_Costos_Precios === 'function') {
            Sincronizar_Cascada_Empaque_Costos_Precios({
                origen: 'empaque',
                recalcularCostos: true,
                recalcularPrecios: true
            });
        } else {
            if (typeof Calcular_Y_Pintar_Costos === 'function') {
                Calcular_Y_Pintar_Costos(estadoEmpaque);
            }
            if (typeof Calcular_Y_Pintar_Precios === 'function') {
                Calcular_Y_Pintar_Precios();
            }
        }
    };

    const obtenerDatosEmpaque = (opciones = {}) => {
        const { dispararCascada = true } = opciones;
        const unidadBase = String($unidadBaseInput.val() || 'PIEZA').trim().toUpperCase() || 'PIEZA';
        const $filas = $contenedor.find('.js-nivel-empaque');
        const totalFilas = $filas.length;

        // 1. Leer valores crudos de cada fila
        const filasRaw = [];
        $filas.each(function (idx) {
            const $fila = $(this);
            const nombre = String($fila.find('.js-emp-nombre').val() || '').trim().toUpperCase();
            const qtyTexto = String($fila.find('.js-emp-qty').val() || '').replace(/,/g, '').trim();
            const cantidadRaw = parseInt(qtyTexto, 10);
            const cantidad = Number.isFinite(cantidadRaw) && cantidadRaw > 0 ? cantidadRaw : 0;

            filasRaw.push({
                idx,
                $fila,
                nombre,
                cantidad,
                piezasTotal: 0,
                unidadSiguienteNombre: '',
                unidadSiguienteTexto: ''
            });
        });

        // 2. Calcular de derecha a izquierda (del último nivel hacia el nivel 1)
        let multiplicadorAcumulado = 1;
        for (let i = totalFilas - 1; i >= 0; i--) {
            const item = filasRaw[i];
            const siguienteItem = i + 1 < totalFilas ? filasRaw[i + 1] : null;

            const nombreSiguiente = siguienteItem
                ? (siguienteItem.nombre || `NIVEL ${i + 2}`)
                : unidadBase;

            item.unidadSiguienteNombre = nombreSiguiente;
            item.unidadSiguienteTexto = pluralizarSimple(nombreSiguiente, item.cantidad || 2);

            if (item.cantidad > 0) {
                item.piezasTotal = item.cantidad * multiplicadorAcumulado;
                multiplicadorAcumulado = item.piezasTotal;
            } else {
                item.piezasTotal = 0;
            }
        }

        // 3. Pintar valores calculados en cada fila y reindexar atributos
        const errores = [];
        const nivelesFormateados = filasRaw.map((item, idx) => {
            const numeroNivel = idx + 1;
            const $fila = item.$fila;

            $fila.attr('data-nivel', numeroNivel);
            $fila.find('.js-nivel-badge span').text(numeroNivel);

            $fila.find('.js-emp-nombre')
                .attr('name', `empaque[niveles][${idx}][nombre]`)
                .attr('aria-label', `Nombre del nivel de empaque ${numeroNivel}`);

            $fila.find('.js-emp-qty')
                .attr('name', `empaque[niveles][${idx}][cantidad]`)
                .attr('aria-label', `Cantidad contenida en el nivel ${numeroNivel}`);

            $fila.find('.js-emp-piezas-total')
                .attr('name', `empaque[niveles][${idx}][piezas_total]`)
                .val(item.piezasTotal > 0 ? item.piezasTotal : '');

            $fila.find('.js-eliminar-nivel')
                .attr('aria-label', `Quitar nivel de empaque ${numeroNivel}`);

            $fila.find('.js-emp-unidad-siguiente span').text(item.unidadSiguienteTexto);

            const unidadBasePlural = pluralizarSimple(unidadBase, item.piezasTotal).toLowerCase();
            if (item.piezasTotal > 0) {
                $fila.find('.js-emp-total-base').text(
                    `= ${item.piezasTotal.toLocaleString(cfgMoneda.locale)} ${unidadBasePlural}`
                );
            } else {
                $fila.find('.js-emp-total-base').text('= 0');
            }

            if (!item.nombre) {
                errores.push(`Falta el nombre del nivel ${numeroNivel}.`);
            }
            if (!item.cantidad || item.cantidad < 2) {
                errores.push(`La cantidad del nivel ${numeroNivel} (${item.nombre || `Nivel ${numeroNivel}`}) debe ser mayor o igual a 2.`);
            }

            return {
                nivel: numeroNivel,
                nombre: item.nombre,
                cantidad: item.cantidad,
                unidad_siguiente: item.unidadSiguienteNombre,
                piezas_total: item.piezasTotal
            };
        });

        // 4. Actualizar lista de pendientes/errores si hay datos incompletos
        if ($pendientes.length) {
            if (errores.length) {
                $pendientes
                    .html(errores.map((err) => `<li>${escapar(err)}</li>`).join(''))
                    .show();
            } else {
                $pendientes.empty().hide();
            }
        }

        // 5. Actualizar resumen visual de equivalencias
        if ($resumen.length) {
            const partesResumen = [];
            nivelesFormateados.forEach((niv) => {
                if (niv.nombre && niv.piezas_total > 0) {
                    const baseLabel = pluralizarSimple(unidadBase, niv.piezas_total).toLowerCase();
                    partesResumen.push(
                        `<span class="inline-flex items-center gap-1"><strong>1 ${escapar(niv.nombre)}</strong> = ${niv.piezas_total.toLocaleString(cfgMoneda.locale)} ${escapar(baseLabel)}</span>`
                    );
                }
            });

            partesResumen.push(
                `<span class="inline-flex items-center gap-1"><strong>1 ${escapar(unidadBase)}</strong> = 1 ${escapar(unidadBase.toLowerCase())}</span>`
            );

            $resumen.html(partesResumen.join('<span aria-hidden="true">·</span>'));
        }

        // 6. Controlar disponibilidad del botón agregar nivel
        if ($btnAgregar.length) {
            $btnAgregar.prop('disabled', totalFilas >= MAX_NIVELES);
        }

        const estadoEmpaque = {
            unidad_base: unidadBase,
            niveles: nivelesFormateados.map((n) => ({ ...n })),
            total_piezas_nivel_1: nivelesFormateados[0]?.piezas_total ?? 0
        };

        window.empaqueGlobal = clonar(estadoEmpaque, estadoEmpaque);

        if (window.datos && typeof window.datos === 'object') {
            window.datos.empaque = clonar(estadoEmpaque, estadoEmpaque);
        }

        window._estadoBorradorPayload = window._estadoBorradorPayload || {};
        window._estadoBorradorPayload.empaque = clonar(estadoEmpaque, estadoEmpaque);

        if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
            window._estadoBorradorJSON.empaque = clonar(estadoEmpaque, estadoEmpaque);
        }

        if (dispararCascada) {
            notificarCascadaEmpaque(estadoEmpaque);
        }

        return estadoEmpaque;
    };

    // Eventos en unidad base, nombres y cantidades
    $seccion
        .off('input.empaque change.empaque', '#empaque-unidad-base, .js-emp-nombre, .js-emp-qty')
        .on('input.empaque change.empaque', '#empaque-unidad-base, .js-emp-nombre, .js-emp-qty', function () {
            if ($(this).hasClass('input-mayus') && typeof this.value === 'string') {
                const upper = this.value.toUpperCase();
                if (this.value !== upper) {
                    this.value = upper;
                }
            }
            obtenerDatosEmpaque({ dispararCascada: true });
        });

    // Agregar nuevo nivel de empaque
    $seccion
        .off('click.empaque', '#btn-agregar-nivel-empaque')
        .on('click.empaque', '#btn-agregar-nivel-empaque', function () {
            const totalActual = $contenedor.find('.js-nivel-empaque').length;
            if (totalActual >= MAX_NIVELES || !plantillaHtml) return;

            const siguienteIdx = totalActual;
            const siguienteNum = totalActual + 1;

            const nuevoHtml = plantillaHtml
                .replace(/__N__/g, String(siguienteNum))
                .replace(/__I__/g, String(siguienteIdx));

            $contenedor.append(nuevoHtml);
            obtenerDatosEmpaque({ dispararCascada: true });
        });

    // Eliminar nivel de empaque y actualizar variable global + cascada
    $seccion
        .off('click.empaque', '.js-eliminar-nivel')
        .on('click.empaque', '.js-eliminar-nivel', function () {
            const $filas = $contenedor.find('.js-nivel-empaque');
            if ($filas.length <= 1) {
                if (typeof MostrarAlerta === 'function') {
                    MostrarAlerta('Debe conservarse al menos un nivel de empaque.', 250, false);
                }
                return;
            }

            $(this).closest('.js-nivel-empaque').remove();
            obtenerDatosEmpaque({ dispararCascada: true });
        });

    // Cálculo inicial al montar/activar la sección
    obtenerDatosEmpaque({ dispararCascada: true });
}
