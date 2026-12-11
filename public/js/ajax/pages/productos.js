$(document).off('app:inicializada').on('app:inicializada', async function () {
    try {
        // 1. Función auxiliar segura para evaluar permisos
        const verificarPermiso = (permiso) => {
            if (window.PermisosService && typeof window.PermisosService.tienePermiso === 'function') {
                return Boolean(window.PermisosService.tienePermiso(permiso));
            }
            return true;
        };

        // 2. Permisos globales del módulo de productos
        window.permiso_ver = verificarPermiso('ver_productos');
        window.permiso_editar = verificarPermiso('editar_productos');
        window.permiso_crear = verificarPermiso('crear_productos');
        window.permiso_eliminar = verificarPermiso('eliminar_productos');
        window.ver_costo = verificarPermiso('ver_costo');

        // 3. Vista preferida de productos con respaldo seguro
        const vistasValidas = ['precios', 'empaque', 'existencias', 'fiscal','detalle'];
        const vistaGuardada =
            window.PreferenciasUsuario?.vista_preferida_productos ??
            window.variablesMap?.vista_preferida_productos ??
            'precios';

        window.vista_tabla_productos = vistasValidas.includes(vistaGuardada)
            ? vistaGuardada
            : 'precios';

        // 4. Redirigir si no tiene permiso de consulta
        if (!window.permiso_ver) {
            window.location.href = '../../../pages/errores/no-permiso.php';
            return;
        }

        if (typeof MostrarCargando === 'function') {
            MostrarCargando('Obteniendo información de productos...', false);
        }

        // 5. Cargar catálogos necesarios en paralelo (categorías y marcas)
        const [respCategorias, respMarcas, respSucursales] = await Promise.all([
            window.AjaxService.enviar('../../../src/controllers/php/controllers/categorias.php', {
                accion: 'obtener_categorias'
            }),
            window.AjaxService.enviar('../../../src/controllers/php/controllers/marcas.php', {
                accion: 'obtener_marcas'
            }),
            window.AjaxService.enviar('../../../src/controllers/php/controllers/sucursales.php', {
                accion: 'obtener_sucursales'
            })
        ]);

        if (respCategorias?.ok === false) {
            throw new Error(respCategorias.mensaje || 'No se pudieron obtener las categorías.');
        }

        if (respMarcas?.ok === false) {
            throw new Error(respMarcas.mensaje || 'No se pudieron obtener las marcas.');
        }

        if (respSucursales?.ok === false) {
            throw new Error(respSucursales.mensaje || 'No se pudieron obtener las marcas.');
        }

        const extraerLista = (resp) => {
            if (Array.isArray(resp?.data)) return resp.data;
            if (Array.isArray(resp?.datos)) return resp.datos;
            if (Array.isArray(resp)) return resp;
            return [];
        };

        const categorias = extraerLista(respCategorias);
        const marcas = extraerLista(respMarcas);
        const sucursales=extraerLista(respSucursales)
      
        window.catalogosProductos = { categorias, marcas,sucursales };
        console.log(window.catalogosProductos)
        // 6. Notificar a los componentes del módulo que los datos están listos
        $(document).trigger('datosListos');
        
    } catch (error) {
        console.error('Error crítico al inicializar productos:', error);
        OcultarCargando()
        if (typeof MostrarMensaje === 'function') {
            MostrarMensaje(
                error?.message || 'Ocurrió un error inesperado al cargar los catálogos de productos.',
                false,
                false,
                false
            );
        }
    } 
});


/**
 * Obtiene los productos paginados desde la API y actualiza el estado cifrado de la URL
 * fusionando los parámetros previos y la vista activa.
 *
 * @param {number} pagina - Número de página actual.
 * @param {number|null} registrosPorPagina - Cantidad de registros por página.
 * @param {Object} filtros - Objeto con los filtros aplicados (ej. { buscar: '', habilitado: 1, sucursal_id: '' }).
 * @param {Object} orden - Objeto con el ordenamiento (ej. { columna: 'ID', direccion: 'DESC' }).
 * @returns {Promise} - Promesa con la respuesta del servidor.
 */
function Obtener_Productos_API(pagina = 1, registrosPorPagina = null, filtros = {}, orden = {}) {
    const paginaActual = parseInt(pagina, 10) > 0 ? parseInt(pagina, 10) : 1;
    const limiteRegistros = parseInt(registrosPorPagina || window.registrosPorPagina || 25, 10) || 25;
    const vistaActiva = filtros?.vista || window.vista_tabla_productos || window.vista || 'precios';

    const payload = {
        ...filtros,
        ...orden,
        vista: vistaActiva,
        pagina: paginaActual,
        registros: limiteRegistros,
        registros_por_p: limiteRegistros
    };

    // 1. Sincronizar y cifrar el estado actual en la URL del navegador fusionando con lo que ya existía
    if (window.UrlStateSyncService && typeof window.UrlStateSyncService.generarUrlConEstado === 'function') {
        const paramsPrevios = (typeof window.UrlStateSyncService.obtenerParametros === 'function')
            ? window.UrlStateSyncService.obtenerParametros() || {}
            : {};

        window.UrlStateSyncService.generarUrlConEstado({
            ...paramsPrevios,
            ...payload
        });
    }

    // 2. Enviar petición al controlador PHP de productos
    return AjaxService.enviar(
        '../../../src/controllers/php/controllers/productos.php',
        {
            accion: 'obtener_productos_paginados',
            ...payload
        },
        false
    );
}