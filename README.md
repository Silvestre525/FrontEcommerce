# Andar — Frontend de moda

Tienda de ropa, zapatillas y accesorios construida con React, Vite y TypeScript. **Andar es una marca de trabajo provisional**. Incluye inicio editorial, catálogo, detalle de variante, bolsa persistente y cuenta del cliente con autenticación. Diseño responsive desde 320 px.

## Requisitos e instalación

Usar Node.js 22.12+ o una versión posterior compatible con Vite 8 y npm. Entorno de esta entrega: Node 26.3.0 y npm 11.16.0.

```sh
npm ci
npm run dev
```

Abrir `http://127.0.0.1:5173`. El modo predeterminado consulta la API real. El servidor se mantiene en primer plano; detenerlo con Ctrl+C.

### API real

El backend debe estar disponible en `http://localhost:8000`. Vite redirige `/api` y `/media` mediante un proxy de desarrollo; no hace falta habilitar CORS para este acceso de mismo origen. Se conserva el Host del frontend para que Django genere correctamente los enlaces de paginación. Django debe permitir `localhost` y `127.0.0.1` en `ALLOWED_HOSTS`.

- `GET /api/product/public_catalog/`: productos vendibles paginados.
- `GET /api/product/{id}/public_detail/`: variante pública.
- `GET /api/category/public_list/`: categorías paginadas.

Si la API está vacía, la tienda muestra un estado vacío. Si no responde, muestra un error: **nunca sustituye datos reales por productos ficticios**. No se cargan seeds automáticamente. Las consultas públicas no alteran datos; registrarse, cerrar sesión y confirmar enlaces ejecuta las operaciones reales del backend.

### Modo demostración

```sh
npm run dev:demo
```

Abrir el mismo puerto después de detener el otro servidor. Incluye ocho artículos ficticios para explorar filtros, detalle y bolsa sin backend. Un aviso identifica este modo en todas las páginas; su carrito se almacena por separado del real. No se generan pedidos ni cobros. Los formularios de cuenta están deshabilitados y las APIs de cuenta/geografía no se consultan en modo demo; no hay identidades simuladas en la aplicación.

### Configuración

Opcionalmente copiar `.env.example` a `.env.local` y ajustar:

| Variable              | Uso                                                                          |
| --------------------- | ---------------------------------------------------------------------------- |
| `API_PROXY_TARGET`    | Destino de Django para el proxy Vite; predeterminado `http://localhost:8000` |
| `VITE_API_BASE_URL`   | Base pública de API, incluyendo `/api`, si se necesita acceso directo        |
| `VITE_MEDIA_BASE_URL` | Origen/base de archivos media si difiere de la API                           |
| `VITE_DEMO_MODE`      | `true` sólo para demostración; `false` para datos reales                     |

Todas las variables `VITE_*` se incluyen en el navegador: **no colocar secretos**. Una variable en `.env.local` tiene prioridad sobre `.env.demo`; no fijar allí `VITE_DEMO_MODE=false` si se desea alternar mediante `dev:demo`. Reiniciar Vite después de cambiar variables.

## Funcionalidad de esta entrega

- Inicio con fotografía editorial y selección de artículos.
- Catálogo con búsqueda con debounce, categorías, orden y paginación en URL.
- Detalle con precio ARS, talle/color concretos y cantidad.
- Bolsa agrupada por ID, edición de cantidades, eliminación y persistencia local validada.
- Importes calculados en centavos enteros.
- Estados de carga, vacío, error e imágenes no disponibles.
- Menú móvil, etiquetas accesibles, foco visible, enlace para saltar al contenido y respeto por movimiento reducido.
- Fuentes locales: DM Sans y Space Grotesk.

Cada producto es una variante independiente, como en el backend. No se agrupan por nombre ni se inventan talles alternativos o cantidades de stock.

- Registro con validación local y errores del backend, país/provincia/ciudad en cascada y ubicación real.
- Login, perfil de lectura, verificación de email y logout.
- Recuperación de contraseña y confirmación explícita de los enlaces de correo.
- Tokens DRF sólo en memoria y limpieza de caché privada al terminar/cambiar sesión.

- Checkout autenticado con revisión de precios/disponibilidad, dirección opcional y recuperación idempotente.
- Pedidos propios, detalle histórico, estados, vencimiento y cancelación de pendientes.
- Gestión protegida por rol: alta de variantes con catálogos reales, edición multipart, editor de relaciones por IDs, ajustes de stock, activación, borrado protegido y pedidos administrativos.
- Registro manual de pagos conciliados, despacho y entrega según el estado real.

**Contratos ya disponibles:** tras reiniciar el backend, GET `/api/color/` y GET `/api/size/` están activos y el detalle privado de producto incluye `category_ids`/`supplier_ids` reales. El alta y el editor de relaciones ya consumen estos contratos. **Siguen pendientes**, entre otras ampliaciones, la idempotencia de stock/alternancia y el historial de movimientos; no todos los endpoints pendientes están resueltos. Estado y contratos en [ODD/endpoints pendientes.md](ODD/endpoints%20pendientes.md). Agregar un artículo a la bolsa no reserva stock.

## Cuenta y seguridad

Rutas implementadas: `/ingresar`, `/registro`, `/cuenta`, `/password-reset/`, `/password-reset/confirm/` y `/email-verification/confirm/`. El icono de usuario del encabezado lleva a ingresar o a la cuenta. Desde la bolsa es posible ingresar y volver sin perder los artículos.

- Login usa **nombre de usuario**, no email. El backend aplica la política definitiva de contraseñas.
- Registro envía sólo `username`, `email`, `password` y `persona` con nombre, apellido, documento y el ID de una ciudad elegida de la API. No supone IDs fijos.
- El token vive sólo en memoria: no se escribe en localStorage, sessionStorage, URLs ni claves de caché. Recargar la pestaña exige volver a ingresar. La bolsa no se borra.
- Un `401` autenticado termina la sesión local. No hay JWT ni refresh automático. Las rutas de gestión requieren el grupo `Administrador` del perfil real; ocultar la interfaz no reemplaza los permisos del servidor.
- Logout solicita revocación al servidor y limpia estado/caché privada. La revocación continúa si se navega dentro de la aplicación, sin forzar redirecciones desde la pantalla anterior ni cerrar una sesión posterior. Como el backend comparte un token por usuario, afecta a todos los clientes que lo usen. Si falla la red, se informa que sólo se pudo cerrar localmente y no se garantiza revocación remota.
- Los formularios no se reenvían automáticamente y respetan `Retry-After` en errores 429. Las peticiones de cuenta tienen timeout de 15 segundos.
- Los enlaces de correo se capturan en memoria y se retiran de la URL mediante reemplazo del historial. Un GET no los consume. Si se recarga después, hay que abrir otra vez el enlace del correo. No se cargan imágenes externas ni analytics en estas pantallas.
- Solicitar un correo devuelve un mensaje genérico: no confirma existencia de cuenta ni entrega efectiva. Email verificado no es requisito para ingresar ni comprar en la API actual.

### Configuración del correo en Django

Para probar los enlaces en desarrollo, configurar en el backend `FRONTEND_URL=http://127.0.0.1:5173` y SMTP según `ecommerce/apps/person/README.md`. En producción usar la URL HTTPS real. No se modificaron variables ni credenciales del backend en esta entrega. La entrega de correo y la autenticación con una cuenta real deben validarse con datos de prueba autorizados; las pruebas de cuentas de esta entrega simulan esas respuestas sin crear usuarios ni enviar correos.

## Checkout y pedidos

Rutas: `/checkout`, `/pedidos` y `/pedidos/:id`. Desde la bolsa se accede al checkout; si hace falta login, se conserva el destino. No se exige email verificado si el backend no lo exige.

- Se revisan artículos públicos y precios antes de preparar la compra. Un cambio de precio requiere aceptación explícita; el total definitivo sigue siendo el del servidor.
- La acción es **Confirmar pedido**, no pagar. La dirección es opcional y no cotiza envío.
- Antes del POST se guarda en **sessionStorage**, bajo el ID real de la cuenta, un intento inmutable con clave, cantidades, snapshot del carrito y dirección opcional. Nunca contiene token ni datos de tarjeta. Esto permite recuperar después de recargar e ingresar con la misma cuenta.
- Ante timeout, red cortada o resultado ambiguo, se conserva clave y contenido. Recuperar no vuelve a revisar stock, porque el mismo pedido puede haberlo reservado. No se crea otra compra automáticamente.
- El resultado sólo se considera confirmado tras recibir un pedido válido. La reconciliación de la bolsa conserva cambios posteriores y no vacía artículos de otra sesión.
- Si no se puede guardar o validar el intento, no se envía el POST. **Antes de borrar almacenamiento o descartar información dañada, revisar los pedidos**: puede haber una compra confirmada con respuesta perdida.
- El intento y su dirección están en el almacenamiento de esta pestaña, no en el carrito persistente. Tenerlo en cuenta en equipos compartidos. Los datos privados de consultas no se persisten.
- Un contador vencido no cambia por sí mismo el estado. Se muestra la fecha del servidor; la cancelación y liberación real dependen del backend.
- Pedidos históricos incompletos se muestran sólo en lectura, sin inventar snapshots. No se ofrecen reembolsos ni tracking inexistente.

## Gestión administrativa

Rutas: `/gestion`, `/gestion/productos/:id`, `/gestion/nuevo`, `/gestion/pedidos` y `/gestion/pedidos/:id`. El acceso está disponible en la cuenta de un administrador.

- Productos con búsqueda, paginación y filtros por estado, categoría, color, talle y existencias. Color y talle usan IDs de los catálogos administrativos y quedan guardados en la URL.
- Edición multipart de nombre, precio, activo e imagen. Este formulario omite stock y relaciones; stock se cambia exclusivamente mediante `update_stock`. Categorías y proveedores se guardan desde un formulario separado mediante PATCH JSON al detalle del producto.
- Los ajustes de stock y cambios de estado requieren confirmación y Django con el commit `8586418` o posterior. Si se pierde la respuesta, podés recuperar la misma operación con su clave desde la misma pestaña, incluso tras recargar e iniciar sesión con la misma cuenta. El editor consulta el producto tras recuperar para mostrar los valores actuales.
- Borrado con confirmación por nombre y manejo de referencias protegidas; preferir desactivar.
- Alta habilitada cuando ambos catálogos privados, GET `/api/color/` y GET `/api/size/`, son válidos, completos y no vacíos, y se seleccionan IDs existentes. Son listados paginados (`count`, `next`, `previous`, `results`) con opciones `{id, title}`. Tras reiniciar Django se verificaron 6 colores y 7 talles; son datos observados, no cantidades ni IDs fijos. Permisos verificados en vivo para ambos: anónimo `401`, administrador `200`, Visitante `403`.
- El alta envía datos de venta, imagen opcional, stock inicial, color y talle; después navega al editor del producto creado para asignar categorías/proveedores. Si faltan catálogos, están vacíos o son incompatibles, el alta sigue bloqueada sin inventar opciones.
- Pedidos: conciliación de pago manual con referencia e importe exacto, envío y entrega permitidos por estado. Estas operaciones no inician cobros, validan bancos ni generan facturas fiscales.
- Las mutaciones y consultas se vinculan a la generación de sesión para que respuestas antiguas no afecten una cuenta nueva. Checkout, pedidos y gestión se cargan por ruta para reducir la descarga inicial.

### Contrato de relaciones

La integración está en `src/lib/admin-api.ts` y `src/features/management/ProductRelationsEditor.tsx`:

- Lectura: GET `/api/product/{id}/` privado devuelve `category_ids` y `supplier_ids` como arrays reales. `categories` y `suppliers` del detalle siguen siendo etiquetas; nunca se convierten nombres a IDs.
- Escritura: PATCH `/api/product/{id}/` con JSON usa **`categories` y `suppliers`**, no los nombres de los campos de lectura. Ejemplo: `{"categories": [14]}` reemplaza categorías y conserva proveedores. Omitir un campo conserva esa relación; `[]` la vacía. El editor exige confirmación explícita antes de vaciar una relación que tenía elementos.
- Se consultan los listados administrativos de categorías y proveedores. Los IDs actuales ausentes del listado se muestran como referencias no disponibles y se preservan salvo que se quiten explícitamente; los nombres repetidos no se usan como identidad.
- Si falta un array de IDs en una API anterior, se bloquea la edición de esa relación: ausencia no equivale a `[]`. También se bloquea su edición mientras su catálogo no esté disponible o siga cargando.
- Un resultado incierto bloquea el editor de relaciones y exige recargar el producto y descartar la selección local antes de preparar otra escritura. No hay reenvío automático ni promesa de replay idempotente.
- El PATCH JSON de relaciones está separado del multipart de imagen/datos de venta para conservar la diferencia entre omitir y enviar arrays vacíos. No se mezcla con ajustes de stock.

Esta integración del frontend no modifica endpoints, seeds, configuración ni migraciones del backend. Las pruebas de escritura usan respuestas simuladas y no alteran productos ni inventario reales.

## Validación

**Última validación:** build, lint, formato y 550 pruebas unitarias y de componentes. En Chrome pasaron 52 escenarios de comercio y 6 de lectura contra Django en el puerto 8000 con un worker. Se validó la recuperación de stock y activación tras perder la respuesta en Django `8586418`, con una base temporal y datos sintéticos. El registro en ODD conserva los resultados de cada entrega.

Backend: **98 tests aislados sobre SQLite** aprobados durante la verificación de estos contratos; permisos live de colores/talles y arrays reales del detalle privado comprobados. Esto no sustituye una prueba transaccional completa de la UI contra Django con datos de prueba autorizados.

```sh
npm run lint
npm test
npm run build
```

Pruebas de navegador con datos de demostración, en escritorio (1440 px), tableta (768 px), móvil (390 px) y móvil pequeño (320 px):

```sh
npx playwright install chromium
npm run test:e2e
```

Si Chrome ya está instalado, se puede evitar la descarga del navegador:

```sh
# sh / Git Bash
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e
PLAYWRIGHT_CHANNEL=chrome npm run test:auth
PLAYWRIGHT_CHANNEL=chrome npm run test:commerce
PLAYWRIGHT_CHANNEL=chrome npm run test:live
```

En PowerShell, configurar la variable de entorno `PLAYWRIGHT_CHANNEL` con valor `chrome` antes de ejecutar los scripts. `test:live` necesita Django levantado; usa puerto 5174, consulta sólo endpoints públicos y no crea ni borra datos. La suite demo usa puerto 5173. `test:auth` usa puerto 5175 y `test:commerce` puerto 5176; ambas usan respuestas API interceptadas y datos sintéticos, sin tocar cuentas, pedidos ni stock en Django. Se usan dos workers por defecto para limitar consumo de recursos. Ejecutar las suites de navegador de forma secuencial y detener antes cualquier Vite del mismo proyecto: Vite 8 impide procesos de desarrollo simultáneos incluso si usan puertos diferentes.

Los tests de tienda y API real son de lectura y carrito local. Cuenta y comercio interceptan las mutaciones: prueban compra, replay, red cortada, precios, cancelación, gestión y pagos manuales sin crear operaciones reales. La validación transaccional registrada en ODD se ejecutó por separado contra Django con una base temporal y datos sintéticos. Las capturas y resultados se generan en `test-results`, excluido de Git.

## Build y despliegue

```sh
npm run build
npm run preview
```

`preview` publica el build en `http://127.0.0.1:4173`; no es un servidor de producción. Para datos reales en preview/producción usar `VITE_API_BASE_URL` absoluta al compilar o configurar un reverse proxy propio para `/api` y `/media`: el proxy `server` de Vite es únicamente de desarrollo.

Publicar el frontend por HTTPS. La configuración de mismo origen usa `VITE_API_BASE_URL=/api` en el build y distribuye las solicitudes así:

| Ruta               | Destino                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------- |
| `/api/`            | Proxy inverso hacia Django. Preservar el host público y las respuestas HTTP del backend.     |
| `/media/`          | Servidor de archivos o almacenamiento de imágenes. Una ruta inexistente debe devolver `404`. |
| `/assets/`         | Archivos compilados de `dist/assets`. Servir los existentes y devolver `404` para los demás. |
| Rutas del frontend | Servir archivos existentes de `dist` y devolver `index.html` para rutas del router.          |

- Si la API usa otro origen, compilar con su URL HTTPS terminada en `/api`, definir los orígenes explícitos en `CORS_ALLOWED_ORIGINS` y permitir `Authorization`, `Content-Type` e `Idempotency-Key`. Exponer `Retry-After` para que el navegador pueda leer el plazo del servidor. Servir imágenes desde una URL HTTPS accesible al navegador.
- Configurar `FRONTEND_URL` con el origen público del frontend. Los enlaces deben abrir directamente `/password-reset/confirm/` y `/email-verification/confirm/` conservando los parámetros hasta que la aplicación los lea.
- En el proxy, conservar `Referrer-Policy: no-referrer` y `X-Content-Type-Options: nosniff`. Excluir consultas con tokens, encabezados de autorización y cuerpos de autenticación de los registros. Ejecutar `manage.py check --deploy` con los ajustes del entorno de destino.
- Validar en el dominio de destino un acceso directo a un producto, ambos enlaces de correo, un JSON de API y los `404` de API, media y assets. El build se probó detrás de Apache local, con SMTP local para los dos correos. Quedan pendientes el dominio, TLS y la entrega con el proveedor de destino.

[Documentación de Apache sobre proxy inverso](https://httpd.apache.org/docs/2.4/mod/mod_proxy.html) · [Fallback de rutas en Apache](https://httpd.apache.org/docs/2.4/mod/mod_dir.html#fallbackresource) · [Guía de despliegue de Django](https://docs.djangoproject.com/en/5.2/howto/deployment/checklist/)

Las fotografías editoriales y del modo demo son referencias remotas de Unsplash, no material comercial verificado ni necesariamente imágenes exactas de los artículos. Cargarlas envía solicitudes a `images.unsplash.com`. Reemplazarlas por fotografías autorizadas de marca antes de publicar. Las fuentes se sirven localmente.

## Organización y seguimiento

```text
src/app/                Router, layout y navegación
src/components/         Imagen y estados compartidos
src/features/catalog/   Inicio, catálogo, tarjetas y detalle
src/features/cart/      Bolsa y store persistente
src/features/auth/      Formularios, sesión en memoria y perfil protegido
src/features/checkout/  Revisión e intento idempotente por cuenta/pestaña
src/features/orders/    Pedidos del cliente y operaciones administrativas
src/features/management/ Productos e inventario por rol
src/lib/                API, validación, importes y datos demo
src/styles/             Tokens y estilos responsive
ODD/                    Plan de trabajo y dirección visual
```

- Guía viva: [ODD/lista de tareas.md](ODD/lista%20de%20tareas.md).
- Endpoints pendientes: [ODD/endpoints pendientes.md](ODD/endpoints%20pendientes.md).
- Diseño y supuestos: [ODD/direccion visual.md](ODD/direccion%20visual.md).
- Contrato del cliente HTTP: [src/lib/README.md](src/lib/README.md).
