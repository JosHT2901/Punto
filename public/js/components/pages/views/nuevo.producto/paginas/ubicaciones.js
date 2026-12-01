function Obtener_Sucursal_Actual() {
    const pref =
        window.PreferenciasUsuario ||
        window.preferenciasUsuario ||
        window.datos?.preferencias_usuario ||
        {};

    const id =
        pref.sucursal_default_id ??
        pref.sucursal_id ??
        pref.ID_Sucursal ??
        window.sucursalActualId ??
        null;

    const nombre = pref.sucursal_nombre ?? pref.nombre_sucursal ?? null;
    const tipo = pref.sucursal_tipo ?? pref.tipo_sucursal ?? null;
    const comportamiento = pref.sucursal_comportamiento ?? pref.comportamiento ?? null;

    const idNum = Number(id);

    return {
        id: id !== null && id !== undefined && String(id).trim() !== '' && Number.isFinite(idNum)
            ? idNum
            : null,
        nombre: nombre ? String(nombre).trim() : '',
        tipo: tipo ? String(tipo).trim() : '',
        comportamiento: comportamiento ? String(comportamiento).trim() : ''
    };
}

function _Recolectar_Ubicacion_Sucursales_Dom(contenedor = '#contenedor-ubicacion-sucursales') {
    const $ = window.jQuery || jQuery;
    const $contenedor = $(contenedor);
    const lista = [];

    if (!$contenedor.length) return lista;

    $contenedor.find('.js-sucursal-ubicacion-card').each(function () {
        const $card = $(this);
        const sidRaw = String($card.attr('data-sucursal-id') ?? $card.data('sucursal-id') ?? '').trim();
        if (!sidRaw) return;

        const esActual = $card.attr('data-es-actual') === '1';
        const $check = $card.find('.js-sucursal-activa').first();
        const activa = esActual
            ? true
            : ($check.is(':checkbox') ? Boolean($check.is(':checked')) : Boolean(Number($check.val()) === 1));

        const nombre = String(
            $card.find('.js-sucursal-nombre').first().text() ||
            $card.attr('data-sucursal-nombre') ||
            `Sucursal ${sidRaw}`
        ).trim();

        const ubicacion = activa
            ? String($card.find('.js-sucursal-ubicacion').first().val() ?? '').trim().toUpperCase()
            : '';

        const idNum = Number(sidRaw);

        lista.push({
            sucursal_id: Number.isFinite(idNum) && idNum > 0 ? idNum : sidRaw,
            nombre,
            activa,
            ubicacion,
            es_actual: esActual
        });
    });

    return lista;
}

function _Sincronizar_Ubicacion_Sucursales_Estado(lista = null, contenedor = '#contenedor-ubicacion-sucursales') {
    const datosRecolectados = Array.isArray(lista)
        ? lista
        : _Recolectar_Ubicacion_Sucursales_Dom(contenedor);

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const clonados = clonar(datosRecolectados, []);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.ubicacion_sucursales = clonar(clonados, []);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.ubicacion_sucursales = clonar(clonados, []);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.ubicacion_sucursales = clonar(clonados, []);
    }

    return clonados;
}

function Eventos_Pagina_Ubicacion() {
    const sucursalActual = Obtener_Sucursal_Actual();
    console.log('Sucursal actual (PreferenciasUsuario):', sucursalActual);

    if (typeof Llenar_Ubicacion_Sucursales === 'function') {
        Llenar_Ubicacion_Sucursales();
    } else {
        Renderizar_Ubicacion_Sucursales();
    }
}

function Renderizar_Ubicacion_Sucursales(listaSucursales = null, opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        soloActivas = true,
        contenedor = '#contenedor-ubicacion-sucursales',
        valoresGuardados = {}
    } = opciones || {};

    const sucursalActual = Obtener_Sucursal_Actual();
    console.log('Sucursal actual en render:', sucursalActual);

    const $contenedor = $(contenedor);
    if (!$contenedor.length) return false;

    const esc = (v) => String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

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

    const borradorUbic =
        window._estadoBorradorJSON?.ubicacion_sucursales ??
        window._estadoBorradorPayload?.ubicacion_sucursales ??
        window.datos?.ubicacion_sucursales ??
        {};

    const mapaBorrador = {};
    if (Array.isArray(borradorUbic)) {
        borradorUbic.forEach((item) => {
            if (!item || typeof item !== 'object') return;
            const k = String(item.sucursal_id ?? item.ID_Sucursal ?? item.id_sucursal ?? item.id ?? item.ID ?? '').trim();
            if (k) mapaBorrador[k] = item;
        });
    } else if (borradorUbic && typeof borradorUbic === 'object') {
        Object.keys(borradorUbic).forEach((k) => {
            mapaBorrador[String(k).trim()] = borradorUbic[k];
        });
    }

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
            : (saved && saved.activa !== undefined ? Boolean(saved.activa) : false);

        const ubicacionLimpia = activa
            ? String(saved?.ubicacion ?? saved?.Ubicacion ?? '').trim().toUpperCase()
            : '';
        const ubicacion = esc(ubicacionLimpia);

        const controlActivaHtml = esSucursalActual
            ? `<input type="hidden" name="sucursales[${id}][activa]" value="1" class="js-sucursal-activa">`
            : `<label for="sucursal-activa-${id}" class="flex items-center gap-2 pointer m-0 shrink-0 fs-2 fw-600 ${activa ? 'text-brand' : 'text-gray-500'}">
                    <input type="checkbox" id="sucursal-activa-${id}" name="sucursales[${id}][activa]" value="1" class="checkbox-round js-sucursal-activa" ${activa ? 'checked' : ''}>
                    <span>Activa</span>
                </label>`;

        return `
            <div class="rounded-8 ${activa ? 'bg-white' : 'bg-gray-50'} p-3 flex flex-column gap-3 js-sucursal-ubicacion-card ${activa ? 'is-activa' : 'is-inactiva'} ${esSucursalActual ? 'is-sucursal-actual' : ''}"
                 style="border: 1px solid ${activa ? 'var(--brand-500, var(--brand-600))' : 'var(--gray-200)'}; transition: border-color 0.2s ease, background-color 0.2s ease; box-sizing: border-box;"
                 data-sucursal-id="${id}"
                 data-sucursal-nombre="${nombre}"
                 data-es-actual="${esSucursalActual ? '1' : '0'}">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex flex-column min-w-0">
                        <div class="flex items-center gap-2">
                            <span class="fw-700 fs-4 text-main text-truncate js-sucursal-nombre">${nombre}</span>
                            ${esSucursalActual ? '<span class="fs-1 fw-700 px-2 py-1 rounded-8 bg-brand-soft text-brand shrink-0">Actual</span>' : ''}
                        </div>
                        <span class="fs-2 text-sub fw-600">${tipo ? esc(tipo) : 'Punto de venta / almacén'}</span>
                    </div>
                    ${controlActivaHtml}
                </div>

                <div class="pt-2 js-sucursal-campos" style="border-top: 1px solid var(--gray-100); opacity: ${activa ? '1' : '0.55'}; transition: opacity 0.2s ease;">
                    <label for="sucursal-rack-${id}" class="block mb-1 fs-2 fw-600 text-gray-700">Ubicación física</label>
                    <input type="text"
                           id="sucursal-rack-${id}"
                           name="sucursales[${id}][ubicacion]"
                           value="${ubicacion}"
                           class="input-mayus js-sucursal-ubicacion input-50"
                           placeholder="Pasillo, estante o bodega..."
                           autocomplete="off"
                           ${activa ? '' : 'disabled'}>
                </div>
            </div>
        `;
    }).join('');

    $contenedor.html(html);

    if (typeof InputService !== 'undefined' && typeof InputService.aMayusculas === 'function') {
        InputService.aMayusculas(`${contenedor} .js-sucursal-ubicacion`);
    }

    const ns = '.sucursalUbicacion_' + contenedor.replace(/[^a-zA-Z0-9_-]/g, '_');
    $(document).off(ns);

    $(document).on(`change${ns}`, `${contenedor} .js-sucursal-ubicacion-card:not([data-es-actual="1"]) .js-sucursal-activa`, function () {
        const $card = $(this).closest('.js-sucursal-ubicacion-card');
        const activa = $(this).is(':checked');
        const $input = $card.find('.js-sucursal-ubicacion');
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

        $card.find('.js-sucursal-campos').css('opacity', activa ? '1' : '0.55');
        $input.prop('disabled', !activa);

        if (!activa) {
            $input.val('').removeClass('is-invalid input-error');
        } else {
            $input.trigger('focus');
        }

        $('#form-producto-ubicacion-sucursales .error-produ-msg').hide().text('');
        _Sincronizar_Ubicacion_Sucursales_Estado(null, contenedor);
    });

    $(document).on(`input${ns} change${ns}`, `${contenedor} .js-sucursal-ubicacion`, function () {
        $(this).removeClass('is-invalid input-error');
        $('#form-producto-ubicacion-sucursales .error-produ-msg').hide().text('');
        _Sincronizar_Ubicacion_Sucursales_Estado(null, contenedor);
    });

    _Sincronizar_Ubicacion_Sucursales_Estado(null, contenedor);
    return true;
}

function Llenar_Ubicacion_Sucursales(borrador = window.borradorProducto) {
    const $ = window.jQuery || jQuery;
    const contenedor = '#contenedor-ubicacion-sucursales';
    const $contenedor = $(contenedor);
    if (!$contenedor.length) return false;

    const limpiar = (obj) => {
        if (typeof Limpiar_Claves_Raiz_En_Datos === 'function') {
            return Limpiar_Claves_Raiz_En_Datos(obj);
        }
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
        const {
            ID, id, id_borrador, token, paso_actual, estado,
            fecha_creacion, fecha_actualizacion, datos,
            ...limpio
        } = obj;
        return limpio;
    };

    const idBorrador = String(
        borrador?.ID ??
        borrador?.id_borrador ??
        borrador?.producto_id ??
        borrador?.id ??
        window._idBorradorLocal ??
        ''
    ).trim() || null;

    const tokenBorrador = borrador?.token ?? null;

    const localJson = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(idBorrador, tokenBorrador)
        : null;

    const registroMemoria =
        window.MemoriaLocal && typeof window.MemoriaLocal.ObtenerPorId === 'function'
            ? (
                window.MemoriaLocal.ObtenerPorId('borrador_producto', idBorrador || 'borrador_actual') ||
                window.MemoriaLocal.ObtenerPorId('borrador_producto', 'borrador_actual') ||
                null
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

    const combinado = {
        ...limpiar(typeof datosSrv === 'object' && datosSrv !== null ? datosSrv : {}),
        ...limpiar(typeof window.datos === 'object' && window.datos !== null ? window.datos : {}),
        ...limpiar(typeof window._estadoBorradorPayload === 'object' && window._estadoBorradorPayload !== null ? window._estadoBorradorPayload : {}),
        ...limpiar(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
        ...limpiar(typeof registroMemoria?.datos === 'object' && registroMemoria?.datos !== null ? registroMemoria.datos : {}),
        ...limpiar(typeof localJson?.datos === 'object' && localJson?.datos !== null ? localJson.datos : {})
    };

    const sucursalActual = typeof Obtener_Sucursal_Actual === 'function'
        ? Obtener_Sucursal_Actual()
        : { id: null };

    const fuenteRaw = combinado?.ubicacion_sucursales ?? [];
    const valoresGuardados = {};

    const registrarItem = (item, claveForzada = '') => {
        if (!item || typeof item !== 'object') return;
        const sidRaw = String(
            claveForzada ||
            item.sucursal_id ||
            item.ID_Sucursal ||
            item.id_sucursal ||
            item.id ||
            item.ID ||
            ''
        ).trim();
        if (!sidRaw) return;

        const esActual = sucursalActual.id !== null && Number(sidRaw) === sucursalActual.id;
        const activa = esActual
            ? true
            : Boolean(Number(item.activa ?? item.Activa ?? 0) || item.activa === true);

        const ubicacion = String(item.ubicacion ?? item.Ubicacion ?? '')
            .trim()
            .toUpperCase();

        valoresGuardados[sidRaw] = {
            sucursal_id: Number(sidRaw) || sidRaw,
            nombre: String(item.nombre ?? item.Nombre ?? '').trim(),
            activa,
            ubicacion: activa ? ubicacion : ''
        };
    };

    if (Array.isArray(fuenteRaw)) {
        fuenteRaw.forEach((item) => registrarItem(item));
    } else if (fuenteRaw && typeof fuenteRaw === 'object') {
        Object.keys(fuenteRaw).forEach((k) => registrarItem(fuenteRaw[k], k));
    }

    if (typeof Renderizar_Ubicacion_Sucursales === 'function') {
        return Renderizar_Ubicacion_Sucursales(null, {
            soloActivas: true,
            contenedor,
            valoresGuardados
        });
    }

    return false;
}