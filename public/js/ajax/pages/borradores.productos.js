$(document).ready(function (e) {
    ObtenerBorradores();
});

async function ObtenerBorradores() {
    try {
        MostrarCargando('Cargando borradores...', false);
        const verificarPermiso = (permiso) => {
            return window.PermisosService && typeof window.PermisosService.tienePermiso === 'function' ?
                PermisosService.tienePermiso(permiso) :
                true;
        };

        // Asignación de variables globales de permisos
        window.permiso_eliminar= verificarPermiso('eliminar_productos');
        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/productos.php', {
            accion: 'obtener_borradores_usuario'
        });

        OcultarCargando();

        if (respuesta && respuesta.ok) {
            window.borradores = respuesta.data;
        } 
        $(document).trigger('datosListos.gestionBorradores');
        
    } catch (error) {
        OcultarCargando();
        console.error("Error al obtener borradores:", error);
        MostrarMensaje('Ocurrió un error al conectar con el servidor.', false, false, false);
    }
}

function Obtener_Total_Borradores_Restantes() {
    if (Array.isArray(window.borradores)) {
        return window.borradores.length;
    }
    if (window.borradores && Array.isArray(window.borradores.borradores)) {
        return typeof window.borradores.total === 'number'
            ? window.borradores.total
            : window.borradores.borradores.length;
    }
    return 0;
}

function Redirigir_Si_No_Hay_Borradores_Js(url = 'nuevo.producto.php') {
    if (Obtener_Total_Borradores_Restantes() === 0) {
        window.location.href = url;
        return true;
    }
    return false;
}

async function Eliminar_Borrador(id_borrador) {
    try {
        MostrarCargando('Eliminando borrador...', false);

        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/productos.php', {
            accion: 'eliminar_borrador',
            borrador_id: id_borrador
        });

        OcultarCargando();

        if (respuesta && respuesta.ok) {
            const idNum = Number(id_borrador);

            if (Array.isArray(window.borradores)) {
                window.borradores = window.borradores.filter(b => Number(b.ID ?? b.id) !== idNum);
            } else if (window.borradores && Array.isArray(window.borradores.borradores)) {
                const filtrados = window.borradores.borradores.filter(b => Number(b.ID ?? b.id) !== idNum);
                window.borradores.borradores = filtrados;
                window.borradores.total = filtrados.length;
                window.borradores.cantidad = filtrados.length;
            }

            MostrarMensaje('Borrador eliminado exitosamente', true, false, false);
            setTimeout(() => {
                if (typeof ModalAPI !== 'undefined' && typeof ModalAPI.cerrar === 'function') {
                    ModalAPI.cerrar();
                }
                if (!Redirigir_Si_No_Hay_Borradores_Js('nuevo.producto.php')) {
                    InicializarListaBorradores();
                }
            }, 1000);
        } else {
            const mensajeError = (respuesta && respuesta.mensaje) ? respuesta.mensaje : 'No se pudo eliminar el borrador.';
            if (typeof MostrarMensaje === 'function') {
                MostrarMensaje(mensajeError, false, false, false);
            }
        }
    } catch (error) {
        OcultarCargando();
        console.error("Error al eliminar borrador:", error);
        MostrarMensaje((error && (error.mensaje || error.message)) || 'Ocurrió un error al conectar con el servidor.', false, false, false);
    }
}

async function Eliminar_Borradores_Masivo(seleccion) {
    try {
        // Normalizar selección (soporta Set, Array o iterable)
        const listaSeleccion = seleccion instanceof Set
            ? Array.from(seleccion)
            : (Array.isArray(seleccion) ? seleccion : (seleccion ? Array.from(seleccion) : []));

        const idsEnviar = listaSeleccion
            .map(item => (typeof item === 'object' && item !== null) ? (item.id ?? item.ID) : item)
            .filter(val => val !== undefined && val !== null && String(val).trim() !== '');

        if (idsEnviar.length === 0) {
            MostrarMensaje('No se seleccionaron borradores para eliminar.', false, false, false);
            return;
        }

        MostrarCargando('Eliminando borradores seleccionados...', false);

        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/productos.php', {
            accion: 'eliminar_borradores_masivo',
            ids: idsEnviar
        });

        OcultarCargando();

        if (respuesta && respuesta.ok) {
            console.log(respuesta);

            // Extraer y mapear de forma segura los IDs numéricos desde los objetos procesados
            const procesadosRaw = (respuesta.data && respuesta.data.results && Array.isArray(respuesta.data.results.processed))
                ? respuesta.data.results.processed
                : [];

            const idsProcesados = procesadosRaw
                .map(item => (typeof item === 'object' && item !== null) ? parseInt(item.id ?? item.ID, 10) : parseInt(item, 10))
                .filter(idNum => Number.isInteger(idNum) && idNum > 0);

            // Filtrar la lista local eliminando los IDs procesados con éxito
            if (idsProcesados.length > 0) {
                if (Array.isArray(window.borradores)) {
                    window.borradores = window.borradores.filter(b => !idsProcesados.includes(parseInt(b.ID ?? b.id, 10)));
                } else if (window.borradores && Array.isArray(window.borradores.borradores)) {
                    const filtrados = window.borradores.borradores.filter(
                        b => !idsProcesados.includes(parseInt(b.ID ?? b.id, 10))
                    );
                    window.borradores.borradores = filtrados;
                    window.borradores.total = filtrados.length;
                    window.borradores.cantidad = filtrados.length;
                }
            }

            if (typeof BorradoresSelectionController !== 'undefined' && typeof BorradoresSelectionController.limpiar === 'function') {
                BorradoresSelectionController.limpiar();
            }
            $('#contenedor-acciones').empty();

            const mensajeExito = respuesta.mensaje || 'Proceso de eliminación masiva completado.';
            MostrarMensaje(mensajeExito, true, false, false);

            setTimeout(() => {
                if (typeof ModalAPI !== 'undefined' && typeof ModalAPI.cerrar === 'function') {
                    ModalAPI.cerrar();
                }
                console.log(window.borradores);

                if (Redirigir_Si_No_Hay_Borradores_Js('nuevo.producto.php')) {
                    return;
                }

                InicializarListaBorradores();

                // Abrir la ventana modal de Iframe con el reporte detallado del proceso
                if (typeof CrearVentanaIframe === 'function') {
                    CrearVentanaIframe(
                        'Información del proceso',
                        '../components/informacion.php',
                        '620px',
                        true,
                        true,
                        function (iframeElement) {
                            if (window.$ && $.messenger && typeof $.messenger.send === 'function') {
                                $.messenger.send(iframeElement, 'informacion', respuesta);
                            }
                        }
                    );
                }
            }, 1000);

        } else {
            const mensajeError = (respuesta && respuesta.mensaje) ? respuesta.mensaje : 'No se pudieron eliminar los borradores.';
            if (typeof MostrarMensaje === 'function') {
                MostrarMensaje(mensajeError, false, false, false);
            }
        }
    } catch (error) {
        OcultarCargando();
        console.error("Error al eliminar borradores masivos:", error);
        MostrarMensaje((error && (error.mensaje || error.message)) || 'Ocurrió un error al conectar con el servidor.', false, false, false);
    }
}