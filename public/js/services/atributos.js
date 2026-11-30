window.AtributoManager = (function ($) {
    let opcionesGlobales = [];
    let configGlobal = {};
    let instanciaId = 'msc_' + Math.random().toString(36).substring(2, 9);
    let ultimoAtributoSeleccionado = null;

    const catalogoTiposDatos = [
        { codigo: "texto", etiqueta: "Texto Libre", requiere_opciones: false, requiere_unidad: false },
        { codigo: "textarea", etiqueta: "Párrafo / Texto Largo", requiere_opciones: false, requiere_unidad: false },
        { codigo: "numero", etiqueta: "Número / Cantidad", requiere_opciones: false, requiere_unidad: false },
        { codigo: "peso", etiqueta: "Peso", requiere_opciones: false, requiere_unidad: true, unidades_disponibles: ["kg", "g", "lb", "oz", "ton"] },
        { codigo: "volumen", etiqueta: "Volumen / Capacidad", requiere_opciones: false, requiere_unidad: true, unidades_disponibles: ["lt", "ml", "gal", "oz_fluida"] },
        { codigo: "longitud", etiqueta: "Longitud / Medida", requiere_opciones: false, requiere_unidad: true, unidades_disponibles: ["cm", "m", "mm", "pulg", "yd"] },
        { codigo: "seleccion", etiqueta: "Lista de Selección (Única)", requiere_opciones: true, requiere_unidad: false },
        { codigo: "seleccion_multiple", etiqueta: "Lista de Selección Múltiple", requiere_opciones: true, requiere_unidad: false },
        { codigo: "color", etiqueta: "Selector de Color", requiere_opciones: false, requiere_unidad: false },
        { codigo: "booleano", etiqueta: "Sí / No (Interruptor)", requiere_opciones: false, requiere_unidad: false },
        { codigo: "fecha", etiqueta: "Fecha de Caducidad / Vencimiento", requiere_opciones: false, requiere_unidad: false }
    ];

    const obtenerLimiteCaracteres = (attr, tipo) => {
        const limiteRaw = attr?.maxlength ?? attr?.longitud_maxima ?? attr?.limite_caracteres;
        const num = Number(limiteRaw);
        if (Number.isFinite(num) && num > 0) return Math.floor(num);
        return tipo === 'textarea' ? 500 : 255;
    };

    const plantillas = {
        renderizarCampo: function (id, label, tipo, limiteChars = 255) {
            const configTipo = catalogoTiposDatos.find(t => t.codigo === tipo) || { requiere_unidad: false, requiere_opciones: false };
            let htmlControl = '';

            if (tipo === 'color') {
                htmlControl = `
                    <div class="flex flex-wrap items-center gap-2 w-p-100" style="min-width: 0;">
                        <div class="flex-1 flex flex-wrap items-center gap-2 p-2 bg-slate-50/50 border border-slate-200/80 rounded-2xl min-h-[50px] transition-all" style="min-width: 160px;" id="contenedor-colores-${id}"></div>
                        <a class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40 btn-abrir-color-dinamico" data-target-id="${id}">
                            <i class="vf-ic_fluent_add_24_filled fs-6"></i>
                        </a>
                    </div>
                `;
            } else if (tipo === 'texto' || tipo === 'textarea') {
                const placeholderTexto = tipo === 'texto' ? 'Escribe aquí...' : 'Notas u observaciones...';
                htmlControl = `<textarea id="attr-campo-${id}" maxlength="${limiteChars}" class="form-control w-p-100 p-2 border border-slate-200 rounded-8 atributo-valor input-mayusculas-${id}" style="min-width: 0; max-width: 100%;" rows="3" placeholder="${placeholderTexto}"></textarea>`;
            } else if (tipo === 'numero') {
                htmlControl = `<input type="text" class="form-control w-p-100 p-2 border border-slate-200 rounded-8 atributo-valor input-decimales-numero-${id}" style="min-width: 0; max-width: 100%;" placeholder="0.00">`;
            } else if (tipo === 'booleano') {
                htmlControl = `
                    <div class="flex-1 flex flex-wrap items-center gap-2 p-2 bg-slate-50 border border-slate-200/80 rounded-8 justify-between" style="min-width: 0;">
                        <span class="fs-3 fw-600 text-slate-700" style="min-width: 0; overflow-wrap: anywhere;">Habilitar ${label}</span>
                        <label class="toggle-switch pointer shrink-0">
                            <input type="checkbox" class="atributo-toggle atributo-valor">
                            <div class="toggle-switch-background">
                                <div class="toggle-switch-handle"></div>
                            </div>
                        </label>
                    </div>
                `;
            } else if (tipo === 'fecha') {
                htmlControl = `<div class="w-p-100" style="min-width: 0; max-width: 100%;" id="contenedor-calendario-${id}"><input class="w-p-100" style="min-width: 0; max-width: 100%;" id="fecha-input-${id}"></div>`;
            } else if (configTipo.requiere_unidad) {
                htmlControl = `
                    <div class="w-p-100 flex flex-wrap items-center gap-2" style="min-width: 0;">
                        <div class="flex-1 flex items-center" style="flex: 1 1 140px; min-width: 120px;">
                            <input type="text" class="form-control w-p-100 p-2 border border-slate-200 rounded-8 atributo-valor input-decimales-unidad-${id}" style="min-width: 0; max-width: 100%;" placeholder="0.00">
                        </div>
                        <div class="flex items-center gap-2 h-40" style="flex: 1 1 130px; min-width: 120px; max-width: 100%;" id="contenedor-unidad-${id}"></div>
                    </div>
                `;
            } else if (configTipo.requiere_opciones) {
                htmlControl = `
                    <div class="flex flex-wrap items-center gap-2 w-p-100" style="min-width: 0;">
                        <div class="flex-1 flex flex-wrap items-center gap-2 p-2 bg-slate-50/50 border border-slate-200/80 rounded-2xl min-h-[50px] transition-all contenedor-opciones-dinamico" style="min-width: 160px;" id="contenedor-opciones-${id}"></div>
                        <a class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40 btn-agregar-opcion-modal" data-atributo-id="${id}">
                            <i class="vf-ic_fluent_add_24_filled fs-6"></i>
                        </a>
                    </div>
                `;
            }

            return `
                <div class="row-gap-0 flex flex-column atributo-item animate-fade-in mb-4 px-2" style="flex: 1 1 280px; max-width: 100%; min-width: 0; box-sizing: border-box;" data-atributo-id="${id}" data-tipo="${tipo}">
                    <label class="block mb-1 fs-3 fw-600 pl-2 text-slate-700" style="overflow-wrap: anywhere;">${label}</label>
                    <div class="flex items-center gap-2 w-p-100" style="min-width: 0;">
                        ${htmlControl}
                    </div>
                </div>
            `;
        }
    };

    $(document).ready(function () {
        if ($.messenger && typeof $.messenger.on === 'function') {
            $.messenger.on('nombre_atributo', function (data, sourceWindow, origin) {
                console.log(data);
                if (!data || !data.opcion) return;

                if (typeof ModalAPI !== 'undefined' && ModalAPI.cerrar) {
                    ModalAPI.cerrar();
                }

                if (ultimoAtributoSeleccionado) {
                    const opObj = opcionesGlobales.find(o => String(o.id) === String(ultimoAtributoSeleccionado));
                    if (opObj) {
                        if (!opObj.opciones) opObj.opciones = [];
                        opObj.opciones.push(data.opcion);
                    }

                    const $nuevoChip = $(`
                        <span class="rounded-8 bg-brand-soft p-2 text-brand-blue fw-600 fs-3 inline-flex items-center gap-2 shadow-xs h-30" style="max-width: 100%; overflow-wrap: anywhere;" data-valor="${data.opcion}">
                            ${data.opcion}
                            <button type="button" class="btn btn-option rounded-3xl p-1 btn-remover-opcion-chip shrink-0"><i class="ph ph-x"></i></button>
                        </span>
                    `);
                    $(`#contenedor-opciones-${ultimoAtributoSeleccionado}`).append($nuevoChip);
                    ultimoAtributoSeleccionado = null;
                }
            });
        }

        $(document).on('click', '.btn-remover-opcion-chip', function (e) {
            e.preventDefault();
            $(this).closest('span').remove();
        });

        $(document).on('click', '.btn-agregar-opcion-modal', function (e) {
            e.preventDefault();
            ultimoAtributoSeleccionado = $(this).data('atributo-id');

            if (typeof CrearVentanaIframe === 'function') {
                CrearVentanaIframe(
                    'Ingresar opción',
                    'input.php',
                    '380px',
                    true,
                    true,
                    function (iframeElement) {
                        let datos = {
                            label: 'Ingresa la opción',
                            placeholder: 'Ej. Escribe aquí...',
                            type_input: 'text',
                            evento: 'nombre_atributo',
                            mensajes: { vacio: 'Ingresa una opción válida', error: '' }
                        };
                        $.messenger.send(iframeElement, 'datos_iniciales', datos);
                    }
                );
            }
        });

        $(document).on('click', '.btn-abrir-color-dinamico', function (e) {
            e.preventDefault();
            const $el = $(this);
            const targetId = $el.data('target-id');

            ColorPickerService.abrir($el, function (colorHex) {
                if (colorHex) {
                    const $nuevoChip = $(`
                        <div class="rounded-xl shadow-md cursor-pointer transition-transform hover:scale-105 chip-color-agregado" style="
                            background-color: ${colorHex}; width: 30px; height: 30px; display: inline-block; border: 1px solid rgba(0,0,0,0.1);
                        " title="${colorHex}"></div>
                    `);
                    $(`#contenedor-colores-${targetId}`).append($nuevoChip);
                }
            }, '#0fbd52');
        });
    });

    return {
        init: function (configuracion) {
            configGlobal = $.extend({
                listaAtributos: [],
                contenedor: '#contenedor-atributos'
            }, configuracion);

            const $contenedor = $(configGlobal.contenedor);
            if (!$contenedor.length) return;

            $contenedor.css({
                display: 'flex',
                'flex-wrap': 'wrap',
                width: '100%',
                'box-sizing': 'border-box'
            });

            $contenedor.empty();

            opcionesGlobales = configGlobal.listaAtributos.map((attr, index) => {
                const idResuelto = attr.id || `attr_${instanciaId}_${index}`;
                const limiteResuelto = obtenerLimiteCaracteres(attr, attr.tipo);
                return {
                    ...attr,
                    id: idResuelto,
                    limiteCaracteres: limiteResuelto,
                    opciones: attr.opciones || []
                };
            });

            opcionesGlobales.forEach(attr => {
                const htmlCampo = plantillas.renderizarCampo(attr.id, attr.texto || attr.etiqueta, attr.tipo, attr.limiteCaracteres);
                $contenedor.append(htmlCampo);

                setTimeout(() => {
                    const configTipo = catalogoTiposDatos.find(t => t.codigo === attr.tipo) || {};

                    if (attr.tipo === 'texto' || attr.tipo === 'textarea') {
                        if (typeof InputService !== 'undefined' && typeof InputService.aMayusculas === 'function') {
                            InputService.aMayusculas(`.input-mayusculas-${attr.id}`);
                        }
                        if (window.ContadorCaracteresService && typeof window.ContadorCaracteresService.vincular === 'function') {
                            window.ContadorCaracteresService.vincular(`#attr-campo-${attr.id}`, attr.limiteCaracteres, {
                                claseContador: `js-contador-atributo-${attr.id}`,
                                forzarLimite: true,
                                resaltarCampo: true
                            });
                        }
                    }

                    if (typeof InputService !== 'undefined') {
                        if (attr.tipo === 'numero') {
                            InputService.numerosDecimales(`.input-decimales-numero-${attr.id}`, 2);
                        }
                        if (configTipo.requiere_unidad) {
                            let decimalesUnidad = (attr.tipo === 'peso') ? 3 : 2;
                            InputService.numerosDecimales(`.input-decimales-unidad-${attr.id}`, decimalesUnidad);
                        }
                    }

                    if (attr.tipo === 'fecha' && window.Calendario) {
                        Calendario.init({
                            tipo: 'single',
                            contenedor: `#contenedor-calendario-${attr.id}`,
                            idInput: `fecha-input-${attr.id}`,
                            orientacion: 'horizontal',
                            minDate: '2026-01-01',
                            maxDate: '2026-12-31'
                        });
                    }

                    if (configTipo.requiere_unidad && typeof InsertarCustomSelect === 'function') {
                        const opcionesUnidades = (configTipo.unidades_disponibles || []).map(u => ({ value: u, text: u }));
                        InsertarCustomSelect({
                            contenedor: `#contenedor-unidad-${attr.id}`,
                            id: `unidad-${attr.id}`,
                            placeholder: opcionesUnidades[0] ? opcionesUnidades[0].text : 'Unidad...',
                            opciones: opcionesUnidades,
                            buscador: false
                        });
                    }
                }, 50);
            });
        },

        obtenerValores: function () {
            let resultado = [];
            const $contenedor = $(configGlobal.contenedor);

            $contenedor.find('.atributo-item').each(function () {
                const $item = $(this);
                const id = $item.data('atributo-id');
                const tipo = $item.data('tipo');
                const opOriginal = opcionesGlobales.find(o => String(o.id) === String(id));
                const etiqueta = opOriginal ? (opOriginal.texto || opOriginal.etiqueta) : '';

                let valor = '';
                let unidad = null;
                const configTipo = catalogoTiposDatos.find(t => t.codigo === tipo) || {};

                if (tipo === 'texto' || tipo === 'textarea' || tipo === 'numero') {
                    valor = $item.find('.atributo-valor').val();
                } else if (configTipo.requiere_unidad) {
                    valor = $item.find('.atributo-valor').val();

                    const $unidadContainer = $item.find(`#contenedor-unidad-${id}`);
                    unidad = $unidadContainer.find('input[type="hidden"], select').val()
                        || $unidadContainer.find('.custom-select-input, .selected-value').val()
                        || $unidadContainer.find('.custom-select-text, .selected-text, .dropdown-toggle, .form-select').text().trim()
                        || $item.find(`input[id^="unidad-"]`).val()
                        || null;

                    if (!unidad || unidad === 'Unidad...' || unidad === '') {
                        unidad = null;
                    }
                } else if (tipo === 'booleano') {
                    valor = $item.find('.atributo-valor').is(':checked');
                } else if (tipo === 'fecha') {
                    valor = $item.find('input[id^="fecha-input-"]').val();
                } else if (tipo === 'seleccion' || tipo === 'seleccion_multiple') {
                    let opcionesRegistradas = [];
                    $item.find('.contenedor-opciones-dinamico span').each(function () {
                        opcionesRegistradas.push($(this).data('valor'));
                    });
                    valor = opcionesRegistradas;
                } else if (tipo === 'color') {
                    let colores = [];
                    $item.find('.chip-color-agregado').each(function () {
                        colores.push($(this).attr('title'));
                    });
                    valor = colores;
                }

                resultado.push({
                    id: id,
                    etiqueta: etiqueta,
                    tipo: tipo,
                    valor: valor,
                    unidad: unidad
                });
            });

            return resultado.filter(item => {
                if (item.valor === null || item.valor === undefined) return false;
                if (typeof item.valor === 'string' && item.valor.trim() === '') return false;
                if (typeof item.valor === 'number' && item.valor === 0) return false;
                if (typeof item.valor === 'boolean' && item.valor === false) return false;
                if (Array.isArray(item.valor) && item.valor.length === 0) return false;
                return true;
            });
        }
    };
})(jQuery);