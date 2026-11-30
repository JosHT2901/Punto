function Eventos_Pagina_Relacionados()
{
    BuscadorProductosService.vincular({
        selector: '#input-buscar-producto-relacionado',
        url: '../../../src/controllers/php/controllers/productos.php',
        campos: ['id', 'codigo', 'sku', 'nombre', 'imagen', 'precio'],
        limpiarAlSeleccionar: true,
        getExcluirIds: () => [idProductoActual],
        onSelect: (producto) => {
            // Tú decides cómo agregarlo a tu lista o borrador
            console.log('Seleccionado:', producto);
        }
    });
}