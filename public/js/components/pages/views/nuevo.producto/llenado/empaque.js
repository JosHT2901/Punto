function Llenar_Empaque(borrador = window.borradorProducto) {
    const $ = window.jQuery || jQuery;
    const $seccion = $('#form-producto-empaque');
    const $contenedor = $('#contenedor-niveles-empaque');
    const $unidadBaseInput = $('#empaque-unidad-base');
    const plantillaHtml = $('#plantilla-nivel-empaque').html() || '';

    if (!$seccion.length || !$contenedor.length) {
        return false;
    }

    const local = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(
            borrador?.ID ?? borrador?.id_borrador ?? null,
            borrador?.token ?? null
        )
        : null;

    let datosBorrador = borrador?.datos;
    if (typeof datosBorrador === 'string') {
        try {
            datosBorrador = JSON.parse(datosBorrador);
        } catch (_e) {
            datosBorrador = {};
        }
    }

    const origen = local?.datos?.empaque
        ?? window._estadoBorradorJSON?.empaque
        ?? (typeof datosBorrador === 'object' && datosBorrador !== null ? datosBorrador.empaque : null)
        ?? window.datos?.empaque
        ?? null;

    if (!origen || typeof origen !== 'object') {
        return false;
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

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

    const nivelesOrdenados = [...nivelesRaw]
        .sort((a, b) => Number(a?.nivel ?? 0) - Number(b?.nivel ?? 0))
        .slice(0, 3);

    if (nivelesOrdenados.length === 0) {
        return false;
    }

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

    const estadoNormalizado = {
        unidad_base: unidadBase,
        niveles: nivelesOrdenados.map((niv, idx) => ({
            nivel: Number(niv?.nivel) > 0 ? Number(niv.nivel) : idx + 1,
            nombre: String(niv?.nombre || '').trim().toUpperCase(),
            cantidad: Number(niv?.cantidad) > 0 ? Number(niv.cantidad) : 0,
            unidad_siguiente: String(niv?.unidad_siguiente || '').trim().toUpperCase(),
            piezas_total: Number(niv?.piezas_total) > 0 ? Number(niv.piezas_total) : 0
        })),
        total_piezas_nivel_1: Number(
            origen.total_piezas_nivel_1 ?? nivelesOrdenados[0]?.piezas_total ?? 0
        ) || 0
    };

    window.empaqueGlobal = clonar(estadoNormalizado, estadoNormalizado);
    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.empaque = clonar(estadoNormalizado, estadoNormalizado);
    }
    if (window._estadoBorradorPayload && typeof window._estadoBorradorPayload === 'object') {
        window._estadoBorradorPayload.empaque = clonar(estadoNormalizado, estadoNormalizado);
    }
    if (window.datos && typeof window.datos === 'object') {
        window.datos.empaque = clonar(estadoNormalizado, estadoNormalizado);
    }

    if (typeof Eventos_Pagina_Empaque === 'function') {
        Eventos_Pagina_Empaque();
    }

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