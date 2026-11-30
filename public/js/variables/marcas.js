window.botonesToolbarConfig = [{
    text: 'Nueva marca',
    class: 'btn btn-primary fw-600 flex',
    id: 'marca-boton-nueva',
    icon: 'vf-ic_fluent_add_24_filled',
    onClick: (e, $btn) => {
        CrearVentanaIframe(
            'información del proceso',
            '../components/gestionar.marcas.php',
            '620px',
            true,
            true
        );  
    }
},
{
    text: 'Importar',
    class: 'btn btn-secondary fw-600 flex',
    id: 'marcas-importar',
    icon: 'vf-ic_fluent_arrow_import_24_filled',
    onClick: (e, $btn) => {
        CrearVentanaIframe(
            'Importar marcas',
            '../components/carga.archivo.php',
            '600px',
            true,
            true,
            function (iframeElement) {
                // Empaquetamos los datos con la propiedad 'localidades'
                let datos = {
                    multiple: false,
                    mostrar_plantilla: true,
                    url_plantilla:'/../../../../public/docs/Marcas.xlsx',
                    tipo_archivos: '.xlsx,.xls,.csv',
                    nombre_plantilla:'plantilla_marcas.xlsx'
                };

                // Enviamos al iframe recién creado usando la acción 'codigo_postal'
                $.messenger.send(iframeElement, 'datos_iniciales', datos);

                $.messenger.on('Archivos_cargados', function (data, sourceWindow, origin) {
                    ModalAPI.cerrar()
                    MostrarCargando('Procesando...', false)
                    Procesar_Archivo_Importar_Marcas(data.data)
                })
            }
        );
    }
}];

window.filtrosConfiguracionMarcas = [
{
    id: 'f-estado',
    texto: 'Estado',
    opciones: [{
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
}
];

window.opcionesMarcaHabilitado = [{
    texto: 'Editar marca',
    icono: 'vf-ic_fluent_edit_24_filled text-brand-blue', // Icono de edición
    permiso: 'editar_marcas',
    callback: (id) => {
        Editar_marca(id)
    }
},
{
    texto: 'Eliminar marca',
    icono: 'vf-ic_fluent_delete_24_filled text-brand-blue', // Icono específico de persona/edición
    permiso: 'eliminar_marcas',
    callback: (id) => Eliminar_Marca(id)
},
];

window.opcionesMarcaDeshabilitado = [{
    texto: 'Habilitar categoría',
    icono: 'vf-ic_fluent_checkmark_circle_24_filled text-success',
    permiso: 'editar_marcas',
    callback: (id) => Restaurar_Marca(id)
}];

window.botones_opciones_habilitado=[
    {
        id: 'btn-eliminar-masivo',
        icon: 'vf-ic_fluent_delete_24_filled',
        title: 'Eliminar seleccionados',
        permiso:'eliminar_marcas',
        onclick: 'EliminarMarcasMasivos()'
    },
    {
        id: 'btn-exportar-masivo',
        icon: 'vf-ic_fluent_arrow_export_24_filled',
        title: 'Exportar seleccionados',
        permiso:'eliminar_marcas',
        onclick: 'ExportarMarcasMasivas()'
    }
]

window.botones_opciones_deshabilitado=[
    {
        id: 'btn-habilitar-masivo',
        icon: 'vf-ic_fluent_arrow_clockwise_24_filled',
        title: 'Habiltar seleccionados',
        permiso:'editar_marcas',
        onclick: 'HabilitarMarcasMasivos()'
    }
]

window.ordenMarcas = window.ordenMarcas || {
    columna: 'ID',
    direccion: 'DESC'
};

window.opcionesMenuOrdenar = [
    {
        id: 'recientes',
        texto: 'Más recientes primero',
        icono: 'fa-solid fa-arrow-down-1-9',
        callback: (id, elemento) => {
            window.ordenMarcas = {
                columna: 'ID',
                direccion: 'DESC'
            };
            window.pagina = 1; // Volvemos a la primera página
            CargarMarcas();
        }
    },
    {
        id: 'antiguos',
        texto: 'Más antiguos primero',
        icono: 'fa-solid fa-arrow-up-9-1',
        callback: (id, elemento) => {
            window.ordenMarcas = {
                columna: 'ID',
                direccion: 'ASC'
            };
            window.pagina = 1;
            CargarMarcas();
        }
    },
    {
        id: 'nombre_asc',
        texto: 'Nombre (A - Z)',
        icono: 'fa-solid fa-arrow-down-a-z',
        callback: (id, elemento) => {
            window.ordenMarcas = {
                columna: 'Nombre',
                direccion: 'ASC'
            };
            window.pagina = 1;
            CargarMarcas();
        }
    },
    {
        id: 'nombre_desc',
        texto: 'Nombre (Z - A)',
        icono: 'fa-solid fa-arrow-up-z-a',
        callback: (id, elemento) => {
            window.ordenMarcas = {
                columna: 'Nombre',
                direccion: 'DESC'
            };
            window.pagina = 1;
            CargarMarcas();
        }
    }
];