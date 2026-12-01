function Llenar_Fiscal(borrador = window.borradorProducto) {
    const $ = window.jQuery || jQuery;
    const datosCombinados = typeof Obtener_Datos_Borrador_Combinados_Fiscal === 'function'
        ? Obtener_Datos_Borrador_Combinados_Fiscal(borrador)
        : null;

    const fiscal = datosCombinados?.fiscal
        ?? window._estadoBorradorJSON?.fiscal
        ?? window._estadoBorradorPayload?.fiscal
        ?? window.datos?.fiscal
        ?? borrador?.datos?.fiscal
        ?? null;

    if (!fiscal || typeof fiscal !== 'object') {
        return false;
    }

    if (typeof Pintar_Select_Perfiles_Impuesto === 'function') {
        Pintar_Select_Perfiles_Impuesto();
    }

    if (typeof Pintar_Select_Objetos_Impuesto === 'function') {
        Pintar_Select_Objetos_Impuesto();
    }

    if (typeof Llenar_Datos_Informacion_Fiscal === 'function') {
        return Llenar_Datos_Informacion_Fiscal(fiscal, borrador);
    }

    const $inputSat = $('#input-clave-sat');
    const claveSat = String(fiscal.clave_sat ?? '').trim();
    const textoSat = String(fiscal.clave_sat_texto || claveSat || '').trim();

    if ($inputSat.length) {
        $inputSat.val(textoSat).removeClass('is-invalid input-error');
        if (claveSat) {
            $inputSat.attr('data-id', claveSat).data('id', claveSat);
        } else {
            $inputSat.removeAttr('data-id').removeData('id');
        }
    }

    const perfilImpuesto = String(fiscal.perfil_impuesto ?? '').trim();
    if (perfilImpuesto) {
        if (window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
            window.CustomSelect.setValue('#contenedor-perfil-impuesto', perfilImpuesto);
            window.CustomSelect.setValue('#select-perfil-impuesto', perfilImpuesto);
        }
        $('#select-perfil-impuesto').val(perfilImpuesto);
    }
    if (typeof Pintar_Detalle_Perfil_Impuesto === 'function') {
        Pintar_Detalle_Perfil_Impuesto(perfilImpuesto || null);
    }

    const objetoImpuesto = String(fiscal.objeto_impuesto ?? '').trim();
    if (objetoImpuesto) {
        if (window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
            window.CustomSelect.setValue('#contenedor-objeto-impuesto', objetoImpuesto);
            window.CustomSelect.setValue('#select-objeto-impuesto', objetoImpuesto);
        }
        $('#select-objeto-impuesto').val(objetoImpuesto);
    }

    if (typeof Pintar_Unidades_SAT_Empaque === 'function') {
        Pintar_Unidades_SAT_Empaque(
            typeof Obtener_Empaque_Local_Para_Fiscal === 'function'
                ? Obtener_Empaque_Local_Para_Fiscal()
                : null
        );
    }

    const unidadesGuardadas = (fiscal.unidades_sat && typeof fiscal.unidades_sat === 'object')
        ? fiscal.unidades_sat
        : {};

    $('#contenedor-unidades-sat .js-unidad-sat-row').each(function () {
        const $fila = $(this);
        const $inputUnidad = $fila.find('.js-unidad-sat-input');
        const presentacion = String($fila.attr('data-presentacion') || '').trim();
        const guardada = unidadesGuardadas[presentacion];

        if (!guardada || !$inputUnidad.length) return;

        const textoUnidad = typeof guardada === 'object'
            ? String(guardada.texto || guardada.clave_sat || guardada.unidad_id || '').trim()
            : String(guardada).trim();

        const idUnidad = typeof guardada === 'object'
            ? String(guardada.unidad_id || guardada.clave_sat || '').trim()
            : String(guardada).trim();

        if (textoUnidad) {
            $inputUnidad.val(textoUnidad).removeClass('is-invalid input-error');
        }

        if (idUnidad) {
            $inputUnidad
                .attr('data-id', idUnidad)
                .attr('data-unidad-sat-id', idUnidad)
                .data('id', idUnidad);
        } else {
            $inputUnidad
                .removeAttr('data-id data-unidad-sat-id')
                .removeData('id');
        }
    });

    if (typeof Sincronizar_Estado_Fiscal === 'function') {
        Sincronizar_Estado_Fiscal();
    }

    return true;
}