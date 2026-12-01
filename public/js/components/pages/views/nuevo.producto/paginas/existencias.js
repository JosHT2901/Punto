function Obtener_Empaque_Local_Para_Existencias(empaqueData = null) {
    if (empaqueData && typeof empaqueData === 'object') {
        return empaqueData;
    }

    const productoIdActual = window.borradorProducto?.producto_id ?? null;
    const idBorrador = String(
        productoIdActual ??
        window.borradorProducto?.id ??
        window._idBorradorLocal ??
        'borrador_actual'
    ).trim();

    if (window.MemoriaLocal && typeof window.MemoriaLocal.ObtenerPorId === 'function') {
        const regEmpaque = window.MemoriaLocal.ObtenerPorId('empaque_producto', idBorrador, 'id');
        if (regEmpaque && typeof regEmpaque === 'object') {
            return {
                unidad_base: regEmpaque.unidad_base,
                niveles: Array.isArray(regEmpaque.niveles) ? regEmpaque.niveles : [],
                total_piezas_nivel_1: regEmpaque.total_piezas_nivel_1 ?? 0
            };
        }

        const regBorrador = window.MemoriaLocal.ObtenerPorId('borrador_producto', idBorrador, 'id');
        let datosMem = regBorrador?.datos;
        if (typeof datosMem === 'string') {
            try { datosMem = JSON.parse(datosMem); } catch (_e) { datosMem = {}; }
        }
        if (datosMem?.empaque && typeof datosMem.empaque === 'object') {
            return datosMem.empaque;
        }
    }

    if (typeof Leer_Borrador_JSON_Local === 'function') {
        const localJson = Leer_Borrador_JSON_Local(idBorrador, window.borradorProducto?.token ?? null);
        let datosLocal = localJson?.datos;
        if (typeof datosLocal === 'string') {
            try { datosLocal = JSON.parse(datosLocal); } catch (_e) { datosLocal = {}; }
        }
        if (datosLocal?.empaque && typeof datosLocal.empaque === 'object') {
            return datosLocal.empaque;
        }
    }

    if (window._empaqueLocal && typeof window._empaqueLocal === 'object') {
        return window._empaqueLocal;
    }

    let datosSrv = window.borradorProducto?.datos;
    if (typeof datosSrv === 'string') {
        try { datosSrv = JSON.parse(datosSrv); } catch (_e) { datosSrv = {}; }
    }

    return (
        window._estadoBorradorJSON?.empaque ??
        window._estadoBorradorPayload?.empaque ??
        window.datos?.empaque ??
        datosSrv?.empaque ??
        null
    );
}

function Obtener_Presentaciones_Existencias(empaqueData = null) {
    const fuente = Obtener_Empaque_Local_Para_Existencias(empaqueData);

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { locale: 'es-MX' };

    const presentaciones = [];
    const vistos = new Set();

    const agregar = (clave, nombre, piezas, unidadBase) => {
        const nom = String(nombre || 'PIEZA').trim().toUpperCase();
        const uBase = String(unidadBase || 'PIEZA').trim().toUpperCase() || 'PIEZA';
        const pzs = Math.max(1, Number(piezas) || 1);
        if (!nom || vistos.has(nom)) return;
        vistos.add(nom);

        const labelBase = nom.toLowerCase();
        const etiqueta = labelBase.charAt(0).toUpperCase() + labelBase.slice(1);

        presentaciones.push({
            clave: String(clave || nom).trim(),
            valor: nom,
            nombre: nom,
            etiqueta,
            piezas: pzs,
            unidadBase: uBase,
            etiquetaDetalle: `1 ${nom} (${pzs.toLocaleString(cfgMoneda.locale)} ${uBase.toLowerCase()})`
        });
    };

    if (fuente && typeof fuente === 'object') {
        const unidadBase = String(fuente.unidad_base || 'PIEZA').trim().toUpperCase() || 'PIEZA';
        const niveles = Array.isArray(fuente.niveles)
            ? fuente.niveles.slice().sort((a, b) => Number(a?.nivel ?? 0) - Number(b?.nivel ?? 0))
            : [];

        niveles.forEach((niv, idx) => {
            const nombre = String(niv?.nombre || `NIVEL ${idx + 1}`).trim().toUpperCase();
            const clave = `nivel_${idx + 1}_${nombre.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
            const piezas = Math.max(1, Number(niv?.piezas_total ?? niv?.piezas ?? niv?.cantidad) || 1);
            agregar(clave, nombre, piezas, unidadBase);
        });

        const claveBase = `base_${unidadBase.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
        agregar(claveBase, unidadBase, 1, unidadBase);

        return presentaciones;
    }

    if (typeof Obtener_Presentaciones_Costos === 'function') {
        const desdeCostos = Obtener_Presentaciones_Costos(fuente);
        if (Array.isArray(desdeCostos) && desdeCostos.length) {
            desdeCostos.forEach((p) => {
                agregar(p.clave, p.nombre, p.piezas, p.unidadBase);
            });
            return presentaciones;
        }
    }

    agregar('base_pieza', 'PIEZA', 1, 'PIEZA');
    return presentaciones;
}

function Obtener_Factor_Presentacion_Existencias(presentacionKey = 'PIEZA', empaqueData = null) {
    const clave = String(presentacionKey || 'PIEZA').trim().toUpperCase();
    const presentaciones = Obtener_Presentaciones_Existencias(empaqueData);

    const encontrada = presentaciones.find(
        (p) => String(p.valor).toUpperCase() === clave || String(p.clave).toUpperCase() === clave
    );

    return encontrada && Number(encontrada.piezas) > 0 ? Number(encontrada.piezas) : 1;
}

function Pluralizar_Empaque_Existencias(texto, cantidad) {
    const limp = String(texto || '').trim().toUpperCase();
    if (!limp) return cantidad === 1 ? 'UNIDAD' : 'UNIDADES';
    if (cantidad === 1) return limp;
    if (/(S|X|Z)$/.test(limp)) return limp;
    if (/(R|L|N|D)$/.test(limp)) return `${limp}ES`;
    return `${limp}S`;
}

function _Recolectar_Existencias_Sucursales_Dom(contenedor = '#contenedor-existencias-sucursales', empaqueData = null) {
    const $ = window.jQuery || jQuery;
    const $contenedor = $(contenedor);
    const lista = [];

    if (!$contenedor.length) return lista;

    const empaqueLocal = Obtener_Empaque_Local_Para_Existencias(empaqueData);
    const presentaciones = Obtener_Presentaciones_Existencias(empaqueLocal);
    const unidadBase = presentaciones[presentaciones.length - 1]?.unidadBase || 'PIEZA';

    $contenedor.find('.js-existencia-sucursal-card').each(function () {
        const $card = $(this);
        const sidRaw = String($card.attr('data-sucursal-id') ?? $card.data('sucursal-id') ?? '').trim();
        if (!sidRaw) return;

        const esActual = $card.attr('data-es-actual') === '1';
        const $check = $card.find('.js-existencia-activa').first();
        const activa = esActual
            ? true
            : ($check.is(':checkbox') ? Boolean($check.is(':checked')) : Boolean(Number($check.val()) === 1));

        const nombre = String(
            $card.find('.js-existencia-sucursal-nombre').first().text() ||
            $card.attr('data-sucursal-nombre') ||
            `Sucursal ${sidRaw}`
        ).trim();

        const rawCant = String($card.find('.js-existencia-cantidad').first().val() ?? '').trim();
        const cantNum = rawCant !== '' && Number.isFinite(Number(rawCant)) ? Math.max(0, Number(rawCant)) : 0;
        const presentacion = String($card.find('.js-existencia-presentacion').first().val() || unidadBase).trim().toUpperCase();
        const factor = Obtener_Factor_Presentacion_Existencias(presentacion, empaqueLocal);
        const totalPiezas = activa ? cantNum * factor : 0;
        const idNum = Number(sidRaw);

        lista.push({
            sucursal_id: Number.isFinite(idNum) && idNum > 0 ? idNum : sidRaw,
            nombre,
            activa,
            cantidad: activa ? cantNum : 0,
            presentacion,
            factor,
            unidad_base: unidadBase,
            total_piezas: totalPiezas,
            es_actual: esActual
        });
    });

    return lista;
}

function _Sincronizar_Existencias_Sucursales_Estado(lista = null, contenedor = '#contenedor-existencias-sucursales', empaqueData = null) {
    const recolectadas = Array.isArray(lista)
        ? lista
        : _Recolectar_Existencias_Sucursales_Dom(contenedor, empaqueData);

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const clonadas = clonar(recolectadas, []);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.existencias_sucursales = clonar(clonadas, []);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.existencias_sucursales = clonar(clonadas, []);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.existencias_sucursales = clonar(clonadas, []);
    }

    return clonadas;
}

function Eventos_Pagina_Existencias() {
    const sucursalActual = typeof Obtener_Sucursal_Actual === 'function'
        ? Obtener_Sucursal_Actual()
        : null;
    console.log('Sucursal actual (PreferenciasUsuario) en existencias:', sucursalActual);

    if (typeof Llenar_Existencias_Sucursales === 'function') {
        Llenar_Existencias_Sucursales();
    } else {
        Renderizar_Existencias_Sucursales();
    }
}

function Renderizar_Existencias_Sucursales(listaSucursales = null, opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        soloActivas = true,
        contenedor = '#contenedor-existencias-sucursales',
        valoresGuardados = {}
    } = opciones || {};

    const sucursalActual = typeof Obtener_Sucursal_Actual === 'function'
        ? Obtener_Sucursal_Actual()
        : {
            id: window.PreferenciasUsuario?.sucursal_default_id
                ? Number(window.PreferenciasUsuario.sucursal_default_id)
                : null,
            nombre: String(window.PreferenciasUsuario?.sucursal_nombre || '').trim(),
            tipo: String(window.PreferenciasUsuario?.sucursal_tipo || '').trim(),
            comportamiento: String(window.PreferenciasUsuario?.sucursal_comportamiento || '').trim()
        };
    console.log('Sucursal actual en render existencias:', sucursalActual);

    const $contenedor = $(contenedor);
    if (!$contenedor.length) return false;

    const esc = (v) => String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { locale: 'es-MX' };

    const empaqueLocal = Obtener_Empaque_Local_Para_Existencias();
    const presentaciones = Obtener_Presentaciones_Existencias(empaqueLocal);
    const unidadBase = presentaciones[presentaciones.length - 1]?.unidadBase || 'PIEZA';

    const raw = Array.isArray(listaSucursales) && listaSucursales.length
        ? listaSucursales
        : (Array.isArray(window.sucursales) ? window.sucursales : []);

    const sucursalesFiltradas = raw.filter((s) =>
        s && (!soloActivas || s.activo === undefined || s.activo === null || Number(s.activo) === 1 || s.activo === true)
    );

    const sucursales = [...sucursalesFiltradas].sort((a, b) => {
        const idA = Number(a.ID ?? a.id ?? a.sucursal_id ?? NaN);
        const idB = Number(b.ID ?? b.id ?? b.sucursal_id ?? NaN);
        const esActualA = sucursalActual.id !== null && idA === sucursalActual.id ? 0 : 1;
        const esActualB = sucursalActual.id !== null && idB === sucursalActual.id ? 0 : 1;
        return esActualA - esActualB;
    });

    $contenedor.css({
        display: 'grid',
        'grid-template-columns': 'repeat(auto-fit, minmax(min(100%, 270px), 1fr))',
        gap: '14px',
        width: '100%',
        'box-sizing': 'border-box'
    });

    if (!sucursales.length) {
        $contenedor.html('<div class="p-3 rounded-8 bg-gray-50 text-soft fs-3">No hay sucursales disponibles.</div>');
        return false;
    }

    const borradorEx =
        window._estadoBorradorJSON?.existencias_sucursales ??
        window._estadoBorradorPayload?.existencias_sucursales ??
        window.datos?.existencias_sucursales ??
        {};

    const mapaBorrador = {};
    if (Array.isArray(borradorEx)) {
        borradorEx.forEach((item) => {
            if (!item || typeof item !== 'object') return;
            const k = String(item.sucursal_id ?? item.ID_Sucursal ?? item.id_sucursal ?? item.id ?? item.ID ?? '').trim();
            if (k) mapaBorrador[k] = item;
        });
    } else if (borradorEx && typeof borradorEx === 'object') {
        Object.keys(borradorEx).forEach((k) => {
            mapaBorrador[String(k).trim()] = borradorEx[k];
        });
    }

    const formatearEquivalencia = (totalPiezas) => {
        const valor = Number.isFinite(totalPiezas) && totalPiezas > 0 ? totalPiezas : 0;
        const etiquetaBase = Pluralizar_Empaque_Existencias(unidadBase, valor).toLowerCase();
        return `${valor.toLocaleString(cfgMoneda.locale)} ${etiquetaBase}`;
    };

    const html = sucursales.map((suc, i) => {
        const sidRaw = String(suc.ID ?? suc.id ?? suc.sucursal_id ?? i + 1).trim();
        const id = esc(sidRaw);
        const idNum = Number(sidRaw);

        const esSucursalActual = sucursalActual.id !== null
            ? (Number.isFinite(idNum) && idNum === sucursalActual.id) || sidRaw === String(sucursalActual.id)
            : i === 0;

        const nombreBase = suc.nombre ?? suc.Nombre ?? (esSucursalActual && sucursalActual.nombre ? sucursalActual.nombre : `Sucursal ${id}`);
        const tipoBase = suc.tipo ?? suc.Tipo ?? (esSucursalActual && sucursalActual.tipo ? sucursalActual.tipo : '');

        const nombre = esc(String(nombreBase).trim());
        const tipo = String(tipoBase).trim();

        const saved = valoresGuardados[sidRaw] || mapaBorrador[sidRaw] || null;

        const activa = esSucursalActual
            ? true
            : (saved && saved.activa !== undefined ? Boolean(Number(saved.activa) || saved.activa === true) : false);

        const cantidad = saved && saved.cantidad !== undefined && saved.cantidad !== null && saved.cantidad !== ''
            ? esc(saved.cantidad)
            : '';

        const presentacionGuardada = String(saved?.presentacion || saved?.unidad || '').trim().toUpperCase();
        const presentacionSel = presentaciones.some((o) => o.valor === presentacionGuardada)
            ? presentacionGuardada
            : (presentaciones[0]?.valor || unidadBase);

        const factor = Obtener_Factor_Presentacion_Existencias(presentacionSel, empaqueLocal);
        const piezasCalculadas = activa && cantidad !== '' && Number.isFinite(Number(cantidad))
            ? Number(cantidad) * factor
            : 0;

        const opcionesSelectHtml = presentaciones.map((opt) =>
            `<option value="${esc(opt.valor)}" ${opt.valor === presentacionSel ? 'selected' : ''}>${esc(opt.etiqueta)}</option>`
        ).join('');

        const controlActivaHtml = esSucursalActual
            ? `<input type="hidden" name="existencias[${id}][activa]" value="1" class="js-existencia-activa">`
            : `<label for="existencia-activa-${id}" class="flex items-center gap-2 pointer m-0 shrink-0 fs-2 fw-600 ${activa ? 'text-brand' : 'text-gray-500'}">
                    <input type="checkbox" id="existencia-activa-${id}" name="existencias[${id}][activa]" value="1" class="checkbox-round js-existencia-activa" ${activa ? 'checked' : ''}>
                    <span>Activa</span>
                </label>`;

        return `
            <div class="rounded-8 ${activa ? 'bg-white' : 'bg-gray-50'} p-3 flex flex-column gap-3 js-existencia-sucursal-card ${activa ? 'is-activa' : 'is-inactiva'} ${esSucursalActual ? 'is-sucursal-actual' : ''}"
                 style="border: 1px solid ${activa ? 'var(--brand-500, var(--brand-600))' : 'var(--gray-200)'}; transition: border-color 0.2s ease, background-color 0.2s ease; box-sizing: border-box;"
                 data-sucursal-id="${id}"
                 data-sucursal-nombre="${nombre}"
                 data-es-actual="${esSucursalActual ? '1' : '0'}">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex flex-column min-w-0">
                        <div class="flex items-center gap-2">
                            <span class="fw-700 fs-4 text-main text-truncate js-existencia-sucursal-nombre">${nombre}</span>
                            ${esSucursalActual ? '<span class="fs-1 fw-700 px-2 py-1 rounded-8 bg-brand-soft text-brand shrink-0">Actual</span>' : ''}
                        </div>
                        <span class="fs-2 text-sub fw-600">${tipo ? esc(tipo) : 'Punto de venta / almacén'}</span>
                    </div>
                    ${controlActivaHtml}
                </div>

                <div class="pt-2 flex flex-column gap-2 js-existencia-campos" style="border-top: 1px solid var(--gray-100); opacity: ${activa ? '1' : '0.55'}; transition: opacity 0.2s ease;">
                    <div class="flex gap-2">
                        <div class="flex-1" style="min-width: 0;">
                            <label for="existencia-cantidad-${id}" class="block mb-1 fs-2 fw-600 text-gray-700">Cantidad</label>
                            <input type="number" step="any" min="0" id="existencia-cantidad-${id}" name="existencias[${id}][cantidad]" value="${cantidad}" class="form-control w-p-100 rounded-8 js-existencia-cantidad" placeholder="0" ${activa ? '' : 'disabled'}>
                        </div>
                        <div style="width: 120px; flex-shrink: 0;">
                            <label for="existencia-presentacion-${id}" class="block mb-1 fs-2 fw-600 text-gray-700">Presentación</label>
                            <select id="existencia-presentacion-${id}" name="existencias[${id}][presentacion]" class="form-control w-p-100 rounded-8 js-existencia-presentacion" ${activa ? '' : 'disabled'}>
                                ${opcionesSelectHtml}
                            </select>
                        </div>
                    </div>
                    <div class="flex items-center justify-between fs-2 text-sub">
                        <span>Equivale en ${esc(Pluralizar_Empaque_Existencias(unidadBase, 2).toLowerCase())}:</span>
                        <strong class="text-main js-existencia-piezas">${esc(formatearEquivalencia(piezasCalculadas))}</strong>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    $contenedor.html(html);

    const actualizarPiezasCard = ($card) => {
        const activa = String($card.attr('data-es-actual') ?? '') === '1'
            ? true
            : $card.find('.js-existencia-activa').is(':checked');

        if (!activa) {
            $card.find('.js-existencia-piezas').text(formatearEquivalencia(0));
            return;
        }

        const cantNum = Number($card.find('.js-existencia-cantidad').val());
        const pres = $card.find('.js-existencia-presentacion').val() || unidadBase;
        const factor = Obtener_Factor_Presentacion_Existencias(pres, empaqueLocal);
        const totalPiezas = Number.isFinite(cantNum) && cantNum > 0 ? cantNum * factor : 0;

        $card.find('.js-existencia-piezas').text(formatearEquivalencia(totalPiezas));
    };

    const ns = '.existenciaSucursal_' + contenedor.replace(/[^a-zA-Z0-9_-]/g, '_');
    $(document).off(ns);

    $(document).on(`change${ns}`, `${contenedor} .js-existencia-sucursal-card:not([data-es-actual="1"]) .js-existencia-activa`, function () {
        const $card = $(this).closest('.js-existencia-sucursal-card');
        const activa = $(this).is(':checked');
        const $inputCant = $card.find('.js-existencia-cantidad');
        const $selectPres = $card.find('.js-existencia-presentacion');
        const $labelCheck = $(this).closest('label');

        $card
            .toggleClass('is-activa', activa)
            .toggleClass('is-inactiva', !activa)
            .toggleClass('bg-white', activa)
            .toggleClass('bg-gray-50', !activa)
            .css('border-color', activa ? 'var(--brand-500, var(--brand-600))' : 'var(--gray-200)');

        $labelCheck
            .toggleClass('text-brand', activa)
            .toggleClass('text-gray-500', !activa);

        $card.find('.js-existencia-campos').css('opacity', activa ? '1' : '0.55');
        $inputCant.prop('disabled', !activa);
        $selectPres.prop('disabled', !activa);

        if (!activa) {
            $inputCant.val('').removeClass('is-invalid input-error');
            $card.find('.js-existencia-piezas').text(formatearEquivalencia(0));
        } else {
            actualizarPiezasCard($card);
            $inputCant.trigger('focus');
        }

        $('#form-producto-existencias .error-produ-msg').hide().text('');
        _Sincronizar_Existencias_Sucursales_Estado(null, contenedor, empaqueLocal);
    });

    $(document).on(`input${ns} change${ns}`, `${contenedor} .js-existencia-cantidad, ${contenedor} .js-existencia-presentacion`, function () {
        const $card = $(this).closest('.js-existencia-sucursal-card');
        $(this).removeClass('is-invalid input-error');
        $('#form-producto-existencias .error-produ-msg').hide().text('');
        actualizarPiezasCard($card);
        _Sincronizar_Existencias_Sucursales_Estado(null, contenedor, empaqueLocal);
    });

    _Sincronizar_Existencias_Sucursales_Estado(null, contenedor, empaqueLocal);
    return true;
}

