# Catálogo público y carrito (sin UI)

## Exports públicos

`src/lib/catalog.ts`:

- Tipos `Product`, `Category`, `Page<T>` y `CatalogFilters`.
- `DEMO_MODE`: únicamente `import.meta.env.VITE_DEMO_MODE === 'true'`.
- `getCatalog(filters?: CatalogFilters, signal?: AbortSignal): Promise<Page<Product>>`.
- `getProduct(id: number, signal?: AbortSignal): Promise<Product>`.
- `getCategories(signal?: AbortSignal): Promise<Category[]>`.
- `resolveImage(url: string | null | undefined): string | null`.
- `formatPrice(price: string | number): string` (ARS, locale `es-AR`).
- `priceToCents(price: string): number` (centavos enteros seguros, sin redondeo).
- `ApiError`: `status`, `details`, `retryAfter` (cabecera original o null),
  `retryAfterMs` (demora calculada o null), `cause`. `status === 0` indica un error
  local/de red/configuración; una respuesta inválida conserva su status HTTP.
  Las cancelaciones conservan el motivo de `AbortSignal`/`AbortError` y no se
  convierten en `ApiError`. No hay reintentos automáticos ni fallback demo.

`src/lib/demo.ts`: `DEMO_PRODUCTS` y `DEMO_CATEGORIES`, datos sintéticos explícitos,
no inventario real. Las funciones públicas devuelven copias independientes.

`src/features/cart/store.ts`:

- Tipos `CartItem` y `CartState`.
- `useCart`: hook Zustand con `items`, `add(product, quantity = 1)`,
  `setQuantity(id, quantity)`, `remove(id)` y `clear()`; también admite
  `useCart.getState()` y la API de persistencia de Zustand.
- `subtotalCents(items: readonly CartItem[]): number`.

Los módulos `money.ts` y `validation.ts` son detalles internos compartidos.

## Configuración y comportamiento

- `VITE_API_BASE_URL`: opcional; por defecto `/api` (proxy de Vite). Incluye `/api`
  en la base si usas una URL absoluta. No admite credenciales, query ni fragmentos.
- `VITE_MEDIA_BASE_URL`: opcional. Los paths `/media/...` se resuelven contra su
  origen; los paths relativos, contra ese directorio. Sin esta variable se usa
  el origen de la API, no su prefijo `/api`. Las imágenes inseguras devuelven null.
- `VITE_DEMO_MODE=true`: usa exclusivamente el dataset demo. Filtros por ID de
  categoría, búsqueda por nombre/color/talle, orden por `name`/`price` (con `-`
  para descendente y múltiples campos separados por comas), páginas de 12.
  Con ocho productos solo existe la primera página; una página posterior da 404.
- Todas las peticiones públicas usan `credentials: 'omit'`, sin Authorization,
  sin referer y sin seguir redirecciones. Categorías: máximo 100 páginas/10000
  registros, mismo origen y pathname exacto, sin credenciales ni fragmentos;
  se detectan ciclos y se agrupan IDs repetidos.
- Persistencia: claves `ecommerce:cart:demo:v1` y `ecommerce:cart:live:v1`.
  Solo se guardan items. Se validan productos/cantidades y se agrupan IDs al
  hidratar; se descartan líneas inválidas y versiones desconocidas. La ausencia
  o los errores de localStorage no impiden usar el carrito en memoria.
- Cantidades: enteros positivos seguros, límite 10000 por producto (se satura).
  `add` ignora cantidades inválidas/no positivas. `setQuantity` ignora valores
  fraccionarios/no finitos/inseguros; con enteros <= 0 elimina el item.
  Añadir otra vez el mismo ID actualiza su snapshot y acumula su cantidad.
- Los importes son decimales no negativos con hasta dos posiciones, sin signos,
  exponentes ni separadores locales. Los importes/subtotales fuera del rango de
  enteros seguros lanzan errores en lugar de perder precisión. Los precios del
  carrito son snapshots informativos: el backend debe revalidarlos al comprar.

## Pruebas

Con React, Vite, TypeScript, Zustand y Vitest instalados por el proyecto padre:

```sh
npx vitest run src/lib src/features/cart
```

Las pruebas importan sus APIs de Vitest y funcionan en entorno `node`; no necesitan
componentes, DOM ni servicios externos. Cubren precisión monetaria, contrato HTTP,
validación/cancelación, Retry-After, imágenes, paginación segura, modo demo,
agrupación/límites del carrito e hidratación/persistencia no confiable.
