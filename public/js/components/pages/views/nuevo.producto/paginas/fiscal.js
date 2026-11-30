function Obtener_Empaque_Local_Para_Fiscal(empaqueData = null) {
    if (empaqueData && typeof empaqueData === 'object') {
        return empaqueData;
    }

    if (window.empaqueGlobal && typeof window.empaqueGlobal === 'object' && Array.isArray(window.empaqueGlobal.niveles)) {
        return {
            unidad_base: window.empaqueGlobal.unidad_base || 'PIEZA',
            niveles: window.empaqueGlobal.niveles.map((n, idx) => ({
                nivel: idx + 1,
                nombre: String(n?.nombre || '').trim().toUpperCase(),
                cantidad: Number(n?.cantidad) || 0,
                unidad_siguiente: String(n?.unidad_siguiente || window.empaqueGlobal.unidad_base || 'PIEZA').trim().toUpperCase(),
                piezas_total: Number(n?.piezas_total) || 0
            })),
            total_piezas_nivel_1: window.empaqueGlobal.total_piezas_nivel_1 ?? (window.empaqueGlobal.niveles[0]?.piezas_total ?? 0)
        };
    }

    return (
        window._estadoBorradorPayload?.empaque ??
        window.datos?.empaque ??
        window.borradorProducto?.datos?.empaque ??
        null
    );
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
    const valorActual =
        window._estadoBorradorPayload?.fiscal?.perfil_impuesto ??
        window.borradorProducto?.datos?.fiscal?.perfil_impuesto ??
        $('#select-perfil-impuesto').val() ??
        '';

    if (typeof InsertarCustomSelect === 'function') {
        InsertarCustomSelect({
            contenedor: '#contenedor-perfil-impuesto',
            id: 'select-perfil-impuesto',
            placeholder: 'Selecciona un perfil de impuesto',
            valorInicial: valorActual,
            opciones: listaPerfiles.map((item) => ({
                value: item.id,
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

    const perfil = listaPerfiles.find((item) => String(item?.id ?? '') === idStr) || null;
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

    const nombrePerfil = Escapar_HTML_Fiscal(perfil.nombre || `Perfil #${perfil.id}`);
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

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.fiscal = {
        ...estadoFiscal,
        unidades_sat: { ...unidadesSat }
    };

    if (window.datos && typeof window.datos === 'object') {
        window.datos.fiscal = {
            ...estadoFiscal,
            unidades_sat: { ...unidadesSat }
        };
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
    const objetoActual =
        window._estadoBorradorPayload?.fiscal?.objeto_impuesto ??
        window.borradorProducto?.datos?.fiscal?.objeto_impuesto ??
        $('#select-objeto-impuesto').val() ??
        '';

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

    // Recuperar valores previos (de _estadoBorradorPayload, window.datos, borradorProducto y del DOM actual)
    const valoresPrevios = {};
    const fuentesGuardadas = [
        window.datos?.fiscal?.unidades_sat,
        window.borradorProducto?.datos?.fiscal?.unidades_sat,
        window._estadoBorradorPayload?.fiscal?.unidades_sat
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

function Llenar_Datos_Informacion_Fiscal(fiscalData = null) {
    const fiscal = fiscalData && typeof fiscalData === 'object'
        ? fiscalData
        : (window.datos?.fiscal ?? window.borradorProducto?.datos?.fiscal ?? null);

    if (!fiscal || typeof fiscal !== 'object') {
        return false;
    }

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.fiscal = {
        ...fiscal,
        unidades_sat: fiscal.unidades_sat && typeof fiscal.unidades_sat === 'object'
            ? { ...fiscal.unidades_sat }
            : {}
    };

    // Clave SAT principal
    const claveSat = String(fiscal.clave_sat ?? '').trim();
    const textoSat = String(fiscal.clave_sat_texto || claveSat || '').trim();

    const $inputSat = $('#input-clave-sat');
    if ($inputSat.length) {
        $inputSat.val(textoSat);
        if (claveSat) {
            $inputSat.attr('data-id', claveSat).data('id', claveSat);
        } else {
            $inputSat.removeAttr('data-id').removeData('id');
        }
    }

    // Perfil de impuesto y detalle
    const perfilImpuesto = String(fiscal.perfil_impuesto ?? '').trim();
    if (perfilImpuesto) {
        if (window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
            window.CustomSelect.setValue('#contenedor-perfil-impuesto', perfilImpuesto);
            window.CustomSelect.setValue('#select-perfil-impuesto', perfilImpuesto);
        }
        $('#select-perfil-impuesto').val(perfilImpuesto);
    }
    if (typeof Pintar_Detalle_Perfil_Impuesto === 'function') {
        Pintar_Detalle_Perfil_Impuesto(perfilImpuesto || null);
    }

    // Objeto de impuesto
    const objetoImpuesto = String(fiscal.objeto_impuesto ?? '').trim();
    if (objetoImpuesto) {
        if (window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
            window.CustomSelect.setValue('#contenedor-objeto-impuesto', objetoImpuesto);
            window.CustomSelect.setValue('#select-objeto-impuesto', objetoImpuesto);
        }
        $('#select-objeto-impuesto').val(objetoImpuesto);
    }

    // Repintar filas de unidades SAT desde window.empaqueGlobal / empaque actual
    if (typeof Pintar_Unidades_SAT_Empaque === 'function') {
        Pintar_Unidades_SAT_Empaque(Obtener_Empaque_Local_Para_Fiscal());
    }

    // Asignar valor y data-id en cada input .js-unidad-sat-input
    const unidadesGuardadas = fiscal.unidades_sat && typeof fiscal.unidades_sat === 'object'
        ? fiscal.unidades_sat
        : {};

    $('#contenedor-unidades-sat .js-unidad-sat-row').each(function () {
        const $fila = $(this);
        const $inputUnidad = $fila.find('.js-unidad-sat-input');
        const presentacion = String($fila.attr('data-presentacion') || '').trim();
        const guardada = unidadesGuardadas[presentacion];

        if (!guardada || !$inputUnidad.length) return;

        const textoUnidad = typeof guardada === 'object'
            ? String(guardada.texto || guardada.clave_sat || guardada.unidad_id || '').trim()
            : String(guardada).trim();

        const idUnidad = typeof guardada === 'object'
            ? String(guardada.unidad_id || guardada.clave_sat || '').trim()
            : String(guardada).trim();

        if (textoUnidad) {
            $inputUnidad.val(textoUnidad);
        }

        if (idUnidad) {
            $inputUnidad
                .attr('data-id', idUnidad)
                .attr('data-unidad-sat-id', idUnidad)
                .data('id', idUnidad);
        } else {
            $inputUnidad
                .removeAttr('data-id data-unidad-sat-id')
                .removeData('id');
        }
    });

    if (typeof Sincronizar_Estado_Fiscal === 'function') {
        Sincronizar_Estado_Fiscal();
    }

    return true;
}