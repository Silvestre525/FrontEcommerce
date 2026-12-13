# Dirección visual — primera entrega

## Brief

Tienda de moda para ropa, zapatillas y accesorios. La experiencia prioriza descubrir prendas y armar un carrito en móvil y escritorio. Nombre de trabajo: **Andar**, provisional y pendiente de aprobación; no se asume una marca registrada ni una identidad existente. Público propuesto: personas que buscan prendas urbanas y combinaciones de uso cotidiano. El alcance inicial es inicio, catálogo, detalle y carrito; autenticación y compra se incorporarán en entregas posteriores.

## Tokens

| Color   | Valor     | Uso                                          |
| ------- | --------- | -------------------------------------------- |
| Papel   | `#FFFFFF` | Fondo y controles                            |
| Tinta   | `#202323` | Texto y botones principales                  |
| Cobalto | `#2448D8` | Acción editorial y foco                      |
| Niebla  | `#F1F2F3` | Fondos de imágenes y superficies secundarias |
| Acero   | `#626669` | Texto secundario                             |
| Línea   | `#DADDE0` | Separaciones y controles                     |

Tipografía: Space Grotesk para marca y titulares, DM Sans para texto y controles; ambas servidas localmente mediante paquetes de fuentes. Escala de cuerpo 14–18 px; titulares fluidos con `clamp`, sin mayúsculas decorativas. Contenedor máximo 1440 px; gutters 20 px en móvil y hasta 64 px en escritorio. Espaciado base 4 px; controles al menos 44 px de alto. Radios discretos (4–8 px) en controles, fotografía con esquinas mínimas, sin sombras repetidas.

## Distribuciones comparadas

Alternativa descartada: banner horizontal con una imagen genérica de fondo y texto superpuesto. Depende demasiado de una fotografía particular para mantener legibilidad y se parece a una plantilla promocional.

Elección: composición asimétrica de texto y fotografía, alineada a la izquierda. La foto es protagonista de moda; una pequeña segunda imagen de zapatillas conecta ropa y calzado sin simular una promoción. El catálogo permanece simple, con fotos amplias y datos legibles, sin encerrar todo en tarjetas.

```text
Escritorio
[marca]       [Catálogo] [Ropa] [Zapatillas]       [Buscar] [Bolsa]
[titular       ][fotografía de moda                    ]
[texto + CTA   ][                         foto calzado ]
[selección de categorías / acceso al catálogo                  ]
[título catálogo                         búsqueda / ordenar  ]
[foto producto] [foto producto] [foto producto] [foto producto]
[nombre/precio] [nombre/precio] [nombre/precio] [nombre/precio]

Móvil
[marca]                       [Bolsa] [Menú]
[titular fluido]
[texto + CTA]
[foto moda / calzado]
[categorías desplazables]
[búsqueda y orden]
[producto] [producto]
[paginación]
```

El detalle pasa de dos columnas a una. La bolsa pasa de resumen lateral a resumen debajo de los artículos. No hay carruseles automáticos, animaciones de entrada en cada tarjeta ni bloques de estadísticas ficticias.

## Revisión contra el brief

- Se evita el look de dashboard: la jerarquía está en fotografía, prenda, talle y precio.
- Se descarta crema/terracota y negro/neón; el azul remite a una etiqueta urbana, sin teñir toda la interfaz.
- El elemento distintivo es la composición fotográfica del inicio; el resto se mantiene sobrio.
- No hay descuentos, reseñas, envíos gratis, pagos online ni escasez inventados.
- Imágenes editoriales remotas de Unsplash son placeholders, no fotografías verificadas de productos. Deben reemplazarse por material de marca autorizado. Su carga implica solicitudes a `images.unsplash.com`; las fuentes no requieren Google Fonts.
- Modo real por defecto. Modo demostración activado explícitamente mediante `npm run dev:demo`, con aviso persistente y carrito separado. Un error de API nunca se sustituye silenciosamente por productos ficticios.
- Responsive desde 320 px, foco visible, reducción de movimiento y controles etiquetados. Las comprobaciones automáticas y revisión visual deben registrarse por separado de esta intención.

## Segunda entrega: autenticación y cuenta

Mantener paleta, familias y escala. Login/registro usan una columna de marca tranquila a la izquierda y formulario a la derecha; en móvil, el texto de marca se compacta y el formulario ocupa una sola columna. Recuperación y confirmación priorizan instrucciones y una acción explícita, sin fotografía remota ni analytics. La cuenta organiza datos de lectura y verificación, sin simular pedidos ni gestión aún no implementados.

```text
Escritorio: [mensaje de marca / nota de sesión] [título + formulario + enlaces]
Móvil:     [título] [nota breve] [campos apilados] [acción] [ayuda]
Cuenta:    [saludo / cerrar sesión] [datos personales | verificación de correo]
```

Se descartó un login centrado sobre foto: no mejora la tarea, resta contraste y agrega solicitudes externas en páginas sensibles. Los campos tienen etiquetas permanentes, errores asociados y botones de mostrar contraseña. El foco se dirige a errores y se conserva la bolsa al cambiar de sesión. El rol real no se convierte en una autorización sólo por ocultar enlaces; la API sigue siendo la autoridad. Demo muestra formularios deshabilitados con explicación y no envía credenciales reales.

## Tercera entrega: checkout, pedidos y gestión

Se conserva blanco/cobalto y tipografía de Andar. Checkout usa formulario a la izquierda y resumen a la derecha; en móvil el resumen va debajo, sin un botón flotante que oculte el contenido. El énfasis visual está en «Confirmar pedido», no en simular un pago online. Los estados de resultado incierto tienen prioridad sobre cualquier acción de compra nueva.

```text
Checkout escritorio: [dirección opcional / validación] [artículos / total / confirmar]
Checkout móvil:     [dirección] [artículos] [total] [confirmar o recuperar intento]
Pedidos:           [estado / filtros] [lista] [detalle / historial / acciones válidas]
Gestión:           [navegación sobria] [productos o pedidos] [formulario operativo]
```

Se descartan dashboards de métricas inventadas y grandes tarjetas de marketing en áreas operativas. Gestión conserva foco visible, confirmaciones explícitas para operaciones comerciales y tarjetas/listados que se adaptan a 320 px. Los endpoints faltantes se documentan en `endpoints pendientes.md`; las funciones dependientes permanecen bloqueadas, nunca simuladas.

## Integración de referencias y relaciones

El editor conserva los tokens de Andar. Las categorías y proveedores se muestran con casillas etiquetadas y su ID visible para distinguir nombres repetidos. En escritorio se distribuyen en dos columnas; en móvil, en una. No se usan listas multiselect dependientes de Ctrl ni etiquetas derivadas por coincidencia de nombre.

```text
[datos de venta / imagen] [stock y estado]
[categorías y proveedores]
[selecciones reales] [guardar relaciones por separado]
```

Se guarda la imagen mediante multipart y las relaciones mediante un PATCH JSON independiente, para distinguir entre omitir una relación y vaciarla con `[]`. Vaciar relaciones existentes requiere confirmación explícita. Errores de carga o referencias no incluidas en el listado no eliminan selecciones silenciosamente.

## Pendientes de decisión

Nombre definitivo, público más específico, logo y fotografías propias. Esta dirección es una propuesta implementable y revisable, no una aprobación de marca por parte del usuario.
