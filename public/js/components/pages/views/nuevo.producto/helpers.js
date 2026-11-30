function ActualizarEstadoSku($inputSku, $btnBlock, $icono, bloqueado) {
    const estaBloqueado = Boolean(bloqueado);
    window.sku_block = estaBloqueado;

    $inputSku.prop('disabled', estaBloqueado);
    $btnBlock.toggleClass('btn-active', estaBloqueado);

    if ($icono && $icono.length) {
        $icono
            .removeClass('vf-ic_fluent_lock_closed_24_filled vf-ic_fluent_lock_open_24_filled')
            .addClass(estaBloqueado ? 'vf-ic_fluent_lock_closed_24_filled' : 'vf-ic_fluent_lock_open_24_filled');
    }

    $btnBlock.attr(
        'title',
        estaBloqueado ? 'Desbloquear SKU para editar' : 'Bloquear SKU automático'
    );
}

