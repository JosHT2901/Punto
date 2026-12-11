$(document).off('app:inicializada').on('app:inicializada', async function () {
    if (typeof MostrarCargando === 'function') {
        MostrarCargando('Obteniendo información...', false);
    }

    // Aseguramos un respaldo limpio en la variable global
    window.ListaSucursales = window.ListaSucursales || [];
    window.sucursales = window.ListaSucursales;

    try {
        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/sucursales.php', {
            accion: 'obtener_sucursales'
        });

        if (respuesta && (respuesta.ok || respuesta.success === true)) {
            const datos = respuesta.data || respuesta.datos || [];

            // Asignamos el arreglo de sucursales a las variables globales
            window.ListaSucursales = Array.isArray(datos) ? datos : (datos.sucursales || []);
            window.sucursales = window.ListaSucursales; // Compatibilidad por si otro script usa window.sucursales

            $(document).trigger('datosListos.sucursales', [window.ListaSucursales]);
            $(document).trigger('datosListos.preferencias');
        } else {
            const mensaje = respuesta?.mensaje || respuesta?.error || 'No se pudieron obtener las sucursales.';
            if (typeof MostrarAlerta === 'function') {
                MostrarAlerta(mensaje, 300, false);
            } else if (typeof MostrarMensaje === 'function') {
                MostrarMensaje(mensaje, false, false, false);
            }
            $(document).trigger('datosListos.sucursales', [window.ListaSucursales]);
            $(document).trigger('datosListos.preferencias');
        }
    } catch (err) {
        console.error("Error al obtener las sucursales:", err);
        if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('Ocurrió un error al obtener la información', false, false, false);
        }
        $(document).trigger('datosListos.sucursales', [window.ListaSucursales]);
        $(document).trigger('datosListos.preferencias');
    } finally {
        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }
    }
});

async function Guardar_Preferencias(datosPreferencias) {
    if (typeof MostrarCargando === 'function') {
        MostrarCargando('Guardando preferencias...', false);
    }

    try {
        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/preferencias.php', {
            accion: 'guardar_preferencias_usuario',
            preferencias: datosPreferencias
        });

        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }

        if (respuesta && (respuesta.ok || respuesta.success === true)) {
            window.PreferenciasUsuario = {
                ...(window.PreferenciasUsuario || {}),
                ...datosPreferencias
            };

            if (typeof MostrarMensaje === 'function') {
                MostrarMensaje('Preferencias guardadas correctamente', true, false, false);
            }

            setTimeout(() => {
                if (typeof ModalAPI !== 'undefined' && typeof ModalAPI.cerrar === 'function') {
                    ModalAPI.cerrar();
                }
                window.location.reload();
            }, 1000);

            return respuesta;
        }

        const mensajeError = respuesta?.mensaje || respuesta?.error || 'No se pudieron guardar las preferencias.';
        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(mensajeError, 300, false);
        } else if (typeof MostrarMensaje === 'function') {
            MostrarMensaje(mensajeError, false, false, false);
        }
        return respuesta || { ok: false, success: false };
    } catch (error) {
        console.error("Error al guardar preferencias:", error);
        if (typeof OcultarCargando === 'function') {
            OcultarCargando();
        }
        if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('Ocurrió un error inesperado al guardar.', false, false, false);
        }
        return { ok: false, success: false, error };
    }
}