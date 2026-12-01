
function Eventos_Pagina_Nombre() {
    if (typeof ContadorCaracteresService?.vincular === 'function') {
        ContadorCaracteresService.vincular('#producto-textarea-descripcion', 200);
    }

    $('#nuevo-producto-boton-marca')
        .off('click.basicosMarca')
        .on('click.basicosMarca', function (e) {
            e.preventDefault();
            if (typeof CrearVentanaIframe === 'function') {
                CrearVentanaIframe(
                    'información del proceso',
                    '../components/gestionar.marcas.php',
                    '620px',
                    true,
                    true
                );
            }
        });

    if ($.messenger && typeof $.messenger.off === 'function') {
        $.messenger.off('marcas_creadas.basicos');
    }
    if ($.messenger && typeof $.messenger.on === 'function') {
        $.messenger.on('marcas_creadas.basicos', function (data) {
            if (data && data.status === 'success') {
                if (typeof ModalAPI?.cerrar === 'function') {
                    ModalAPI.cerrar();
                }
                const nuevaMarcaId = data.id ?? data.ID ?? data.data?.id ?? data.data?.ID ?? null;
                Pintar_Select_Marca(nuevaMarcaId);
                
            }
        });
    }

    $(document)
        .off('input.basicosMayus', '#producto-input-nombre, #producto-textarea-descripcion')
        .on('input.basicosMayus', '#producto-input-nombre, #producto-textarea-descripcion', function () {
            const start = this.selectionStart;
            const end = this.selectionEnd;
            const upper = String(this.value || '').toUpperCase();

            if (this.value !== upper) {
                this.value = upper;
                if (typeof this.setSelectionRange === 'function') {
                    this.setSelectionRange(start, end);
                }
            }
            
        });

    Pintar_Select_Categoria();
    Pintar_Select_Marca();
}

function Pintar_Select_Categoria(valorDeseado = null) {
    if (typeof InsertarCustomSelect !== 'function') return;

    const listaCategorias = Array.isArray(window.categorias) ? window.categorias : [];
    const valorActual = String(
        valorDeseado ??
        window._estadoBorradorPayload?.basicos?.categoria_id ??
        window.datos?.basicos?.categoria_id ??
        window.borradorProducto?.datos?.basicos?.categoria_id ??
        ''
    ).trim();

    const opciones = listaCategorias.map((item, index) => {
        const val = String(item?.ID ?? item?.id ?? index);
        return {
            value: val,
            text: String(item?.Nombre ?? item?.nombre ?? ''),
            selected: valorActual !== '' && (val === valorActual || String(index) === valorActual)
        };
    });

    InsertarCustomSelect({
        contenedor: '#contenedor-categoria',
        id: 'select-categoria',
        placeholder: 'Selecciona una categoría',
        valorInicial: valorActual,
        opciones,
        buscador: false,
        onChange: (seleccionada) => {
            const valor = typeof seleccionada === 'object' && seleccionada !== null
                ? (seleccionada.value ?? seleccionada.id ?? seleccionada)
                : seleccionada;
            window.categoria_seleccionada = valor;
            
            if (typeof Eventos_Pagina_Atributos === 'function') {
                Eventos_Pagina_Atributos();
            }
        }
    });

    if (valorActual && window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
        window.CustomSelect.setValue('#select-categoria', valorActual, false);
    }
}

function Pintar_Select_Marca(valorDeseado = null) {
    if (typeof InsertarCustomSelect !== 'function') return;

    const listaMarcas = Array.isArray(window.marcas) ? window.marcas : [];
    const valorActual = String(
        valorDeseado ??
        window._estadoBorradorPayload?.basicos?.marca_id ??
        window.datos?.basicos?.marca_id ??
        window.borradorProducto?.datos?.basicos?.marca_id ??
        ''
    ).trim();

    const opciones = listaMarcas.map((item) => {
        const val = String(item?.ID ?? item?.id ?? '');
        return {
            value: val,
            text: String(item?.Nombre ?? item?.nombre ?? ''),
            selected: valorActual !== '' && val === valorActual
        };
    });

    InsertarCustomSelect({
        contenedor: '#contenedor-marcas',
        id: 'select-marca',
        placeholder: 'Selecciona una marca',
        valorInicial: valorActual,
        opciones,
        buscador: false,
        onChange: (seleccionada) => {
            const valor = typeof seleccionada === 'object' && seleccionada !== null
                ? (seleccionada.value ?? seleccionada.id ?? seleccionada)
                : seleccionada;
            window.marca_seleccionada = valor;
            
        }
    });

    if (valorActual && window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
        window.CustomSelect.setValue('#select-marca', valorActual, false);
    }
}

function Llenar_Datos_Informacion_Basica(basicosData = null) {
    const basicos = basicosData && typeof basicosData === 'object'
        ? basicosData
        : (window.datos?.basicos ?? window.borradorProducto?.datos?.basicos ?? null);

        console.log(basicos)
    if (!basicos || typeof basicos !== 'object') {
        return false;
    }

    const nombre = String(basicos.nombre ?? '').trim().toUpperCase();
    const descripcion = String(basicos.descripcion ?? '').trim().toUpperCase();
    const categoriaId = basicos.categoria_id ?? '';
    const marcaId = basicos.marca_id ?? '';

    $('#producto-input-nombre').val(nombre);
    $('#producto-textarea-descripcion').val(descripcion);

    Pintar_Select_Categoria(categoriaId);
    Pintar_Select_Marca(marcaId);

    if (window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
        if (categoriaId !== '' && categoriaId !== null && categoriaId !== undefined) {
            window.CustomSelect.setValue('#select-categoria', String(categoriaId), false);
        }
        if (marcaId !== '' && marcaId !== null && marcaId !== undefined) {
            window.CustomSelect.setValue('#select-marca', String(marcaId), false);
        }
    }
    return true;
}