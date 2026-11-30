$(document)
    .off('datosListos.nuevo_producto')
    .on('datosListos.nuevo_producto', async function () {
      
        Iniciar_Paginas()
        Eventos_Input_General()
        InicializarNuevoProducto()
        let pasoActual = 'form-producto-identificacion'
        if (window.borradorProducto) {
            console.log(window.borradorProducto)
            Iniciar_llenado()
            pasoActual = window.borradorProducto.paso_actual
            Actualizar_Span_Tiempo_Guardado(window.borradorProducto.fecha_actualizacion);
            Ir_A_Paso_Borrador(pasoActual);
        }

        ActualizarTimelineActivo(pasoActual)
    })

function Eventos_Input_General() {
    InputService.maxLength('.input-5', 5);
    InputService.maxLength('.input-10', 10);
    InputService.maxLength('.input-50', 50);
    InputService.maxLength('.input-100', 100);
    InputService.aMayusculas('.input-mayus', 100);
    InputService.soloLetras('.input-letras', 100);
    InputService.numerosDecimales('.input-decimal', 2, 'left', '0.00');
}

$(document)
    .off('click.wizardNuevoProducto', '#btn-atras')
    .on('click.wizardNuevoProducto', '#btn-atras', function (e) {
        e.preventDefault();
        window.location.href = 'productos.php';
    });


function Iniciar_Paginas() {
    Eventos_Pagina_Identificacion()
    Eventos_Pagina_Nombre()
    Eventos_Pagina_Imagenes()
    Eventos_Pagina_Empaque()
    Eventos_Pagina_Fiscal()
    Eventos_Pagina_Costos()
    Eventos_Pagina_Precios()
    Eventos_Pagina_Atributos()
    Eventos_Pagina_Relacionados()
    Eventos_Pagina_Ubicacion()
    Eventos_Pagina_Existencias()
}