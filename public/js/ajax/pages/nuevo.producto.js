// --- Helper interno para normalizar respuestas de la API ---
function ExtraerDatosRespuesta(respuesta, valorPorDefecto) {
    if (!respuesta || respuesta.ok === false) {
        return valorPorDefecto;
    }
    return respuesta.data !== undefined && respuesta.data !== null
        ? respuesta.data
        : valorPorDefecto;
}

// --- 1. Funciones individuales para cada petición (reutilizables) ---

async function ObtenerCategoriasAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/categorias.php',
            { accion: 'obtener_categorias' }
        );
        return ExtraerDatosRespuesta(respuesta, []);
    } catch (error) {
        console.error("Error al obtener categorías:", error);
        return [];
    }
}

async function ObtenerMarcasAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/marcas.php',
            { accion: 'obtener_marcas' }
        );
        return ExtraerDatosRespuesta(respuesta, []);
    } catch (error) {
        console.error("Error al obtener marcas:", error);
        return [];
    }
}

async function ObtenerSkuAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/codigos.php',
            { accion: 'generar_sku' }
        );
        return ExtraerDatosRespuesta(respuesta, '');
    } catch (error) {
        console.error("Error al generar SKU:", error);
        return '';
    }
}

async function ObtenerImpuestosAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/impuestos.php',
            { accion: 'obtener_esquemas_fiscales' }
        );
        return ExtraerDatosRespuesta(respuesta, []);
    } catch (error) {
        console.error("Error al obtener impuestos:", error);
        return [];
    }
}

async function ObtenerSucursalesAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/sucursales.php',
            { accion: 'obtener_sucursales' }
        );
        return ExtraerDatosRespuesta(respuesta, []);
    } catch (error) {
        console.error("Error al obtener sucursales:", error);
        return [];
    }
}

async function ObtenerAtributosAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/categorias.php',
            { accion: 'obtener_atributos_por_categorias' }
        );
        console.log(respuesta)
        return ExtraerDatosRespuesta(respuesta, []);
    } catch (error) {
        console.error("Error al obtener atributos:", error);
        return [];
    }
}

async function ObtenerProductosAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/productos.php',
            { accion: 'obtener_codigos_productos' }
        );
        return ExtraerDatosRespuesta(respuesta, []);
    } catch (error) {
        console.error("Error al obtener productos:", error);
        return [];
    }
}

async function ObtenerAjustesAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/ajustes.php',
            { accion: 'obtener_variables' }
        );

        console.log(respuesta);

        if (!respuesta || respuesta.ok === false) {
            return {};
        }

        const listaAjustes = Array.isArray(respuesta?.data?.variables)
            ? respuesta.data.variables
            : (Array.isArray(respuesta?.data) ? respuesta.data : []);

        const ajustesObjeto = {};
        for (const item of listaAjustes) {
            if (item && typeof item.v_clave === 'string' && item.v_clave.trim() !== '') {
                ajustesObjeto[item.v_clave] = item.v_valor ?? '';
            }
        }

        return ajustesObjeto;
    } catch (error) {
        console.error("Error al obtener ajustes:", error);
        return {};
    }
}

function ResolverIdBorradorDesdeUrl() {
    try {
        const urlParams = new URLSearchParams(window.location.search);
        const token = urlParams.get('token');
        if (!token || typeof Descifrar_Payload !== 'function') {
            return null;
        }
        return Descifrar_Payload(token) || null;
    } catch (error) {
        console.warn("No se pudo descifrar el token de borrador:", error);
        return null;
    }
}

// --- 2. Función contenedora principal robusta con Promise.allSettled ---

async function CargarDatosIniciales(dispararEvento = true) {
    try {
        if (typeof MostrarCargando === 'function') {
            MostrarCargando('Obteniendo información...', false);
        }

        const IdBorrador = ResolverIdBorradorDesdeUrl();
        console.log("ID Borrador detectado:", IdBorrador);

        const promesasBase = [
            ObtenerCategoriasAPI(),
            ObtenerMarcasAPI(),
            IdBorrador ? Promise.resolve('') : ObtenerSkuAPI(),
            typeof CargarJSON === 'function' ? CargarJSON('../../../src/json/data/claves_producto.json') : Promise.resolve([]),
            ObtenerImpuestosAPI(),
            ObtenerAtributosAPI(),
            ObtenerSucursalesAPI(),
            ObtenerProductosAPI(),
            typeof CargarJSON === 'function' ? CargarJSON('../../../src/json/data/unidades.json') : Promise.resolve([]),
            ObtenerAjustesAPI()
        ];

        if (IdBorrador) {
            promesasBase.push(
                window.AjaxService.enviar(
                    '../../../src/controllers/php/controllers/productos.php',
                    {
                        accion: 'obtener_detalle_borrador',
                        id_borrador: IdBorrador
                    }
                )
            );
        }

        const resultados = await Promise.allSettled(promesasBase);
        console.log(resultados);

        window.categorias = resultados[0].status === 'fulfilled' && Array.isArray(resultados[0].value) ? resultados[0].value : [];
        window.marcas = resultados[1].status === 'fulfilled' && Array.isArray(resultados[1].value) ? resultados[1].value : [];
        window.sku = resultados[2].status === 'fulfilled' ? (resultados[2].value || '') : '';
        window.claves_productos = resultados[3].status === 'fulfilled' && Array.isArray(resultados[3].value) ? resultados[3].value : [];
        window.impuestos = resultados[4].status === 'fulfilled' && Array.isArray(resultados[4].value) ? resultados[4].value : [];
        window.atributos = resultados[5].status === 'fulfilled' && Array.isArray(resultados[5].value) ? resultados[5].value : [];
        window.sucursales = resultados[6].status === 'fulfilled' && Array.isArray(resultados[6].value) ? resultados[6].value : [];
        window.productos = resultados[7].status === 'fulfilled' && Array.isArray(resultados[7].value) ? resultados[7].value : [];
        window.unidades = resultados[8].status === 'fulfilled' && Array.isArray(resultados[8].value) ? resultados[8].value : [];
        window.ajustes = resultados[9].status === 'fulfilled' && resultados[9].value && typeof resultados[9].value === 'object'
            ? resultados[9].value
            : {};

            console.log('Datos iniciales listos:', {
                categorias: window.categorias,
                marcas: window.marcas,
                sku: window.sku,
                clavesSat: window.claves_productos,
                impuestos: window.impuestos,
                atributos: window.atributos,
                sucursales: window.sucursales,
                productos: window.productos,
                unidades: window.unidades,
                ajustes: window.ajustes,
                idBorrador: IdBorrador
            });

        if (IdBorrador && resultados[10]) {
            const respBorrador = resultados[10].status === 'fulfilled' ? resultados[10].value : null;
            window.borradorProducto = ExtraerDatosRespuesta(respBorrador, null);
        } else {
            window.borradorProducto = null;
        }

        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }

        if (window.categorias === 0) {
            MostrarMensajeConAccion(
                'Primero crea una categoría',
                false,
                290,
                false,
                false,
                {
                    botonTexto: 'Crear categoría',
                    accionBoton: 'gestionar.categoria.php'
                }
            );
            return false;
        }

        if (window.impuestos === 0) {
            MostrarMensajeConAccion(
                'Primero crea un impuesto',
                false,
                290,
                false,
                false,
                {
                    botonTexto: 'Crear impuesto',
                    accionBoton: 'gestionar.esquema.impuesto.php'
                }
            );
            return false;
        }

        if (window.sucursales === 0) {
            MostrarMensajeConAccion(
                'Primero crea una sucursal',
                false,
                290,
                false,
                false,
                {
                    botonTexto: 'Crear sucursal',
                    accionBoton: 'gestionar.sucursal.php'
                }
            );
            return false;
        }

        if (dispararEvento) {
            $(document).trigger('datosListos.nuevo_producto');
        }

        return true;
    } catch (error) {
        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }
        console.error("Error crítico al obtener los datos iniciales:", error);
        if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('No se pudieron cargar algunos datos iniciales.', false, false, false);
        }
        return false;
    }
}

// --- 3. Generación de Código de Barras con manejo robusto ---

async function Generar_Codigo_Barras() {
    try {
        if (typeof MostrarCargando === 'function') {
            MostrarCargando('Generando código...', false);
        }

        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/codigos.php',
            { accion: 'generar_codigo_barras' }
        );

        console.log(respuesta);

        if (respuesta && respuesta.ok) {
            if (typeof OcultarCargando === 'function') {
                OcultarCargando();
            }
            return respuesta.data;
        }

        throw new Error(respuesta?.mensaje || 'No se pudo generar el código de barras.');
    } catch (error) {
        console.error("Error al generar el código de barras:", error);

        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }

        const mensajeServidor = error?.response?.mensaje || error?.message || (typeof error === 'string' ? error : '');
        const palabrasClave = ['duplicado', 'existe', 'obligatorio', 'generar', 'código', 'permiso'];
        const esControlado = palabrasClave.some(palabra => mensajeServidor.toLowerCase().includes(palabra));

        if (typeof MostrarMensaje === 'function') {
            if (mensajeServidor && esControlado) {
                MostrarMensaje(mensajeServidor, false, true, false);
            } else {
                MostrarMensaje('Ocurrió un error inesperado al generar el código de barras.', false, false, false);
            }
        }

        return null;
    }
}

// --- 4. Inicialización al cargar el DOM ---
$(document).ready(async function () {
    await CargarDatosIniciales(true);
});