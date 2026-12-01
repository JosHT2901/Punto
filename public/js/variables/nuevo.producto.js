window.listaDePasosWizard = [
  {
    paso: 1,
    id: 'form-producto-identificacion',
    label: 'Identificación'
  },
  {
    paso: 2,
    id: 'form-producto-basico',
    label: 'Básico'
  },
  {
    paso: 3,
    id: 'form-producto-imagenes',
    label: 'Imágenes'
  },
  {
    paso: 4,
    id: 'form-producto-empaque',
    label: 'Empaques'
  },
  {
    paso: 5,
    id: 'form-producto-fiscal',
    label: 'Fiscal'
  },
  {
    paso: 6,
    id: 'form-producto-costos',
    label: 'Costos'
  },
  {
    paso: 7,
    id: 'form-producto-precios',
    label: 'Formas de venta'
  },
  {
    paso: 8,
    id: 'form-producto-atributos',
    label: 'Atributos'
  },
  {
    paso: 9,
    id: 'form-productos-relacionados',
    label: 'Relacionados'
  },
  {
    paso: 10,
    id: 'form-producto-ubicacion-sucursales',
    label: 'Ubicación'
  },
  {
    paso: 11,
    id: 'form-producto-existencias',
    label: 'Existencias'
  }
];


const unidades_base = [{
  "version": 1,
  "unidades_base": [{
      "codigo": "PZA",
      "nombre": "Pieza",
      "plural": "Piezas",
      "abreviatura": "pza",
      "tipo": "unidad",
      "permite_decimales": false,
      "orden": 1,
      "activa": true
    },
    {
      "codigo": "CJ",
      "nombre": "Caja",
      "plural": "Cajas",
      "abreviatura": "cj",
      "tipo": "empaque",
      "permite_decimales": false,
      "orden": 2,
      "activa": true
    },
    {
      "codigo": "PAQ",
      "nombre": "Paquete",
      "plural": "Paquetes",
      "abreviatura": "paq",
      "tipo": "empaque",
      "permite_decimales": false,
      "orden": 3,
      "activa": true
    },
    {
      "codigo": "BOL",
      "nombre": "Bolsa",
      "plural": "Bolsas",
      "abreviatura": "bol",
      "tipo": "empaque",
      "permite_decimales": false,
      "orden": 4,
      "activa": true
    },
    {
      "codigo": "ROL",
      "nombre": "Rollo",
      "plural": "Rollos",
      "abreviatura": "rol",
      "tipo": "empaque",
      "permite_decimales": false,
      "orden": 5,
      "activa": true
    },
    {
      "codigo": "KG",
      "nombre": "Kilogramo",
      "plural": "Kilogramos",
      "abreviatura": "kg",
      "tipo": "peso",
      "permite_decimales": true,
      "factor_base": 1000,
      "unidad_referencia": "G",
      "orden": 6,
      "activa": true
    },
    {
      "codigo": "G",
      "nombre": "Gramo",
      "plural": "Gramos",
      "abreviatura": "g",
      "tipo": "peso",
      "permite_decimales": true,
      "factor_base": 1,
      "unidad_referencia": "G",
      "orden": 7,
      "activa": true
    },
    {
      "codigo": "OZ",
      "nombre": "Onza",
      "plural": "Onzas",
      "abreviatura": "oz",
      "tipo": "volumen",
      "permite_decimales": true,
      "orden": 8,
      "activa": true
    },
    {
      "codigo": "LT",
      "nombre": "Litro",
      "plural": "Litros",
      "abreviatura": "lt",
      "tipo": "volumen",
      "permite_decimales": true,
      "factor_base": 1000,
      "unidad_referencia": "ML",
      "orden": 9,
      "activa": true
    },
    {
      "codigo": "ML",
      "nombre": "Mililitro",
      "plural": "Mililitros",
      "abreviatura": "ml",
      "tipo": "volumen",
      "permite_decimales": true,
      "factor_base": 1,
      "unidad_referencia": "ML",
      "orden": 10,
      "activa": true
    },
    {
      "codigo": "M",
      "nombre": "Metro",
      "plural": "Metros",
      "abreviatura": "m",
      "tipo": "longitud",
      "permite_decimales": true,
      "orden": 11,
      "activa": true
    }
  ]
}]