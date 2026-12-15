async function Obtener_Datos_Iniciales() {
    try {
        const promesasBase = [
            ObtenerPermisosAPI(),
            ObtenerPreferenciasAPI(),
            ObtenerContactosAPI(),
            ObtenerMensajesNoLeidosAPI()
        ];

        // Ejecución limpia y en paralelo mediante Promise.allSettled
        const resultados = await Promise.allSettled(promesasBase);

        // 1. Validar permisos (índice 0)
        if (resultados[0].status === 'fulfilled') {
            console.log("Permisos cargados correctamente.");
        } else {
            console.error("Error crítico en la promesa de permisos:", resultados[0].reason);
        }

        // 2. Validar preferencias (índice 1)
        if (resultados[1].status === 'fulfilled') {
            console.log("Preferencias cargadas correctamente.");
        } else {
            console.error("Error crítico en la promesa de preferencias:", resultados[1].reason);
        }

        // 3. Validar contactos (índice 2)
        if (resultados[2].status === 'fulfilled') {
            console.log("Contactos cargados correctamente.");
        } else {
            console.error("Error crítico en la promesa de contactos:", resultados[2].reason);
        }

        // 4. Validar mensajes no leídos de inbox (índice 3)
        if (resultados[3].status === 'fulfilled') {
            console.log("Mensajes no leídos cargados correctamente.");
        } else {
            console.error("Error crítico en la promesa de mensajes no leídos:", resultados[3].reason);
        }

        return {
            permisos: resultados[0].status === 'fulfilled' ? resultados[0].value : [],
            preferencias: resultados[1].status === 'fulfilled' ? resultados[1].value : null,
            contactos: resultados[2].status === 'fulfilled' ? resultados[2].value : [],
            mensajesNoLeidos: resultados[3].status === 'fulfilled' ? resultados[3].value : []
        };
    } catch (error) {
        console.error("Error general en Obtener_Datos_Iniciales:", error);
        return {
            permisos: [],
            preferencias: null,
            contactos: [],
            mensajesNoLeidos: []
        };
    }
}