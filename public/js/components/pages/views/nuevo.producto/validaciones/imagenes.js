function Validacion_Imagenes(opciones = {}) {
    const {
        pasoActual = 3,
        siguienteSeccionTimeline = 'form-producto-empaque',
        url = '../../../src/controllers/php/controllers/borrador.producto.php'
    } = opciones;

    const gestor = window.gestorGaleriaProducto;
    const imagenes = (gestor && typeof gestor.getAllData === 'function')
        ? (gestor.getAllData() || [])
        : [];

    if (imagenes.length === 0) {
        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta('Carga por lo menos una imagen', 230, false);
        }
        return false; // Detiene el avance del acordeón
    }

    // Solo enviamos en el JSON las imágenes ya existentes en servidor (`archivoGuardado`).
    // Las nuevas (`file instanceof File`) van en `imagenes[]` para no duplicarlas.
    const galeriaExistente = imagenes
        .filter((img) => img && !(img.file instanceof File) && img.archivoGuardado)
        .map((img, idx) => ({
            id: img.id ?? `img_${idx + 1}`,
            orden: img.orden ?? (idx + 1),
            esExistente: true,
            nuevo: false,
            nombreArchivo: img.nombreArchivo || null,
            archivoGuardado: String(img.archivoGuardado),
            url: img.url || null
        }));

    const archivosNuevos = imagenes
        .map((img) => img?.file)
        .filter((f) => typeof File !== 'undefined' && f instanceof File);

    const metaNuevasLocal = imagenes
        .filter((img) => img && typeof File !== 'undefined' && img.file instanceof File)
        .map((img, idx) => ({
            id: img.id ?? `img_nueva_${idx + 1}`,
            orden: img.orden ?? (galeriaExistente.length + idx + 1),
            esExistente: false,
            nuevo: true,
            nombreArchivo: img.nombreArchivo || img.file.name || null,
            archivoGuardado: img.archivoGuardado ? String(img.archivoGuardado) : null,
            url: null
        }));

    const seccionImagenesLocal = {
        galeria: [...galeriaExistente, ...metaNuevasLocal],
        nuevasCount: archivosNuevos.length
    };

    const seccionImagenesServidor = {
        galeria: galeriaExistente
    };

    const idBorradorActual = (typeof Normalizar_Ref_Borrador === 'function'
        ? Normalizar_Ref_Borrador(window.borradorProducto?.ID ?? window.borradorProducto?.id_borrador)
        : (window.borradorProducto?.ID ?? window.borradorProducto?.id_borrador ?? null));

    const tokenActual = (typeof Normalizar_Ref_Borrador === 'function'
        ? (Normalizar_Ref_Borrador(window.borradorProducto?.token)
            ?? Normalizar_Ref_Borrador(typeof Obtener_Token_Url_Borrador === 'function' ? Obtener_Token_Url_Borrador() : null))
        : (window.borradorProducto?.token ?? null));

    const codigoActual = String(
        window.borradorProducto?.codigo
        ?? window._estadoBorradorJSON?.codigo
        ?? window.codigo
        ?? ''
    ).trim().toUpperCase() || null;

    const nombreActual = String(
        window.borradorProducto?.nombre
        ?? window._estadoBorradorJSON?.nombre
        ?? window.nombre
        ?? ''
    ).trim().toUpperCase() || null;

    const pasoFinal = Math.max(1, Math.min(10, Number(pasoActual) || 3));

    // 1. Respaldo / actualización en localStorage conservando secciones previas
    const baseEstado = typeof Clonar_JSON_Seguro === 'function'
        ? Clonar_JSON_Seguro(window._estadoBorradorJSON, {})
        : { ...(window._estadoBorradorJSON || {}) };

    const estadoLocalConImagenes = {
        ...baseEstado,
        paso_actual: pasoFinal,
        imagenes: seccionImagenesLocal
    };

    if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const resLocal = Guardar_Borrador_JSON_Local(estadoLocalConImagenes, {
            id_borrador: idBorradorActual,
            token: tokenActual,
            codigo: codigoActual,
            nombre: nombreActual,
            paso_actual: pasoFinal,
            estado: window.borradorProducto?.estado || 'activo'
        });
        if (resLocal) {
            console.log(`JSON local de imágenes ${resLocal.accion}:`, resLocal.jsonString);
        }
    }

    if (typeof Actualizar_Texto_Guardado_Borrador === 'function') {
        Actualizar_Texto_Guardado_Borrador(new Date());
    }

    // 2. Envío al servidor: con FormData si hay archivos nuevos, o Guardar_Borrador_JSON si solo hay existentes
    if (archivosNuevos.length > 0 && typeof FormData !== 'undefined' && window.AjaxService && typeof window.AjaxService.enviar === 'function') {
        const estadoParaServidor = {
            ...baseEstado,
            paso_actual: pasoFinal,
            imagenes: seccionImagenesServidor
        };

        window._estadoBorradorJSON = typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(estadoParaServidor, estadoParaServidor)
            : estadoParaServidor;
        window._estadoBorradorPayload = typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(estadoParaServidor, estadoParaServidor)
            : estadoParaServidor;

        const fd = new FormData();
        fd.append('accion', 'guardar_borrador_producto');
        fd.append('paso_actual', String(pasoFinal));
        fd.append('datos', JSON.stringify(estadoParaServidor));

        if (idBorradorActual) {
            fd.append('id_borrador', String(idBorradorActual));
        }
        if (tokenActual) {
            fd.append('token', String(tokenActual));
        }
        if (codigoActual) {
            fd.append('codigo', codigoActual);
        }
        if (nombreActual) {
            fd.append('nombre', nombreActual);
        }

        archivosNuevos.forEach((archivo) => {
            fd.append('imagenes[]', archivo, archivo.name);
        });

        const esPrimeraVez = !idBorradorActual && !tokenActual;

        const envioFormData = () => window.AjaxService.enviar(url, fd, true)
            .then((respuesta) => {
                if (!respuesta || respuesta.ok === false) {
                    console.warn('Validacion_Imagenes: respuesta sin éxito, conservando JSON local', respuesta);
                    return null;
                }

                const info = respuesta.data || {};
                const idGuardado = typeof Normalizar_Ref_Borrador === 'function'
                    ? (Normalizar_Ref_Borrador(info.id_borrador) ?? idBorradorActual ?? null)
                    : (info.id_borrador ?? idBorradorActual ?? null);

                const tokenGuardado = typeof Normalizar_Ref_Borrador === 'function'
                    ? (Normalizar_Ref_Borrador(info.token) ?? tokenActual ?? null)
                    : (info.token ?? tokenActual ?? null);

                let datosServidor = estadoParaServidor;
                if (info.datos) {
                    if (typeof info.datos === 'string') {
                        try {
                            const parsed = JSON.parse(info.datos);
                            if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
                                datosServidor = parsed;
                            }
                        } catch (_e) {
                            datosServidor = estadoParaServidor;
                        }
                    } else if (typeof info.datos === 'object' && Object.keys(info.datos).length > 0) {
                        datosServidor = typeof Clonar_JSON_Seguro === 'function'
                            ? Clonar_JSON_Seguro(info.datos, estadoParaServidor)
                            : info.datos;
                    }
                }

                window._estadoBorradorJSON = typeof Clonar_JSON_Seguro === 'function'
                    ? Clonar_JSON_Seguro(datosServidor, {})
                    : datosServidor;
                window._estadoBorradorPayload = typeof Clonar_JSON_Seguro === 'function'
                    ? Clonar_JSON_Seguro(datosServidor, {})
                    : datosServidor;

                window.borradorProducto = {
                    ...(window.borradorProducto || {}),
                    ...(idGuardado ? { ID: idGuardado, id_borrador: idGuardado } : {}),
                    codigo: info.codigo ?? codigoActual,
                    nombre: info.nombre ?? nombreActual,
                    paso_actual: info.paso_actual ?? pasoFinal,
                    estado: info.estado ?? window.borradorProducto?.estado ?? 'activo',
                    token: tokenGuardado,
                    datos: typeof Clonar_JSON_Seguro === 'function'
                        ? Clonar_JSON_Seguro(datosServidor, {})
                        : datosServidor
                };

                if (esPrimeraVez && (idGuardado || tokenGuardado) && window.localStorage) {
                    try {
                        window.localStorage.removeItem('borrador_producto_json_nuevo');
                    } catch (_e) {}
                }

                if (typeof Guardar_Borrador_JSON_Local === 'function') {
                    Guardar_Borrador_JSON_Local(datosServidor, {
                        id_borrador: idGuardado,
                        token: tokenGuardado,
                        codigo: info.codigo ?? codigoActual,
                        nombre: info.nombre ?? nombreActual,
                        paso_actual: info.paso_actual ?? pasoFinal,
                        estado: info.estado ?? window.borradorProducto?.estado ?? 'activo'
                    });
                }

                if (esPrimeraVez && tokenGuardado && typeof Sincronizar_Token_Url_Borrador === 'function') {
                    Sincronizar_Token_Url_Borrador(tokenGuardado);
                }

                if (typeof Actualizar_Texto_Guardado_Borrador === 'function') {
                    Actualizar_Texto_Guardado_Borrador(info.fecha_actualizacion || new Date());
                }

                return respuesta;
            })
            .catch((err) => {
                console.error('Error al guardar borrador de imágenes con archivos:', err);
                return null;
            });

        if (!idBorradorActual && !tokenActual && window._promesaCreacionBorrador) {
            window._promesaCreacionBorrador.then(() => envioFormData());
        } else {
            envioFormData();
        }
    } else if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            url,
            seccion: 'imagenes',
            valorSeccion: seccionImagenesServidor,
            pasoActual: pasoFinal,
            codigo: codigoActual,
            nombre: nombreActual
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador de imágenes con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de imágenes:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}