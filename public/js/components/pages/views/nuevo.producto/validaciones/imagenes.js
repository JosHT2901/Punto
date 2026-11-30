function Validacion_Imagenes() {
    const gestor = window.gestorGaleriaProducto;
    const imagenes = (gestor && typeof gestor.getAllData === 'function')
        ? (gestor.getAllData() || [])
        : [];

    if (imagenes.length === 0) {
        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta('Carga por lo menos una imagen', 230, false);
        }
        return false; // ⛔️ Detiene el avance del acordeón
    }

    // Solo enviamos en el JSON las imágenes que ya existen en servidor (`archivoGuardado`)
    // Las imágenes nuevas (`file instanceof File`) se envían en `imagenes[]` para no duplicarlas
    const galeriaExistente = imagenes
        .filter((img) => !(img.file instanceof File) && img.archivoGuardado)
        .map((img) => ({
            id: img.id ?? `img_${Math.random().toString(36).slice(2, 8)}`,
            esExistente: true,
            nuevo: false,
            nombreArchivo: img.nombreArchivo || null,
            archivoGuardado: String(img.archivoGuardado),
            url: null
        }));

    const archivosNuevos = imagenes
        .map((img) => img.file)
        .filter((f) => f instanceof File);

    const imagenesData = {
        galeria: galeriaExistente,
        nuevasCount: archivosNuevos.length,
        archivosNuevos: archivosNuevos
    };

    const pasoDestino = 4;



    if (typeof Guardar_Seccion_Borrador === 'function') {
        const idBorradorActual = window.borradorProducto?.ID ?? window.borradorProducto?.id_borrador ?? null;
        const tokenActual = window.borradorProducto?.token ?? (typeof Obtener_Token_De_Url === 'function' ? Obtener_Token_De_Url() : null);

        let payloadEnvio;
        let esFormData = false;

        if (archivosNuevos.length > 0 && typeof FormData !== 'undefined') {
            const fd = new FormData();
            fd.append('accion', 'guardar_borrador_producto');
            fd.append('paso_actual', String(pasoDestino));
            fd.append('datos', JSON.stringify({
                imagenes: {
                    galeria: galeriaExistente
                }
            }));

            if (idBorradorActual) {
                fd.append('id_borrador', String(idBorradorActual));
            }
            if (tokenActual) {
                fd.append('token', String(tokenActual));
            }
            if (window.borradorProducto?.codigo) {
                fd.append('codigo', String(window.borradorProducto.codigo));
            }
            if (window.borradorProducto?.nombre) {
                fd.append('nombre', String(window.borradorProducto.nombre));
            }

            archivosNuevos.forEach((archivo) => {
                fd.append('imagenes[]', archivo, archivo.name);
            });

            payloadEnvio = fd;
            esFormData = true;
        } else {
            payloadEnvio = {
                imagenes: {
                    galeria: galeriaExistente
                }
            };
        }

        const promesaGuardado = esFormData
            ? Guardar_Seccion_Borrador(jQuery, payloadEnvio, { pasoActual: pasoDestino })
            : Guardar_Seccion_Borrador(jQuery, payloadEnvio, { pasoActual: pasoDestino });

        promesaGuardado.then((resp) => {
            if (!resp) {
                console.warn('No se pudo guardar el borrador de imágenes.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de imágenes:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function') {
        ActualizarTimelineActivo('form-producto-empaque');
    }

    return true;
}