function Obtener_Sucursal_Actual() {
    const pref = window.PreferenciasUsuario || {};
    const id = pref.sucursal_default_id ?? pref.sucursal_id ?? null;
    const nombre = pref.sucursal_nombre ?? null;
    const tipo = pref.sucursal_tipo ?? null;
    const comportamiento = pref.sucursal_comportamiento ?? null;

    return {
        id: id !== null && id !== undefined && id !== '' ? Number(id) : null,
        nombre: nombre ? String(nombre).trim() : '',
        tipo: tipo ? String(tipo).trim() : '',
        comportamiento: comportamiento ? String(comportamiento).trim() : ''
    };
}

function Eventos_Pagina_Ubicacion() {
    const sucursalActual = Obtener_Sucursal_Actual();
    console.log('Sucursal actual (PreferenciasUsuario):', sucursalActual);

    Renderizar_Ubicacion_Sucursales();
}

function Renderizar_Ubicacion_Sucursales(listaSucursales = null, opciones = {}) {
    const {
        soloActivas = true,
        contenedor = '#contenedor-ubicacion-sucursales',
        valoresGuardados = {}
    } = opciones;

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

    const raw = Array.isArray(window.sucursales)
        ? window.sucursales
        : (Array.isArray(listaSucursales) ? listaSucursales : []);

    const sucursalesFiltradas = raw.filter((s) =>
        s && (!soloActivas || s.activo === undefined || s.activo === null || Number(s.activo) === 1 || s.activo === true)
    );

    // Coloca primero la sucursal actual según PreferenciasUsuario.sucursal_default_id
    const sucursales = [...sucursalesFiltradas].sort((a, b) => {
        const idA = Number(a.ID ?? a.id ?? NaN);
        const idB = Number(b.ID ?? b.id ?? NaN);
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

    const borradorSuc = window._estadoBorradorPayload?.sucursales || window.datos?.sucursales || {};

    const html = sucursales.map((suc, i) => {
        const sidRaw = String(suc.ID ?? suc.id ?? i + 1).trim();
        const id = esc(sidRaw);
        const esSucursalActual = sucursalActual.id !== null
            ? Number(sidRaw) === sucursalActual.id
            : i === 0;

        const nombreBase = suc.nombre ?? suc.Nombre ?? (esSucursalActual && sucursalActual.nombre ? sucursalActual.nombre : `Sucursal ${id}`);
        const tipoBase = suc.tipo ?? suc.Tipo ?? (esSucursalActual && sucursalActual.tipo ? sucursalActual.tipo : '');

        const nombre = esc(String(nombreBase).trim());
        const tipo = String(tipoBase).trim();

        const saved = valoresGuardados[sidRaw] || borradorSuc[sidRaw] || null;
        const activa = esSucursalActual
            ? true
            : (saved && saved.activa !== undefined ? Boolean(saved.activa) : false);
        const ubicacion = esc(saved?.ubicacion ?? '');

        const controlActivaHtml = esSucursalActual
            ? `<input type="hidden" name="sucursales[${id}][activa]" value="1" class="js-sucursal-activa">`
            : `<label for="sucursal-activa-${id}" class="flex items-center gap-2 pointer m-0 shrink-0 fs-2 fw-600 ${activa ? 'text-brand' : 'text-gray-500'}">
                    <input type="checkbox" id="sucursal-activa-${id}" name="sucursales[${id}][activa]" value="1" class="checkbox-round js-sucursal-activa" ${activa ? 'checked' : ''}>
                    <span>Activa</span>
                </label>`;

        return `
            <div class="rounded-8 ${activa ? 'bg-white' : 'bg-gray-50'} p-3 flex flex-column gap-3 js-sucursal-ubicacion-card ${activa ? 'is-activa' : 'is-inactiva'} ${esSucursalActual ? 'is-sucursal-actual' : ''}" style="border: 1px solid ${activa ? 'var(--brand-500, var(--brand-600))' : 'var(--gray-200)'}; transition: border-color 0.2s ease, background-color 0.2s ease; box-sizing: border-box;" data-sucursal-id="${id}" data-es-actual="${esSucursalActual ? '1' : '0'}">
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
                    <input type="text" id="sucursal-rack-${id}" name="sucursales[${id}][ubicacion]" value="${ubicacion}" class="input-mayus js-sucursal-ubicacion input-50" placeholder="Pasillo, estante o bodega..." autocomplete="off" ${activa ? '' : 'disabled'}>
                </div>
            </div>
        `;
    }).join('');

    $contenedor.html(html);

    if (typeof InputService !== 'undefined' && typeof InputService.aMayusculas === 'function') {
        InputService.aMayusculas(`${contenedor} .js-sucursal-ubicacion`);
    }

    $(document)
        .off('change.sucursalUbicacionActiva')
        .on('change.sucursalUbicacionActiva', `${contenedor} .js-sucursal-ubicacion-card:not([data-es-actual="1"]) .js-sucursal-activa`, function () {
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
        });

    return true;
}

function Llenar_Ubicacion_Sucursales() {
    const contenedor = '#contenedor-ubicacion-sucursales';
    const $contenedor = $(contenedor);
    if (!$contenedor.length) return false;

    const sucursalActual = typeof Obtener_Sucursal_Actual === 'function'
        ? Obtener_Sucursal_Actual()
        : {
            id: window.PreferenciasUsuario?.sucursal_default_id
                ? Number(window.PreferenciasUsuario.sucursal_default_id)
                : null
        };

    const fuenteRaw =
        window.datos?.ubicacion_sucursales ??
        window._estadoBorradorPayload?.ubicacion_sucursales ??
        [];

    const valoresGuardados = {};

    if (Array.isArray(fuenteRaw)) {
        fuenteRaw.forEach((item) => {
            if (!item || typeof item !== 'object') return;

            const sidRaw = String(
                item.sucursal_id ??
                item.ID_Sucursal ??
                item.id_sucursal ??
                item.id ??
                item.ID ??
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
        });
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