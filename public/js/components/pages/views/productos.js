/* =============================================
    CONTROLADOR DEL MÓDULO PRODUCTOS
============================================= */
window.carga_inicial = true;
window.ProductosSelectionController = window.ProductosSelectionController || CrearSeleccionController('Productos');
window.filtrosAdicionales = window.filtrosAdicionales || {
    existencias: '',
    rango_precio: '',
    categoria: [],
    marca: [],
    sucursal_id: ''
};

const VISTAS_PRODUCTOS_VALIDAS = [
    'precios',
    'existencias',
    'ubicacion',
    'empaque',
    'detalle',
    'fiscal',
    'relacionados'
];

const VISTAS_CON_SELECTOR_SUCURSAL = ['existencias', 'ubicacion'];

const MAPA_TITULO_VISTA_PRODUCTOS = {
    'vista precios': 'precios',
    'vista existencias': 'existencias',
    'vista ubicación': 'ubicacion',
    'vista ubicacion': 'ubicacion',
    'vista empaque': 'empaque',
    'vista empaques': 'empaque',
    'vista detalle': 'detalle',
    'vista detalles': 'detalle',
    'vista fiscal': 'fiscal',
    'vista fiscales': 'fiscal',
    'vista relacionados': 'relacionados'
};

function NormalizarArregloFiltro(valor) {
    if (Array.isArray(valor)) {
        return valor.map((v) => String(v).trim()).filter(Boolean);
    }
    if (typeof valor === 'string' && valor.trim() !== '') {
        return valor.includes(',')
            ? valor.split(',').map((v) => v.trim()).filter(Boolean)
            : [valor.trim()];
    }
    return [];
}

function ResolverVistaProductos(candidata) {
    const limp = String(candidata || '').trim().toLowerCase();
    if (VISTAS_PRODUCTOS_VALIDAS.includes(limp)) return limp;

    const pref = String(
        window.PreferenciasUsuario?.vista_preferida_productos ??
        window.variablesMap?.vista_preferida_productos ??
        'precios'
    ).trim().toLowerCase();

    return VISTAS_PRODUCTOS_VALIDAS.includes(pref) ? pref : 'precios';
}

function ObtenerVistaProductosActiva() {
    const vista = ResolverVistaProductos(window.vista_tabla_productos || window.vista);
    window.vista_tabla_productos = vista;
    window.vista = vista;
    return vista;
}

if (!$('#pts-panel-fijo-gray200').length) {
    $('head').append(`
        <style id="pts-panel-fijo-gray200">
            :root {
                --gray-200: #e5e7eb;
            }
            .pts-sticky-col,
            .pts-sticky-producto,
            .pts-table thead th.pts-sticky-col,
            .pts-table thead th.pts-sticky-producto {
                background-color: var(--gray-200, #e5e7eb);
                border-right-color: var(--gray-200, #e5e7eb);
            }
        </style>
    `);
}

function InicializarSeleccionProductos() {
    if (!window.ProductosSelectionController || !window.SelectionBarService) return;

    const refrescarBarra = SelectionBarService.conectar(window.ProductosSelectionController, {
        entidad: 'productos',
        barra: '#barra-seleccion',
        contador: '#contador-container',
        contenedorBotones: '#acciones-masivas-container',
        botones: () => {
            const estadoActual = window.habilitado !== undefined ? parseInt(window.habilitado, 10) : 1;
            return (estadoActual === 0)
                ? (window.botones_opciones_deshabilitado || [])
                : (window.botones_opciones_habilitado || []);
        }
    });

    window.ProductosSelectionController.init({
        scope: $('#contenedor-resultados'),
        checkItemClass: '.check-item',
        tarjetaClass: '.card-universal',
        claseActiva: '.pts-row-active',
        checkAllId: 'check-item-all',
        onChange: refrescarBarra
    });
}

function SincronizarSeleccionProductos() {
    if (window.ProductosSelectionController && typeof window.ProductosSelectionController.sincronizarDOM === 'function') {
        window.ProductosSelectionController.sincronizarDOM();
    }
}

function LimpiarSeleccionProductos() {
    if (window.ProductosSelectionController && typeof window.ProductosSelectionController.limpiar === 'function') {
        window.ProductosSelectionController.limpiar();
    }
}

if ($.messenger && typeof $.messenger.on === 'function') {
    $.messenger.on('producto_editado', function (data) {
        if (data?.status === 'success') {
            if (window.ModalAPI && typeof window.ModalAPI.cerrar === 'function') {
                ModalAPI.cerrar();
            }
            if (typeof CargarProductos === 'function') {
                CargarProductos();
            }
        }
    });
}

$(document).off('datosListos.productos datosListos')
    .on('datosListos.productos datosListos', async (event, payload) => {
        if (window._moduloProductosInicializado) return;
        window._moduloProductosInicializado = true;

        window.filtrosAdicionales = {
            existencias: '',
            rango_precio: '',
            categoria: [],
            marca: [],
            sucursal_id: '',
            ...(window.filtrosAdicionales || {})
        };

        window.catalogosProductos = {
            categorias: Array.isArray(payload?.categorias)
                ? payload.categorias
                : (window.catalogosProductos?.categorias || []),
            marcas: Array.isArray(payload?.marcas)
                ? payload.marcas
                : (window.catalogosProductos?.marcas || []),
            sucursales: Array.isArray(payload?.sucursales)
                ? payload.sucursales
                : (window.catalogosProductos?.sucursales || [])
        };

        ObtenerVistaProductosActiva();

        // 0. Sincronizar parámetros de la URL, inputs, variables globales y MenuSelectorCheck
        if (window.UrlStateSyncService) {
            window.carga_inicial = false;
            const parametrosUrl = UrlStateSyncService.sincronizarUrlAInputs((params) => {
                if (params.buscar !== undefined) {
                    window.busqueda = String(params.buscar);
                    $('#buscador-productos').val(window.busqueda);
                }
                if (params.pagina !== undefined) {
                    const paginaInt = parseInt(params.pagina, 10);
                    if (!Number.isNaN(paginaInt) && paginaInt > 0) {
                        window.pagina = paginaInt;
                    }
                }
                if (params.registros !== undefined || params.registros_por_p !== undefined) {
                    const regInt = parseInt(params.registros ?? params.registros_por_p, 10);
                    if (!Number.isNaN(regInt) && regInt > 0) {
                        window.registrosPorPagina = regInt;
                    }
                }
                if (params.habilitado !== undefined) {
                    window.habilitado = String(params.habilitado);
                }
                if (params.existencias !== undefined) {
                    window.filtrosAdicionales.existencias = Array.isArray(params.existencias)
                        ? String(params.existencias[0] ?? '')
                        : String(params.existencias ?? '');
                }
                if (params.rango_precio !== undefined) {
                    window.filtrosAdicionales.rango_precio = Array.isArray(params.rango_precio)
                        ? String(params.rango_precio[0] ?? '')
                        : String(params.rango_precio ?? '');
                }
                if (params.categoria !== undefined) {
                    window.filtrosAdicionales.categoria = NormalizarArregloFiltro(params.categoria);
                }
                if (params.marca !== undefined) {
                    window.filtrosAdicionales.marca = NormalizarArregloFiltro(params.marca);
                }
                if (params.sucursal_id !== undefined) {
                    window.filtrosAdicionales.sucursal_id = Array.isArray(params.sucursal_id)
                        ? String(params.sucursal_id[0] ?? '')
                        : String(params.sucursal_id ?? '');
                }
                if (params.vista !== undefined) {
                    const vistaUrl = Array.isArray(params.vista) ? params.vista[0] : params.vista;
                    const vistaResuelta = ResolverVistaProductos(vistaUrl);
                    window.vista_tabla_productos = vistaResuelta;
                    window.vista = vistaResuelta;
                }
            });

            if (parametrosUrl && window.MenuSelectorCheck && typeof window.MenuSelectorCheck.setSeleccionesPorKey === 'function') {
                if (parametrosUrl.habilitado !== undefined && parametrosUrl.habilitado !== '') {
                    const estadoStr = String(parametrosUrl.habilitado) === '1' ? 'activo' : 'inactivo';
                    MenuSelectorCheck.setSeleccionesPorKey('f-estado', [estadoStr]);
                }
                if (parametrosUrl.existencias) {
                    const existenciasSel = Array.isArray(parametrosUrl.existencias)
                        ? [String(parametrosUrl.existencias[0])]
                        : [String(parametrosUrl.existencias)];
                    MenuSelectorCheck.setSeleccionesPorKey('f-existencias', existenciasSel);
                }
                if (parametrosUrl.rango_precio) {
                    const rangoSel = Array.isArray(parametrosUrl.rango_precio)
                        ? [String(parametrosUrl.rango_precio[0])]
                        : [String(parametrosUrl.rango_precio)];
                    MenuSelectorCheck.setSeleccionesPorKey('f-rango-precio', rangoSel);
                }
                if (parametrosUrl.categoria) {
                    MenuSelectorCheck.setSeleccionesPorKey('f-categoria', NormalizarArregloFiltro(parametrosUrl.categoria));
                }
                if (parametrosUrl.marca) {
                    MenuSelectorCheck.setSeleccionesPorKey('f-marca', NormalizarArregloFiltro(parametrosUrl.marca));
                }
            } else if (!parametrosUrl && window.habilitado === undefined) {
                window.habilitado = 1;
            }
        } else if (window.habilitado === undefined) {
            window.habilitado = 1;
        }

        // 1. Acordeón, botones de vista, sucursales (existencias y ubicación), selección y funciones base
        if (typeof InicializarAcordeonUniversal === 'function') {
            InicializarAcordeonUniversal();
        }

        InicializarBotonesVistaProductos();
        SincronizarVisibilidadSelectorSucursales();
        InicializarSeleccionProductos();
        await FuncionesInicialesProductos();

        if (window.FiltrosCarruselService && typeof window.FiltrosCarruselService.refrescar === 'function') {
            FiltrosCarruselService.refrescar();
        }

        // 2. Buscador Universal independiente para productos
        if (window.BuscadorUniversal) {
            BuscadorUniversal.crear({
                inputId: '#buscador-productos',
                btnResetId: '#btn-reset-buscador-productos',
                onSearch: (termino) => {
                    window.busqueda = termino !== undefined ? termino : ($('#buscador-productos').val() || '');
                    window.pagina = 1;
                    CargarProductos();
                }
            });
        }

        // 3. Carga inicial de productos
        window.pagina = window.pagina || 1;
        window.registrosPorPagina = window.registrosPorPagina || 25;
        window.busqueda = $('#buscador-productos').val() || window.busqueda || '';

        CargarProductos();
    });


/* =========================================================
   BOTONES DE VISTA, SUCURSALES Y CARGA PRINCIPAL
========================================================= */
function ExtraerVistaDesdeElemento($btn) {
    const vistaBtn = String($btn.attr('data-vista') || '').trim().toLowerCase();
    if (vistaBtn) return vistaBtn;

    const tituloKey = String($btn.attr('title') || '').trim().toLowerCase();
    const vistaTitulo = MAPA_TITULO_VISTA_PRODUCTOS[tituloKey] || '';
    if (vistaTitulo) {
        $btn.attr('data-vista', vistaTitulo);
    }
    return vistaTitulo;
}

function ActualizarEstadoVisualBotonesVista(vistaActiva) {
    const $botones = $('.btn-vista-producto[data-vista], a[title^="Vista "]');
    if (!$botones.length) return;

    const vistaResuelta = ResolverVistaProductos(vistaActiva);

    $botones.each(function () {
        const $btn = $(this);
        const vistaBtn = ExtraerVistaDesdeElemento($btn);
        const esActiva = vistaBtn === vistaResuelta;

        $btn
            .toggleClass('activo is-active active btn-primary', esActiva)
            .toggleClass('btn-ghost', !esActiva);
    });
}

function CambiarVistaProductos(nuevaVista) {
    const vistaNormalizada = String(nuevaVista || '').trim().toLowerCase();
    if (!VISTAS_PRODUCTOS_VALIDAS.includes(vistaNormalizada)) return;

    const vistaAnterior = ObtenerVistaProductosActiva();
    if (vistaAnterior !== vistaNormalizada) {
        LimpiarSeleccionProductos();
        window.productoSeleccionadoFila = null;
    }

    window.vista_tabla_productos = vistaNormalizada;
    window.vista = vistaNormalizada;

    if (typeof window.PreferenciasUsuario === 'object' && window.PreferenciasUsuario !== null) {
        window.PreferenciasUsuario.vista_preferida_productos = vistaNormalizada;
    }

    ActualizarEstadoVisualBotonesVista(vistaNormalizada);
    SincronizarVisibilidadSelectorSucursales();

    if (typeof CargarProductos === 'function') {
        CargarProductos();
    }
}

function InicializarBotonesVistaProductos() {
    ActualizarEstadoVisualBotonesVista(ObtenerVistaProductosActiva());

    $(document)
        .off('click.cambiarVistaProducto')
        .on('click.cambiarVistaProducto', '.btn-vista-producto, a[title^="Vista "]', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const vistaBtn = ExtraerVistaDesdeElemento($(this));
            if (!VISTAS_PRODUCTOS_VALIDAS.includes(vistaBtn)) return;

            CambiarVistaProductos(vistaBtn);
        });
}

function SincronizarVisibilidadSelectorSucursales(selector = '#contenedor-select-sucursales') {
    const $contenedor = $(selector);
    if (!$contenedor.length) return;

    const muestraSucursal = VISTAS_CON_SELECTOR_SUCURSAL.includes(ObtenerVistaProductosActiva());
    if (!muestraSucursal) {
        if (window.filtrosAdicionales && window.filtrosAdicionales.sucursal_id) {
            window.filtrosAdicionales.sucursal_id = '';
        }
        $contenedor.empty().addClass('d-none').hide();
        return;
    }

    $contenedor.removeClass('d-none').show();
    if (!$contenedor.find('#select-sucursales').length) {
        RenderizarSelectorSucursales(selector);
    }
}

function RenderizarSelectorSucursales(selector = '#contenedor-select-sucursales') {
    const $contenedor = $(selector);
    if (!$contenedor.length || typeof InsertarCustomSelect !== 'function') return;

    if (!VISTAS_CON_SELECTOR_SUCURSAL.includes(ObtenerVistaProductosActiva())) {
        $contenedor.empty().addClass('d-none').hide();
        return;
    }

    $contenedor.removeClass('d-none').show();

    const listaSucursales = Array.isArray(window.catalogosProductos?.sucursales)
        ? window.catalogosProductos.sucursales
        : [];

    const valorActual = String(window.filtrosAdicionales?.sucursal_id ?? '');

    const opciones = [
        {
            value: '',
            text: 'Todas las sucursales',
            selected: valorActual === ''
        },
        ...listaSucursales.map((suc) => {
            const idSucursal = String(suc.ID ?? suc.id ?? '');
            const nombreSucursal = String(suc.nombre ?? suc.Nombre ?? '');
            const tipoSucursal = suc.tipo ? ` (${suc.tipo})` : '';

            return {
                value: idSucursal,
                text: `${nombreSucursal}${tipoSucursal}`.trim(),
                selected: valorActual !== '' && valorActual === idSucursal
            };
        })
    ];

    $contenedor.empty();

    InsertarCustomSelect({
        contenedor: selector,
        id: 'select-sucursales',
        placeholder: 'Todas las sucursales',
        opciones,
        buscador: false,
        onChange: (sucursalId) => {
            window.filtrosAdicionales = window.filtrosAdicionales || {};
            window.filtrosAdicionales.sucursal_id = sucursalId ?? '';
            window.pagina = 1;

            if (typeof CargarProductos === 'function') {
                CargarProductos();
            }
        }
    });
}

function EjecutarRenderizadoVista(vistaActiva, contenedorId, listaDatos) {
    if (typeof window.RenderizarProductosPorVista === 'function') {
        window.RenderizarProductosPorVista(vistaActiva, contenedorId, listaDatos);
        return;
    }

    const mapaRenderers = {
        precios: window.RenderizarVistaPrecios,
        existencias: window.RenderizarVistaExistencias,
        ubicacion: window.RenderizarVistaUbicacion,
        empaque: window.RenderizarVistaEmpaque,
        detalle: window.RenderizarVistaDetalle,
        fiscal: window.RenderizarVistaFiscal,
        relacionados: window.RenderizarVistaRelacionados
    };

    const fn = mapaRenderers[vistaActiva];
    if (typeof fn === 'function') {
        if (vistaActiva === 'detalle' || vistaActiva === 'relacionados') {
            fn(listaDatos);
        } else {
            fn(contenedorId, listaDatos);
        }
    }
}

function CargarProductos() {
    try {
        if (typeof MostrarCargando === 'function') {
            MostrarCargando('Obteniendo información de productos...', false);
        }

        window.pagina = window.pagina || 1;
        window.registrosPorPagina = window.registrosPorPagina || 25;

        const valorInputBuscador = $('#buscador-productos').val();
        if (valorInputBuscador !== undefined) {
            window.busqueda = valorInputBuscador;
        }

        const vistaActiva = ObtenerVistaProductosActiva();
        const esVistaTarjetas = vistaActiva === 'detalle' || vistaActiva === 'relacionados';
        ActualizarEstadoVisualBotonesVista(vistaActiva);
        SincronizarVisibilidadSelectorSucursales();

        const filtros = {
            ...(window.filtrosAdicionales || {}),
            sucursal_id: VISTAS_CON_SELECTOR_SUCURSAL.includes(vistaActiva)
                ? (window.filtrosAdicionales?.sucursal_id || '')
                : '',
            habilitado: window.habilitado !== undefined ? window.habilitado : 1,
            buscar: window.busqueda || '',
            vista: vistaActiva
        };

        const orden = window.ordenProductos || {
            columna: 'ID',
            direccion: 'DESC'
        };

        Obtener_Productos_API(window.pagina, window.registrosPorPagina, filtros, orden)
            .then((response) => {
                console.log(response)
                if (typeof OcultarCargando === 'function') {
                    OcultarCargando();
                }

                if (!response || !response.ok) return;

                const listaDatos = response.data?.datos || [];
                const idsCrudos = response.data?.todos_los_ids || listaDatos.map((p) => p.ID || p.id);
                window.todosLosIdsFiltrados = idsCrudos.map((id) => String(id));

                const contenedorIdTabla = $('#contenedor-tabla-productos').length
                    ? 'contenedor-tabla-productos'
                    : 'contenedor-tarjetas';

                if (response.sinDatos || listaDatos.length === 0) {
                    if (window.carga_inicial) {
                        if (typeof Contenedor_No_Resultados === 'function') {
                            Contenedor_No_Resultados('No se encontraron productos', '#contenedor-principal');
                        }
                    } else {
                        if (typeof Contenedor_No_Resultados === 'function') {
                            Contenedor_No_Resultados('No se encontraron productos', '#contenedor-tarjetas');
                        }
                        if (!esVistaTarjetas && typeof ProductosTableService !== 'undefined') {
                            ProductosTableService.render(contenedorIdTabla, [], [], {
                                emptyMessage: 'No se encontraron productos',
                                selectable: false
                            });
                        }
                        $('#contenedor-resultados > div:first-child > div.w-p-100.h-30.flex').addClass('d-none');
                        $('#contenedor-paginador').addClass('d-none');
                    }

                    $('#contador-total').text('0 productos');
                } else {
                    $('#contenedor-resultados > div:first-child > div.w-p-100.h-30.flex').removeClass('d-none');
                    $('#contenedor-paginador').removeClass('d-none');
                    $('#contenedor-tarjetas').find('#contenedor-no-resultados').addClass('d-none');

                    if (response.data?.paginacion && window.PaginadorNumerosService) {
                        PaginadorNumerosService.render({
                            contenedor: '#contenedor-paginador',
                            paginacion: response.data.paginacion,
                            callbackPagina: (nuevaPagina) => {
                                window.pagina = nuevaPagina;
                                CargarProductos();
                            },
                            callbackRegistros: (nuevoLimite) => {
                                window.registrosPorPagina = parseInt(nuevoLimite, 10);
                                window.pagina = 1;
                                CargarProductos();
                            }
                        });
                    }

                    const totalRegistros = Number(response.data?.paginacion?.total ?? listaDatos.length);
                    $('#contador-total').text(`${totalRegistros} producto${totalRegistros === 1 ? '' : 's'}`);
                    EjecutarRenderizadoVista(vistaActiva, contenedorIdTabla, listaDatos);
                }

                SincronizarSeleccionProductos();
                window.carga_inicial = false;
            })
            .catch((error) => {
                console.error('Error al filtrar productos:', error);
                if (typeof OcultarCargando === 'function') {
                    OcultarCargando();
                }
                if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje('Ocurrió un error al cargar los productos', false, false, false);
                }
            });
    } catch (error) {
        console.error(error);
        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }
        if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('Ocurrió un error al cargar los productos', false, false, false);
        }
    }
}

async function FuncionesInicialesProductos() {
    const $toolbar = $('#viewer-toolbar');
    if (window.permiso_crear) {
        $toolbar.removeClass('d-none');
        if (window.CarouselButtonsNav && typeof botonesToolbarConfig !== 'undefined') {
            CarouselButtonsNav.render('#viewer-toolbar', botonesToolbarConfig);
        }
    } else {
        $toolbar.addClass('d-none');
    }

    if (Array.isArray(window.filtrosConfiguracionProductos)) {
        const categoriasLista = window.catalogosProductos?.categorias || [];
        const marcasLista = window.catalogosProductos?.marcas || [];

        const filtroCategoria = window.filtrosConfiguracionProductos.find((f) => f.id === 'f-categoria');
        if (filtroCategoria) {
            filtroCategoria.opciones = categoriasLista.map((cat) => ({
                id: String(cat.ID ?? cat.id),
                texto: String(cat.Nombre ?? cat.nombre ?? '')
            }));
        }

        const filtroMarca = window.filtrosConfiguracionProductos.find((f) => f.id === 'f-marca');
        if (filtroMarca) {
            filtroMarca.opciones = marcasLista.map((m) => ({
                id: String(m.ID ?? m.id),
                texto: String(m.Nombre ?? m.nombre ?? '')
            }));
        }
    }

    if (window.FiltrosCarruselService && Array.isArray(window.filtrosConfiguracionProductos)) {
        FiltrosCarruselService.render(
            '#contenedor-filtros',
            window.filtrosConfiguracionProductos,
            (filtroSeleccionado, idBtn) => {
                if (!filtroSeleccionado || !filtroSeleccionado.opciones) return;

                if (window.MenuSelectorCheck && typeof window.MenuSelectorCheck.cerrar === 'function') {
                    window.MenuSelectorCheck.cerrar();
                }

                let seleccionesActuales = [];
                if (window.MenuSelectorCheck && typeof window.MenuSelectorCheck.getSeleccionadosPorKey === 'function') {
                    seleccionesActuales = window.MenuSelectorCheck.getSeleccionadosPorKey(idBtn);
                }

                if (seleccionesActuales.length === 0) {
                    if (idBtn === 'f-estado') {
                        if (window.habilitado !== undefined && window.habilitado !== '') {
                            seleccionesActuales = [String(window.habilitado) === '1' ? 'activo' : 'inactivo'];
                        }
                    } else if (idBtn === 'f-existencias') {
                        seleccionesActuales = window.filtrosAdicionales?.existencias
                            ? [window.filtrosAdicionales.existencias]
                            : [];
                    } else if (idBtn === 'f-rango-precio') {
                        seleccionesActuales = window.filtrosAdicionales?.rango_precio
                            ? [window.filtrosAdicionales.rango_precio]
                            : [];
                    } else if (idBtn === 'f-categoria') {
                        seleccionesActuales = window.filtrosAdicionales?.categoria || [];
                    } else if (idBtn === 'f-marca') {
                        seleccionesActuales = window.filtrosAdicionales?.marca || [];
                    }
                }

                MenuSelectorCheck.abrir(`#${idBtn}`, filtroSeleccionado.opciones, {
                    multiple: filtroSeleccionado.config?.multiple ?? true,
                    buscador: filtroSeleccionado.config?.buscador ?? false,
                    contenedorTags: '#contenedor-tags-filtros',
                    seleccionados: seleccionesActuales,
                    onChange: (seleccionados) => {
                        window.filtrosAdicionales = window.filtrosAdicionales || {};

                        if (idBtn === 'f-estado') {
                            if (seleccionados.includes('activo')) {
                                window.habilitado = 1;
                            } else if (seleccionados.includes('inactivo')) {
                                window.habilitado = 0;
                            } else {
                                window.habilitado = undefined;
                            }
                            LimpiarSeleccionProductos();
                        } else if (idBtn === 'f-existencias') {
                            window.filtrosAdicionales.existencias = seleccionados[0] ?? '';
                        } else if (idBtn === 'f-rango-precio') {
                            window.filtrosAdicionales.rango_precio = seleccionados[0] ?? '';
                        } else if (idBtn === 'f-categoria') {
                            window.filtrosAdicionales.categoria = NormalizarArregloFiltro(seleccionados);
                        } else if (idBtn === 'f-marca') {
                            window.filtrosAdicionales.marca = NormalizarArregloFiltro(seleccionados);
                        }

                        window.pagina = 1;
                        if (typeof CargarProductos === 'function') {
                            CargarProductos();
                        }
                    }
                });
            }
        );
    }
}