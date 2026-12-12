# Andar — Frontend de moda

Tienda de ropa, zapatillas y accesorios construida con React, Vite y TypeScript. **Andar es una marca de trabajo provisional**. Primera entrega: inicio editorial, catálogo, detalle de variante y bolsa persistente. Diseño responsive desde 320 px.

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

Si la API está vacía, la tienda muestra un estado vacío. Si no responde, muestra un error: **nunca sustituye datos reales por productos ficticios**. No se cargan seeds automáticamente ni se altera la base de datos.

### Modo demostración

```sh
npm run dev:demo
```

Abrir el mismo puerto después de detener el otro servidor. Incluye ocho artículos ficticios para explorar filtros, detalle y bolsa sin backend. Un aviso identifica este modo en todas las páginas; su carrito se almacena por separado del real. No se generan pedidos ni cobros.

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

**Pendiente:** registro/login, perfil, flujos de correo, checkout idempotente, pedidos y gestión administrativa. La bolsa informa que la confirmación todavía no está habilitada. Agregar un artículo no reserva stock. Precios del carrito son orientativos y deben revalidarse al implementar checkout.

## Validación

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
PLAYWRIGHT_CHANNEL=chrome npm run test:live
```

En PowerShell, configurar la variable de entorno `PLAYWRIGHT_CHANNEL` con valor `chrome` antes de ejecutar los scripts. `test:live` necesita Django levantado; usa puerto 5174, consulta sólo endpoints públicos y no crea ni borra datos. La suite demo usa puerto 5173. No ejecutar estas pruebas sobre otro frontend ya iniciado en esos puertos.

Los tests de navegador son de lectura y carrito local; **no prueban compras**, todavía no implementadas. Las capturas y resultados se generan en `test-results`, excluido de Git.

## Build y despliegue

```sh
npm run build
npm run preview
```

`preview` publica el build en `http://127.0.0.1:4173`; no es un servidor de producción. Para datos reales en preview/producción usar `VITE_API_BASE_URL` absoluta al compilar o configurar un reverse proxy propio para `/api` y `/media`: el proxy `server` de Vite es únicamente de desarrollo.

- Servir `dist` por HTTPS.
- Configurar fallback a `index.html` para rutas de la SPA, sin interceptar API ni media.
- Si frontend y API tienen orígenes diferentes, configurar `CORS_ALLOWED_ORIGINS` explícitos en Django.
- Servir imágenes reales desde almacenamiento/servidor adecuado, no Django en producción.
- Antes de los flujos de correo, alinear `FRONTEND_URL` con el origen real del frontend (el backend usa puerto 3000 por defecto en desarrollo).
- Conservar `Referrer-Policy: no-referrer`, añadir cabeceras de seguridad apropiadas en el servidor y evitar analytics en las futuras páginas con tokens de correo.

Las fotografías editoriales y del modo demo son referencias remotas de Unsplash, no material comercial verificado ni necesariamente imágenes exactas de los artículos. Cargarlas envía solicitudes a `images.unsplash.com`. Reemplazarlas por fotografías autorizadas de marca antes de publicar. Las fuentes se sirven localmente.

## Organización y seguimiento

```text
src/app/                Router, layout y navegación
src/components/         Imagen y estados compartidos
src/features/catalog/   Inicio, catálogo, tarjetas y detalle
src/features/cart/      Bolsa y store persistente
src/lib/                API, validación, importes y datos demo
src/styles/             Tokens y estilos responsive
ODD/                    Plan de trabajo y dirección visual
```

- Guía viva: [ODD/lista de tareas.md](ODD/lista%20de%20tareas.md).
- Diseño y supuestos: [ODD/direccion visual.md](ODD/direccion%20visual.md).
- Contrato del cliente HTTP: [src/lib/README.md](src/lib/README.md).
