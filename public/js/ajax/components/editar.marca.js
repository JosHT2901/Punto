$(document).ready(async function () {
    window.informacion_marca = null;
    window.listado_marcas = [];

    try {
        if (typeof esperarDatosIniciales === 'function') {
            await esperarDatosIniciales();
        } else if (window.esperarDatosIniciales instanceof Promise) {
            await window.esperarDatosIniciales;
        }

        if (typeof MostrarCargando === 'function') {
            MostrarCargando('Obteniendo información...', false);
        }

        const idMarca = parseInt(String(window.id_marca ?? '').trim(), 10);

        const peticionMarca = (Number.isInteger(idMarca) && idMarca > 0)
            ? window.AjaxService.enviar(
                '../../../src/controllers/php/controllers/marcas.php',
                {
                    accion: 'obtener_informacion_marca',
                    marca_id: idMarca
                }
            )
            : Promise.resolve(null);

        const peticionMarcas = window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/marcas.php',
            {
                accion: 'obtener_marcas'
            }
        );

        const [respuestaMarca, respuestaMarcas] = await Promise.all([
            peticionMarca,
            peticionMarcas
        ]);

        if (respuestaMarca && respuestaMarca.exito !== false && respuestaMarca.ok !== false) {
            window.informacion_marca = respuestaMarca.data ?? respuestaMarca.datos ?? null;
        }

        if (respuestaMarcas && respuestaMarcas.exito !== false && respuestaMarcas.ok !== false) {
            const lista = respuestaMarcas.data ?? respuestaMarcas.datos ?? [];
            window.listado_marcas = Array.isArray(lista) ? lista : [];
        }

        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }

        $(document).trigger('datosListos.editar_marca');

    } catch (error) {
        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }

        console.error('Error al cargar información de marcas:', error);

        if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('Ocurrió un error inesperado', false, false, false);
        }
    }
});

async function Guardar_Edicion_Marca(payload)
{
    try {
        MostrarCargando('Procesando información...', false); 

        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/marcas.php', payload);

        OcultarCargando();

        if (respuesta && respuesta.ok) {
            MostrarMensaje(respuesta.mensaje || 'Información guardada correctamente', true, false,false);
            setTimeout(() => {
                $.messenger.send(
                    window.parent,                // Ventana padre
                    'marca_editado',         // Nombre de la acción
                    { status: 'success', mensaje: 'Proceso completado', accion: window.accion },
                    '*'
                );
            }, 1000);
         
        } else {
            MostrarMensaje(respuesta.mensaje || 'No se pudo completar la operación.', false, false, false);
        }

    } catch (error) {
        OcultarCargando();
        console.error("Error al guardar la información del usuario:", error.mensaje || error);
        MostrarMensaje('Ocurrió un error inesperado al conectar con el servidor.', false, false, false);
    }
}