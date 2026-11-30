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
 * - Actualiza window.empaqueGlobal, window._estadoBorradorPayload.empaque y dispara la cascada.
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
            const cantidadRaw = parseInt($fila.find('.js-emp-qty').val(), 10);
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

            const unidadBasePlural = pluralizarSimple(unidadBase, item.piezasTotal);
            if (item.piezasTotal > 0) {
                $fila.find('.js-emp-total-base').text(
                    `= ${item.piezasTotal.toLocaleString(cfgMoneda.locale)} ${unidadBasePlural.toLowerCase()}`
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

        // Reemplaza por completo la variable global de empaque
        window.empaqueGlobal = {
            unidad_base: estadoEmpaque.unidad_base,
            niveles: estadoEmpaque.niveles.map((n) => ({ ...n })),
            total_piezas_nivel_1: estadoEmpaque.total_piezas_nivel_1
        };

        if (window.datos && typeof window.datos === 'object') {
            window.datos.empaque = {
                unidad_base: estadoEmpaque.unidad_base,
                niveles: estadoEmpaque.niveles.map((n) => ({ ...n })),
                total_piezas_nivel_1: estadoEmpaque.total_piezas_nivel_1
            };
        }

        window._estadoBorradorPayload = window._estadoBorradorPayload || {};
        window._estadoBorradorPayload.empaque = {
            unidad_base: estadoEmpaque.unidad_base,
            niveles: estadoEmpaque.niveles.map((n) => ({ ...n })),
            total_piezas_nivel_1: estadoEmpaque.total_piezas_nivel_1
        };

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
                MostrarAlerta('Debe conservarse al menos un nivel de empaque.', 250, false);
                return;
            }

            $(this).closest('.js-nivel-empaque').remove();
            obtenerDatosEmpaque({ dispararCascada: true });
        });

    // Cálculo inicial al montar/activar la sección
    obtenerDatosEmpaque({ dispararCascada: true });
}


function Cargar_Empaque_Desde_Borrador() {
    const empaqueData = window.datos?.empaque ?? window.borradorProducto?.datos?.empaque ?? window.empaqueGlobal;
    const $seccion = $('#form-producto-empaque');
    const $contenedor = $('#contenedor-niveles-empaque');
    const $unidadBaseInput = $('#empaque-unidad-base');
    const plantillaHtml = $('#plantilla-nivel-empaque').html() || '';

    if (!$seccion.length || !$contenedor.length) {
        return false;
    }

    const origen = empaqueData && typeof empaqueData === 'object'
        ? empaqueData
        : (window.datos?.empaque ?? window.borradorProducto?.datos?.empaque ?? null);

    if (!origen || typeof origen !== 'object') {
        return false;
    }

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { locale: 'es-MX' };

    const pluralizarBase = (texto, cantidad) => {
        const limp = String(texto || 'PIEZA').trim().toUpperCase() || 'PIEZA';
        if (cantidad === 1) return limp.toLowerCase();
        if (/(S|X|Z)$/.test(limp)) return limp.toLowerCase();
        if (/(R|L|N|D)$/.test(limp)) return `${limp.toLowerCase()}es`;
        return `${limp.toLowerCase()}s`;
    };

    const unidadBase = String(origen.unidad_base || 'PIEZA').trim().toUpperCase() || 'PIEZA';
    const nivelesRaw = Array.isArray(origen.niveles) ? origen.niveles : [];

    const nivelesOrdenados = [...nivelesRaw].sort((a, b) => {
        const na = Number(a?.nivel ?? 0);
        const nb = Number(b?.nivel ?? 0);
        return na - nb;
    });

    if ($unidadBaseInput.length) {
        $unidadBaseInput.val(unidadBase);
    }

    $contenedor.empty();

    nivelesOrdenados.forEach((niv, idx) => {
        const numeroNivel = Number(niv?.nivel) > 0 ? Number(niv.nivel) : idx + 1;
        const nombre = String(niv?.nombre || '').trim().toUpperCase();
        const cantidad = Number(niv?.cantidad);
        const cantidadLimpia = Number.isFinite(cantidad) && cantidad > 0 ? cantidad : '';
        const piezasTotal = Number(niv?.piezas_total);
        const piezasLimpia = Number.isFinite(piezasTotal) && piezasTotal > 0 ? piezasTotal : '';

        let $fila;
        if (plantillaHtml) {
            const htmlFila = plantillaHtml
                .replace(/__N__/g, String(numeroNivel))
                .replace(/__I__/g, String(idx));
            $fila = $(htmlFila);
        } else {
            $fila = $(`
                <div class="w-p-100 flex flex-wrap items-center p-3 rounded-8 col-gap-2 bg-gray-100 row-gap-2 nivel-empaque-row js-nivel-empaque" data-nivel="${numeroNivel}">
                    <div class="flex justify-center items-center h-25 w-25 bg-primary rounded-3xl fw-600 shrink-0 js-nivel-badge"><span>${numeroNivel}</span></div>
                    <div class="w-150">
                        <input type="text" name="empaque[niveles][${idx}][nombre]" class="w-p-100 h-40 ml-input-name input-letras input-mayus input-50 js-emp-nombre" value="">
                    </div>
                    <div class="flex items-center fw-500 fs-3 text-gray-500"><span>contiene</span></div>
                    <div class="w-100">
                        <input type="text" name="empaque[niveles][${idx}][cantidad]" class="w-p-100 h-40 fw-600 input-decimal js-emp-qty" value="">
                    </div>
                    <div class="flex items-center fw-700 fs-3 text-gray-800 js-emp-unidad-siguiente"><span></span></div>
                    <div class="bg-success-soft text-success-dark fw-700 px-3 py-2 fs-2 rounded-8 js-emp-total-base" style="margin-left: auto;"></div>
                    <input type="hidden" name="empaque[niveles][${idx}][piezas_total]" value="" class="js-emp-piezas-total">
                    <button type="button" class="btn w-30 h-30 btn-secondary rounded-md flex-center cursor-pointer shrink-0 js-eliminar-nivel" title="Quitar nivel">
                        <i class="fs-4 ph ph-x"></i>
                    </button>
                </div>
            `);
        }

        $fila.find('.js-emp-nombre').val(nombre);
        $fila.find('.js-emp-qty').val(cantidadLimpia);
        $fila.find('.js-emp-piezas-total').val(piezasLimpia);

        if (piezasLimpia !== '') {
            $fila.find('.js-emp-total-base').text(
                `= ${piezasLimpia.toLocaleString(cfgMoneda.locale)} ${pluralizarBase(unidadBase, piezasLimpia)}`
            );
        } else {
            $fila.find('.js-emp-total-base').text('= 0');
        }

        $contenedor.append($fila);
    });

    if (typeof Eventos_Pagina_Empaque === 'function') {
        Eventos_Pagina_Empaque();
    }

    // Asegura el texto exacto "= 20 piezas" si `Eventos_Pagina_Empaque` no recalculó por formato del input
    $contenedor.find('.js-nivel-empaque').each(function (idx) {
        const $fila = $(this);
        const totalActual = Number($fila.find('.js-emp-piezas-total').val() || nivelesOrdenados[idx]?.piezas_total || 0);
        if (totalActual > 0) {
            $fila.find('.js-emp-total-base').text(
                `= ${totalActual.toLocaleString(cfgMoneda.locale)} ${pluralizarBase(unidadBase, totalActual)}`
            );
        }
    });

    return true;
}