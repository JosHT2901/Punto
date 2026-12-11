window.botonesToolbarConfig = [{
    text: 'Nuevo producto',
    class: 'btn btn-primary fw-600 flex',
    id: 'producto-boton-nuevo',
    icon: 'vf-ic_fluent_add_24_filled',
    onClick: (e, $btn) => {
        window.location.href="borradores.productos.php"
    }
},
{
    text: 'Importar',
    class: 'btn btn-secondary fw-600 flex',
    id: 'productos-importar',
    icon: 'vf-ic_fluent_arrow_import_24_filled',
    onClick: (e, $btn) => {
    
    }
},
{
    text: 'Categorías',
    class: 'btn btn-secondary fw-600 flex',
    id: 'productos-categorias',
    icon: 'vf-ic_fluent_layer_24_filled',
    onClick: (e, $btn) => {
        window.location.href="categorias.php"
    }
},
{
    text: 'Marcas',
    class: 'btn btn-secondary fw-600 flex',
    id: 'productos-marcas',
    icon: 'vf-ic_fluent_tag_24_filled',
    onClick: (e, $btn) => {
    window.location.href="marcas.php"
    }
},
{
    text: 'Generar Código Variable',
    class: 'btn btn-secondary fw-600 flex items-center gap-2',
    id: 'btn-codigo-variable',
    icon: 'ph ph-barcode',
    onClick: (e, $btn) => {
        // Lógica para productos que requieren peso o medida variable (ej. 2kg, 5m, etc.)
    }
}

];

window.filtrosConfiguracionProductos = [
    {
        id: 'f-estado',
        texto: 'Estado',
        opciones: [
            {
                id: 'activo',
                texto: 'Activos'
            },
            {
                id: 'inactivo',
                texto: 'Inactivos'
            }
        ],
        config: {
            multiple: false,
            buscador: false
        }
    },
    {
        id: 'f-existencias',
        texto: 'Existencias',
        opciones: [
            {
                id: 'disponible',
                texto: 'Disponible para venta'
            },
            {
                id: 'agotado',
                texto: 'Agotado'
            }
        ],
        config: {
            multiple: false,
            buscador: false
        }
    },
    {
        id: 'f-rango-precio',
        texto: 'Rango de precios',
        opciones: [
            {
                id: '0-100',
                texto: '$0 - $100'
            },
            {
                id: '100-300',
                texto: '$100 - $300'
            },
            {
                id: '300+',
                texto: '$300 o más'
            }
        ],
        config: {
            multiple: false,
            buscador: false
        }
    },
    {
        id: 'f-categoria',
        texto: 'Categoría',
        opciones: [], // Se llenará dinámicamente con el catálogo de categorías
        config: {
            multiple: true,
            buscador: true
        }
    },
    {
        id: 'f-marca',
        texto: 'Marca',
        opciones: [], // Se llenará dinámicamente con el catálogo de marcas
        config: {
            multiple: true,
            buscador: true
        }
    }
];