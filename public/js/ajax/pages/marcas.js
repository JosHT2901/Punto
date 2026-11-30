$.messenger.on('tipo_seleccionado', function (data, sourceWindow, origin) {
    const formato = typeof data === 'object' && data.formato ? data.formato : data;
    
    // Obtenemos la selección bruta del controlador de categorías
    const seleccionBruta = window.MarcasPaginaSelectionController ? window.MarcasPaginaSelectionController.getSeleccionados() : [];

    // Normalizamos: Aseguramos que sea un arreglo plano de IDs (por si devuelve objetos)
    const seleccion = seleccionBruta.map(item => {
        if (typeof item === 'object' && item !== null) {
            // Extrae la propiedad ID o id si es un objeto, o el primer valor disponible
            return item.ID || item.id || Object.values(item)[0];
        }
        return item;
    }).filter(id => id !== undefined && id !== null && id !== '');

    let url = '../../../src/controllers/php/controllers/marcas.php';
    let accion = 'exportar_marcas';

    console.log("IDs de categorías limpios a exportar:", seleccion); // Depuración en consola del navegador

    ExportacionService.exportar(url, accion, formato, { seleccion: seleccion });
});


$(document).off('app:inicializada').on('app:inicializada', function () {
    try {
        // Función auxiliar limpia y segura para evaluar permisos
        const verificarPermiso = (permiso) => {
            return window.PermisosService && typeof window.PermisosService.tienePermiso === 'function' ?
                PermisosService.tienePermiso(permiso) :
                true;
        };
        // Asignación de variables globales de permisos para categorías
        window.permiso_ver = verificarPermiso('ver_marcas');
        window.permiso_editar = verificarPermiso('editar_marcas');
        window.permiso_crear = verificarPermiso('crear_marcas');
        window.permiso_eliminar = verificarPermiso('eliminar_marcas');

        if (!permiso_ver) {
            return window.location.href = '../../../pages/errores/no-permiso.php';
        }

        if (typeof MostrarCargando === 'function') {
            MostrarCargando('Obteniendo información...', false);
        }

        // Disparar eventos pasando los datos obtenidos por si algún script los escucha
        $(document).trigger('datosListos.marcas');

        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }

    } catch (error) {
        console.error("Error crítico al inicializar las categorías:", error);

        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }

        if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('Ocurrió un error inesperado al cargar las categorías.', false, false, false);
        }
    }
});



/**
 * Obtiene las categorías paginadas desde la API y actualiza el estado cifrado de la URL fusionando los parámetros previos.
 * 
 * @param {number} pagina Número de página actual.
 * @param {number} registrosPorPagina Cantidad de registros por página.
 * @param {Object} filtros Objeto con los filtros aplicados.
 * @param {Object} orden Objeto con el ordenamiento.
 * @returns {Promise} Promesa con la respuesta del servidor.
 */
function Obtener_Marcas_API(pagina = 1, registrosPorPagina = null, filtros = {}, orden = {}) {
    const limiteRegistros = registrosPorPagina || window.registrosPorPagina || 50;
    console.log(window.registrosPorPagina)
    console.log("Filtros enviados:", filtros);
    console.log("Orden enviado:", orden);
    console.log("Registros por página usados:", limiteRegistros);

    // 1. Sincronizar y cifrar el estado actual en la URL del navegador fusionando con lo que ya existía
    if (window.UrlStateSyncService && typeof window.UrlStateSyncService.generarUrlConEstado === 'function') {
        const paramsPrevios = (typeof window.UrlStateSyncService.obtenerParametros === 'function') 
            ? window.UrlStateSyncService.obtenerParametros() || {} 
            : {};

        window.UrlStateSyncService.generarUrlConEstado({
            ...paramsPrevios, // Mantiene cualquier otro parámetro previo de la sesión
            pagina: pagina,
            registros: limiteRegistros,
            ...filtros,
            ...orden
        });
    }

    // 2. Usamos el método 'enviar' de nuestro AjaxService independiente apuntando al controlador de categorías
    return AjaxService.enviar(
        '../../../src/controllers/php/controllers/marcas.php', // URL del endpoint de categorías
        {
            accion: 'obtener_marcas_paginadas',
            pagina: pagina,
            registros_por_p: limiteRegistros,
            ...filtros, // Expande los filtros dinámicos del módulo
            ...orden    // Expande el ordenamiento
        },
        false // esFormData (false ya que enviamos un objeto plano)
    );
}

async function Deshabilitar_Marca_AJAX(id)
{
    
    try {
        MostrarCargando('Procesando solicitud...', false);

        // Llamada AJAX al controlador PHP (ajusta la acción según tu enrutador)
        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/marcas.php', {
            accion: 'eliminar_marca', // O la acción correspondiente en tu PHP
            id: id,
        });

        OcultarCargando();

        if (respuesta && respuesta.ok) {
            MostrarMensaje(respuesta.mensaje || 'Marca deshabilitada correctamente.', true, false, false);
            
            // Recargamos la vista o actualizamos la tabla según tu lógica
            setTimeout(() => {
                window.location.reload();
            }, 1000);
        } else {
            // Si el backend rechaza la acción por tener productos asociados
            const mensajeError = (respuesta && respuesta.mensaje) ? respuesta.mensaje : 'No se pudo completar la operación.';
            MostrarMensaje(mensajeError, false, true, false);
        }

    } catch (error) {
        OcultarCargando();
        console.error("Error al deshabilitar la marca:", error);
        
        let mensajeServidor = 'Ocurrió un error inesperado al conectar con el servidor.';
        if (error.response && error.response.mensaje) {
            mensajeServidor = error.response.mensaje;
        } else if (error.mensaje) {
            mensajeServidor = error.mensaje;
        }

        MostrarMensaje(mensajeServidor, false, true, false);
    }
}

async function Habilitar_Marca_AJAX(id)
{
    
    try {
        MostrarCargando('Procesando solicitud...', false);

        // Llamada AJAX al controlador PHP (ajusta la acción según tu enrutador)
        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/marcas.php', {
            accion: 'habilitar_marca', // O la acción correspondiente en tu PHP
            id: id
        });

        OcultarCargando();

        if (respuesta && respuesta.ok) {
            MostrarMensaje(respuesta.mensaje || 'Marca habilitada correctamente.', true, false, false);
            
            // Recargamos la vista o actualizamos la tabla según tu lógica
            setTimeout(() => {
                window.location.reload();
            }, 1000);
        } else {
            // Si el backend rechaza la acción por tener productos asociados
            const mensajeError = (respuesta && respuesta.mensaje) ? respuesta.mensaje : 'No se pudo completar la operación.';
            MostrarMensaje(mensajeError, false, true, false);
        }

    } catch (error) {
        OcultarCargando();
        console.error("Error al deshabilitar la categoría:", error);
        
        let mensajeServidor = 'Ocurrió un error inesperado al conectar con el servidor.';
        if (error.response && error.response.mensaje) {
            mensajeServidor = error.response.mensaje;
        } else if (error.mensaje) {
            mensajeServidor = error.mensaje;
        }

        MostrarMensaje(mensajeServidor, false, true, false);
    }
}


function HabilitarMarcasMasivos() {
    const seleccionados = window.MarcasPaginaSelectionController
        ? window.MarcasPaginaSelectionController.getSeleccionados()
        : [];

    if (!seleccionados || seleccionados.length === 0) {
        return typeof mostrarAlerta === 'function'
            ? mostrarAlerta('Selecciona al menos una marca', 270, false)
            : MostrarAlerta('Selecciona al menos una marca', 230, false);
    }

    HabilitarMarcas(seleccionados);
}

function HabilitarMarcas(idsSeleccionados) {
    const idsArray = Array.isArray(idsSeleccionados)
        ? idsSeleccionados
        : (idsSeleccionados !== null && idsSeleccionados !== undefined && idsSeleccionados !== ''
            ? [idsSeleccionados]
            : []);

    console.log("IDs a habilitar:", idsArray);

    if (idsArray.length === 0) {
        if (typeof mostrarAlerta === 'function') {
            mostrarAlerta('No se han seleccionado elementos para habilitar.', 270, false);
        } else if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('No se han seleccionado elementos para habilitar.', false, false, false);
        }
        return;
    }

    const esUnico = idsArray.length === 1;
    const mensaje = `¿Estás seguro de habilitar ${esUnico ? 'la marca' : 'las marcas'} seleccionada${esUnico ? '' : 's'}?`;

    HabilitarService.ejecutar('../../../src/controllers/php/controllers/marcas.php', 'habilitar_masivo_marcas', idsArray, {
        titulo: `¿Habilitar marca${esUnico ? '' : 's'}?`,
        mensaje: mensaje,
        icono: 'vf-ic_fluent_checkmark_circle_24_filled',
        confirmarText: 'Sí, habilitar',
        cancelarText: 'Cancelar',
        colorConfirmar: 'btn-primary',
        altura: 320,
        onSuccess: function (response) {
            const datos = (response && response.data) ? response.data : {};
            const stats = datos.stats || {};
            const procesados = (datos.results && Array.isArray(datos.results.processed)) ? datos.results.processed : [];
            const fallidos = (datos.results && Array.isArray(datos.results.failed)) ? datos.results.failed : [];

            const msgExito = esUnico
                ? 'Marca habilitada correctamente'
                : 'Marcas habilitadas correctamente';

            if (fallidos.length > 0 && procesados.length === 0) {
                const motivo = fallidos[0].reason || 'No se pudieron habilitar las marcas seleccionadas.';
                if (typeof mostrarAlerta === 'function') {
                    mostrarAlerta(motivo, 270, false);
                } else if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(motivo, false, false, false);
                }
            } else if (fallidos.length > 0) {
                const resumen = `${msgExito} (${stats.success ?? procesados.length}). ${stats.error ?? fallidos.length} omitida(s).`;
                if (typeof mostrarAlerta === 'function') {
                    mostrarAlerta(resumen, 270, false);
                } else if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(resumen, true, false, false);
                }
            } else {
                if (typeof mostrarAlerta === 'function') {
                    mostrarAlerta(msgExito, 270, false);
                } else if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(msgExito, true, false, false);
                }
            }

            setTimeout(() => {
                const idsAQuitar = procesados.length > 0
                    ? procesados.map(item => Number(item.id))
                    : idsArray.map(id => Number(id));

                idsAQuitar.forEach(id => {
                    $(`.card[data-id="${id}"]`).fadeOut(300, function () {
                        $(this).remove();
                    });
                });

                if (window.MarcasPaginaSelectionController && typeof window.MarcasPaginaSelectionController.limpiar === 'function') {
                    window.MarcasPaginaSelectionController.limpiar();
                }

                if (typeof CargarMarcas === 'function') {
                    CargarMarcas();
                }
            }, 1000);
        }
    });
}

function EliminarMarcasMasivos() {
    const seleccionados = window.MarcasPaginaSelectionController
        ? window.MarcasPaginaSelectionController.getSeleccionados()
        : [];

    if (!seleccionados || seleccionados.length === 0) {
        return typeof mostrarAlerta === 'function'
            ? mostrarAlerta('Selecciona al menos una marca', 270, false)
            : MostrarAlerta('Selecciona al menos una marca', 230, false);
    }

    EliminarMarcas(seleccionados);
}

function EliminarMarcas(idsSeleccionados) {
    const idsArray = Array.isArray(idsSeleccionados)
        ? idsSeleccionados
        : (idsSeleccionados !== null && idsSeleccionados !== undefined && idsSeleccionados !== ''
            ? [idsSeleccionados]
            : []);

    console.log("IDs a eliminar:", idsArray);

    if (idsArray.length === 0) {
        if (typeof mostrarAlerta === 'function') {
            mostrarAlerta('No se han seleccionado elementos para eliminar.', 270, false);
        } else if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('No se han seleccionado elementos para eliminar.', false, false, false);
        }
        return;
    }

    const esUnico = idsArray.length === 1;
    const mensaje = `¿Estás seguro de eliminar ${esUnico ? 'la marca' : 'las marcas'} seleccionada${esUnico ? '' : 's'}?`;

    EliminarService.ejecutar('../../../src/controllers/php/controllers/marcas.php', 'deshabilitar_masivo_marcas', idsArray, {
        titulo: `¿Eliminar marca${esUnico ? '' : 's'}?`,
        mensaje: mensaje,
        icono: 'vf-ic_fluent_question_24_filled',
        confirmarText: 'Sí, eliminar',
        cancelarText: 'Cancelar',
        colorConfirmar: 'btn-primary',
        altura: 320,
        onSuccess: function (response) {
            const datos = (response && response.data) ? response.data : {};
            const stats = datos.stats || {};
            const procesados = (datos.results && Array.isArray(datos.results.processed)) ? datos.results.processed : [];
            const fallidos = (datos.results && Array.isArray(datos.results.failed)) ? datos.results.failed : [];

            const msgExito = esUnico
                ? 'Marca eliminada correctamente'
                : 'Marcas eliminadas correctamente';

            if (fallidos.length > 0 && procesados.length === 0) {
                const motivo = fallidos[0].reason || 'No se pudieron eliminar las marcas seleccionadas (posiblemente tienen productos asociados).';
                if (typeof mostrarAlerta === 'function') {
                    mostrarAlerta(motivo, 270, false);
                } else if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(motivo, false, false, false);
                }
            } else if (fallidos.length > 0) {
                const resumen = `${msgExito} (${stats.success ?? procesados.length}). ${stats.error ?? fallidos.length} omitida(s) por estar en uso o ya inactivas.`;
                if (typeof mostrarAlerta === 'function') {
                    mostrarAlerta(resumen, 270, false);
                } else if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(resumen, true, false, false);
                }
            } else {
                if (typeof mostrarAlerta === 'function') {
                    mostrarAlerta(msgExito, 270, false);
                } else if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(msgExito, true, false, false);
                }
            }

            setTimeout(() => {
                const idsAQuitar = procesados.length > 0
                    ? procesados.map(item => Number(item.id))
                    : idsArray.map(id => Number(id));

                idsAQuitar.forEach(id => {
                    $(`.card[data-id="${id}"]`).fadeOut(300, function () {
                        $(this).remove();
                    });
                });

                if (window.MarcasPaginaSelectionController && typeof window.MarcasPaginaSelectionController.limpiar=== 'function') {
                    window.MarcasPaginaSelectionController.limpiar();
                }

                if (typeof CargarMarcas === 'function') {
                    CargarMarcas();
                }
            }, 1000);
        }
    });
}