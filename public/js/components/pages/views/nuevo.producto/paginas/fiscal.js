function Obtener_Datos_Borrador_Combinados_Fiscal(borrador = window.borradorProducto) {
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

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const limpiar = (obj) =>
        typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(obj)
            : clonar(obj, {});

    return {
        ...limpiar(typeof datosBorrador === 'object' && datosBorrador !== null ? datosBorrador : {}),
        ...limpiar(typeof window.datos === 'object' && window.datos !== null ? window.datos : {}),
        ...limpiar(typeof window._estadoBorradorPayload === 'object' && window._estadoBorradorPayload !== null ? window._estadoBorradorPayload : {}),
        ...limpiar(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
        ...limpiar(typeof local?.datos === 'object' && local?.datos !== null ? local.datos : {})
    };
}

function Obtener_Empaque_Local_Para_Fiscal(empaqueData = null) {
    if (empaqueData && typeof empaqueData === 'object' && Array.isArray(empaqueData.niveles)) {
        return empaqueData;
    }

    const datosCombinados = Obtener_Datos_Borrador_Combinados_Fiscal();
    const fuente = empaqueData
        ?? datosCombinados.empaque
        ?? window.empaqueGlobal
        ?? null;

    if (fuente && typeof fuente === 'object' && Array.isArray(fuente.niveles)) {
        const unidadBase = String(fuente.unidad_base || 'PIEZA').trim().toUpperCase() || 'PIEZA';
        return {
            unidad_base: unidadBase,
            niveles: fuente.niveles.map((n, idx) => ({
                nivel: Number(n?.nivel) > 0 ? Number(n.nivel) : idx + 1,
                nombre: String(n?.nombre || '').trim().toUpperCase(),
                cantidad: Number(n?.cantidad) || 0,
                unidad_siguiente: String(n?.unidad_siguiente || unidadBase).trim().toUpperCase(),
                piezas_total: Number(n?.piezas_total) || 0
            })),
            total_piezas_nivel_1: Number(fuente.total_piezas_nivel_1 ?? fuente.niveles[0]?.piezas_total ?? 0) || 0
        };
    }

    return fuente;
}

function Eventos_Pagina_Fiscal() {
    const listaClaves = Array.isArray(window.claves_productos)
        ? window.claves_productos.map((item) => ({
            id: item.id,
            valor: `${item.id} - ${item.descripcion}`
        }))
        : [];

    if (typeof AutocompletarGenerico === 'function') {
        AutocompletarGenerico('#input-clave-sat', listaClaves);
    }

    const $claveSat = $('#input-clave-sat');
    $claveSat
        .off('input.fiscalSat change.fiscalSat')
        .on('input.fiscalSat change.fiscalSat', function (e) {
            const $inp = $(this);
            const valActual = String($inp.val() || '').trim();
            const idActual = String($inp.attr('data-id') ?? $inp.data('id') ?? '').trim();

            if (!valActual) {
                $inp.removeAttr('data-id').removeData('id');
            } else if (e.type === 'input' && idActual && !valActual.startsWith(idActual)) {
                $inp.removeAttr('data-id').removeData('id');
            }

            Sincronizar_Estado_Fiscal();
        });

    $('#btn-sat-generica')
        .off('click.satGenerica')
        .on('click.satGenerica', function (e) {
            e.preventDefault();
            $('#input-clave-sat')
                .val('01010101 - No existe en el catálogo')
                .attr('data-id', '01010101')
                .data('id', '01010101')
                .trigger('change');
            Sincronizar_Estado_Fiscal();
        });

    Pintar_Select_Perfiles_Impuesto();
    Pintar_Select_Objetos_Impuesto();
    Pintar_Unidades_SAT_Empaque(Obtener_Empaque_Local_Para_Fiscal());
}

function Pintar_Select_Perfiles_Impuesto() {
    const listaPerfiles = Array.isArray(window.impuestos) ? window.impuestos : [];
    const datosCombinados = Obtener_Datos_Borrador_Combinados_Fiscal();
    const valorActual = String(
        datosCombinados.fiscal?.perfil_impuesto
        ?? $('#select-perfil-impuesto').val()
        ?? ''
    ).trim();

    if (typeof InsertarCustomSelect === 'function') {
        InsertarCustomSelect({
            contenedor: '#contenedor-perfil-impuesto',
            id: 'select-perfil-impuesto',
            placeholder: 'Selecciona un perfil de impuesto',
            valorInicial: valorActual,
            opciones: listaPerfiles.map((item) => ({
                value: item.id ?? item.ID,
                text: item.nombre
            })),
            buscador: false,
            onChange: (seleccionada) => {
                const valor = typeof seleccionada === 'object' && seleccionada !== null
                    ? (seleccionada.value ?? seleccionada.id ?? '')
                    : seleccionada;
                Pintar_Detalle_Perfil_Impuesto(valor);
                Sincronizar_Estado_Fiscal();
            }
        });
    }

    if (valorActual) {
        $('#select-perfil-impuesto').val(valorActual);
    }

    Pintar_Detalle_Perfil_Impuesto(valorActual || null);
}

function Pintar_Detalle_Perfil_Impuesto(idPerfil = null) {
    const $titulo = $('#detalle-perfil-titulo');
    const $estado = $('#detalle-perfil-estado');
    const $desc = $('#detalle-perfil-descripcion');
    const $lista = $('#detalle-perfil-impuestos-lista');

    if (!$titulo.length || !$desc.length || !$lista.length) return;

    const listaPerfiles = Array.isArray(window.impuestos) ? window.impuestos : [];

    let idBuscado = idPerfil;
    if (idBuscado === undefined || idBuscado === null || idBuscado === '') {
        if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
            idBuscado = window.CustomSelect.getValue('#select-perfil-impuesto');
        }
        if (!idBuscado) {
            idBuscado = $('#select-perfil-impuesto').val() ?? '';
        }
    }

    const idStr = String(idBuscado ?? '').trim();
    if (!idStr) {
        $titulo.text('Detalle del perfil de impuesto');
        if ($estado.length) $estado.text('Sin perfil seleccionado');
        $desc.text('Selecciona un perfil de impuesto para ver las tasas o impuestos aplicables.');
        $lista.empty();
        return;
    }

    const perfil = listaPerfiles.find((item) => String(item?.id ?? item?.ID ?? '') === idStr) || null;
    if (!perfil) {
        $titulo.text('Perfil de impuesto');
        if ($estado.length) $estado.text('No encontrado');
        $desc.text(`No se encontraron detalles para el perfil con ID ${idStr}.`);
        $lista.empty();
        return;
    }

    const toNum = (val) => {
        const n = parseFloat(val);
        return Number.isFinite(n) ? n : 0;
    };

    const formatPct = (val) => {
        const n = toNum(val);
        const pct = n > 0 && n < 1 ? n * 100 : n;
        return `${Number(pct.toFixed(4))}%`;
    };

    const formatMonto = (val) => {
        const n = toNum(val);
        return `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
    };

    const nombrePerfil = Escapar_HTML_Fiscal(perfil.nombre || `Perfil #${perfil.id ?? perfil.ID ?? idStr}`);
    const estadoPerfil = String(perfil.estado || 'activo').toLowerCase();

    $titulo.text(nombrePerfil);
    if ($estado.length) {
        $estado.text(estadoPerfil === 'activo' ? 'Activo' : 'Inactivo');
    }
    $desc.text(
        estadoPerfil === 'inactivo'
            ? 'Este perfil está marcado como inactivo en el catálogo; revísalo antes de guardar.'
            : 'Tasas y cuotas configuradas para este perfil de impuesto:'
    );

    const conceptos = [
        `Tasa IVA: ${formatPct(perfil.tasa_iva)}`,
        `Tasa IEPS: ${formatPct(perfil.tasa_ieps)}`,
        `Retención IVA: ${formatPct(perfil.retencion_iva)}`,
        `Retención ISR: ${formatPct(perfil.retencion_isr)}`,
        `IEPS / Unidad: ${formatMonto(perfil.ieps_cuota_unidad)}`,
        `IEPS / Litro: ${formatMonto(perfil.ieps_cuota_litro)}`
    ];

    $lista.html(
        conceptos
            .map((txt) => `<span class="px-2 py-1 rounded-8 bg-white border-1 border-default fs-2 fw-600 text-gray-800">${Escapar_HTML_Fiscal(txt)}</span>`)
            .join('')
    );
}

function Sincronizar_Estado_Fiscal() {
    const $claveSat = $('#input-clave-sat');
    const idSatAttr = String($claveSat.attr('data-id') ?? $claveSat.data('id') ?? '').trim();
    const textoSat = String($claveSat.val() || '').trim();
    const claveSat = idSatAttr || (textoSat.match(/^\d{8}/)?.[0] ?? textoSat);

    let perfilImpuesto = '';
    if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
        perfilImpuesto = String(window.CustomSelect.getValue('#select-perfil-impuesto') ?? '').trim();
    }
    if (!perfilImpuesto) {
        perfilImpuesto = String($('#select-perfil-impuesto').val() ?? '').trim();
    }

    let objetoImpuesto = '';
    if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
        objetoImpuesto = String(window.CustomSelect.getValue('#select-objeto-impuesto') ?? '').trim();
    }
    if (!objetoImpuesto) {
        objetoImpuesto = String($('#select-objeto-impuesto').val() ?? '').trim();
    }

    const unidadesSat = {};
    $('#contenedor-unidades-sat .js-unidad-sat-row').each(function () {
        const $fila = $(this);
        const $input = $fila.find('.js-unidad-sat-input');
        const presentacion = String($fila.attr('data-presentacion') || '').trim();
        const nombre = String($fila.find('.js-unidad-sat-nombre').text() || '').trim();

        const idCatalogo = String($input.attr('data-unidad-sat-id') ?? $input.attr('data-id') ?? $input.data('id') ?? '').trim();
        const textoInput = String($input.val() || '').trim();
        const codigoExtraido = textoInput.match(/^([A-Z0-9]{2,5})\b/i)?.[1]?.toUpperCase() ?? '';
        const claveUnidad = idCatalogo || codigoExtraido || textoInput.toUpperCase();

        if (presentacion) {
            unidadesSat[presentacion] = {
                nombre,
                clave_sat: claveUnidad,
                unidad_id: idCatalogo || null,
                texto: textoInput
            };
        }
    });

    const estadoFiscal = {
        clave_sat: claveSat,
        clave_sat_texto: textoSat,
        perfil_impuesto: perfilImpuesto,
        objeto_impuesto: objetoImpuesto,
        unidades_sat: unidadesSat
    };

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.fiscal = clonar(estadoFiscal, estadoFiscal);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.fiscal = clonar(estadoFiscal, estadoFiscal);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.fiscal = clonar(estadoFiscal, estadoFiscal);
    }

    return estadoFiscal;
}

function Escapar_HTML_Fiscal(texto = '') {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function Pintar_Select_Objetos_Impuesto() {
    const datosCombinados = Obtener_Datos_Borrador_Combinados_Fiscal();
    const objetoActual = String(
        datosCombinados.fiscal?.objeto_impuesto
        ?? $('#select-objeto-impuesto').val()
        ?? ''
    ).trim();

    if (typeof InsertarCustomSelect === 'function') {
        InsertarCustomSelect({
            contenedor: '#contenedor-objeto-impuesto',
            id: 'select-objeto-impuesto',
            placeholder: 'Selecciona un objeto de impuesto',
            valorInicial: objetoActual,
            opciones: [
                { value: '01', text: '01 · No objeto de impuesto' },
                { value: '02', text: '02 · Sí objeto de impuesto' },
                { value: '03', text: '03 · Sí objeto de impuesto y no obligado al desglose' },
                { value: '04', text: '04 · Sí objeto de impuesto y no causa impuesto' }
            ],
            buscador: false,
            onChange: () => {
                Sincronizar_Estado_Fiscal();
            }
        });
    }
}

function Pintar_Unidades_SAT_Empaque(empaqueData = null) {
    const $contenedor = $('#contenedor-unidades-sat');
    if (!$contenedor.length) return;

    let fuenteEmpaque = Obtener_Empaque_Local_Para_Fiscal(empaqueData);

    // Fallback: si aún no hay niveles en la variable global pero sí están pintados en el DOM del Paso 4
    if (!fuenteEmpaque || !Array.isArray(fuenteEmpaque.niveles) || !fuenteEmpaque.niveles.length) {
        const $filasDom = $('#contenedor-niveles-empaque .js-nivel-empaque');
        if ($filasDom.length) {
            const unidadBaseDom = String($('#empaque-unidad-base').val() || fuenteEmpaque?.unidad_base || 'PIEZA')
                .trim()
                .toUpperCase() || 'PIEZA';
            const nivelesDom = [];
            $filasDom.each(function (idx) {
                const $fila = $(this);
                const nombre = String($fila.find('.js-emp-nombre').val() || '').trim().toUpperCase();
                const cantidad = Number($fila.find('.js-emp-qty').val() || 0);
                const piezasTotal = Number($fila.find('.js-emp-piezas-total').val() || 0);
                if (nombre) {
                    nivelesDom.push({
                        nivel: idx + 1,
                        nombre,
                        cantidad,
                        piezas_total: piezasTotal
                    });
                }
            });
            fuenteEmpaque = {
                unidad_base: unidadBaseDom,
                niveles: nivelesDom
            };
        }
    }

    if (!fuenteEmpaque || typeof fuenteEmpaque !== 'object') return;

    const unidadBase = String(fuenteEmpaque.unidad_base || 'PIEZA').trim().toUpperCase() || 'PIEZA';
    const niveles = Array.isArray(fuenteEmpaque.niveles)
        ? fuenteEmpaque.niveles
            .slice()
            .sort((a, b) => Number(a?.nivel ?? 0) - Number(b?.nivel ?? 0))
        : [];

    const datosCombinados = Obtener_Datos_Borrador_Combinados_Fiscal();
    const valoresPrevios = {};
    const fuentesGuardadas = [
        datosCombinados.fiscal?.unidades_sat,
        window.datos?.fiscal?.unidades_sat,
        window.borradorProducto?.datos?.fiscal?.unidades_sat,
        window._estadoBorradorPayload?.fiscal?.unidades_sat,
        window._estadoBorradorJSON?.fiscal?.unidades_sat
    ];

    fuentesGuardadas.forEach((unidadesGuardadas) => {
        if (!unidadesGuardadas || typeof unidadesGuardadas !== 'object') return;
        Object.entries(unidadesGuardadas).forEach(([key, val]) => {
            if (!key) return;
            if (typeof val === 'object' && val !== null) {
                const textoGuardado = String(val.texto || val.clave_sat || '').trim();
                const idGuardado = String(val.unidad_id || '').trim();
                if (textoGuardado || idGuardado) {
                    valoresPrevios[key] = {
                        texto: textoGuardado || idGuardado,
                        id: idGuardado
                    };
                }
            } else if (val) {
                valoresPrevios[key] = {
                    texto: String(val).trim(),
                    id: ''
                };
            }
        });
    });

    $contenedor.find('.js-unidad-sat-row').each(function () {
        const $fila = $(this);
        const $inp = $fila.find('.js-unidad-sat-input');
        const key = $fila.attr('data-presentacion');
        const val = String($inp.val() || '').trim();
        const idPrev = String($inp.attr('data-unidad-sat-id') ?? $inp.attr('data-id') ?? '').trim();
        if (key && val) {
            valoresPrevios[key] = {
                texto: val,
                id: idPrev
            };
        }
    });

    const sugerir = (nombre) =>
        typeof Sugerir_Clave_Unidad_SAT === 'function'
            ? String(Sugerir_Clave_Unidad_SAT(nombre) || '').trim()
            : '';

    const presentaciones = [];

    niveles.forEach((niv, idx) => {
        const nombreNivel = String(niv?.nombre || `NIVEL ${idx + 1}`).trim().toUpperCase();
        const claveSlug = `nivel_${idx + 1}_${nombreNivel.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
        const piezasTotal = Number(niv?.piezas_total || 0);
        const equivTexto = piezasTotal > 0
            ? `1 ${nombreNivel} = ${piezasTotal.toLocaleString('es-MX')} ${unidadBase.toLowerCase()}`
            : `Nivel ${idx + 1} de empaque`;

        const previo = valoresPrevios[claveSlug];

        presentaciones.push({
            clave: claveSlug,
            nombre: nombreNivel,
            equiv: equivTexto,
            valorInput: previo ? previo.texto : sugerir(nombreNivel),
            unidadId: previo ? previo.id : ''
        });
    });

    const claveBase = `base_${unidadBase.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const previoBase = valoresPrevios[claveBase];

    presentaciones.push({
        clave: claveBase,
        nombre: unidadBase,
        equiv: `Unidad base (1 ${unidadBase} = 1 ${unidadBase.toLowerCase()})`,
        valorInput: previoBase ? previoBase.texto : sugerir(unidadBase),
        unidadId: previoBase ? previoBase.id : ''
    });

    const htmlFilas = presentaciones.map((p) => {
        const claveEsc = Escapar_HTML_Fiscal(p.clave);
        const nombreEsc = Escapar_HTML_Fiscal(p.nombre);
        const equivEsc = Escapar_HTML_Fiscal(p.equiv);
        const valorEsc = Escapar_HTML_Fiscal(p.valorInput);
        const idEsc = Escapar_HTML_Fiscal(p.unidadId);
        const inputId = `unidad-sat-${claveEsc}`;
        const attrDataId = idEsc ? ` data-id="${idEsc}" data-unidad-sat-id="${idEsc}"` : '';

        return `
            <div class="w-p-100 flex flex-wrap items-center justify-between p-3 rounded-8 col-gap-2 bg-gray-100 row-gap-2 nivel-empaque-row js-unidad-sat-row" data-presentacion="${claveEsc}">
                <div class="flex flex-column flex-1 min-w-0">
                    <span class="fw-700 fs-3 text-gray-900 js-unidad-sat-nombre">${nombreEsc}</span>
                    <span class="fw-600 fs-2 text-gray-500 js-unidad-sat-equiv">${equivEsc}</span>
                </div>
                <div class="flex items-center gap-2">
                    <label for="${inputId}" class="fs-2 fw-600 text-gray-600 m-0">Clave SAT</label>
                    <input type="text" id="${inputId}" name="unidades_sat[${claveEsc}]" class="w-150 h-40 input-mayus rounded-8 px-3 bg-white border-1 border-default fw-700 js-unidad-sat-input" list="lista-unidades-sat" value="${valorEsc}" placeholder="Ej. H87" autocomplete="off"${attrDataId}>
                </div>
            </div>
        `;
    });

    $contenedor.html(htmlFilas.join(''));
    Vincular_Autocompletado_Unidades_SAT();
    Sincronizar_Estado_Fiscal();
}

function Vincular_Autocompletado_Unidades_SAT() {
    const listaUnidades = Array.isArray(window.unidades)
        ? window.unidades.map((u) => {
            const idUnidad = String(u?.id ?? '').trim();
            const nombreUnidad = String(u?.nombre ?? '').trim();
            return {
                id: idUnidad,
                nombre: nombreUnidad,
                valor: nombreUnidad ? `${idUnidad} - ${nombreUnidad}` : idUnidad
            };
        })
        : [];

    if (!listaUnidades.length || typeof AutocompletarGenerico !== 'function') {
        return;
    }

    const $inputsUnidad = $('#contenedor-unidades-sat .js-unidad-sat-input');
    $inputsUnidad.removeAttr('maxlength');

    AutocompletarGenerico('#contenedor-unidades-sat .js-unidad-sat-input', listaUnidades, 'valor', false);

    $(document)
        .off('input.unidadSatAuto change.unidadSatAuto', '#contenedor-unidades-sat .js-unidad-sat-input')
        .on('input.unidadSatAuto change.unidadSatAuto', '#contenedor-unidades-sat .js-unidad-sat-input', function (e) {
            const $input = $(this);
            const idSel = String($input.attr('data-id') ?? $input.data('id') ?? '').trim();
            const textoVal = String($input.val() || '').trim();

            if (!textoVal) {
                $input.removeAttr('data-id data-unidad-sat-id data-unidad-sat-texto').removeData('id');
            } else if (idSel) {
                $input.attr('data-unidad-sat-id', idSel);
                $input.attr('data-unidad-sat-texto', textoVal);
            } else if (e.type === 'input') {
                $input.removeAttr('data-unidad-sat-id data-unidad-sat-texto');
            }

            Sincronizar_Estado_Fiscal();
        });
}
