# Endpoints pendientes para el frontend

Este documento distingue contratos **implementados e integrados** de ampliaciones **pendientes**. Los catálogos de la prioridad 1 y los IDs del detalle de la prioridad 2 ya están implementados en `ecommerce`, con tests y OpenAPI, y consumidos por el frontend. Tras reiniciar el backend local están activos; otros entornos deben desplegar esa versión y reiniciar/reconstruir según corresponda. **No todos los pendientes están resueltos:** la idempotencia de stock/alternancia y las propuestas opcionales continúan pendientes. La integración modifica el frontend, no desarrolla ni modifica endpoints del backend.

**Validación:** 98 tests de backend aislados sobre SQLite aprobados durante la verificación; permisos live de ambos catálogos comprobados (anónimo `401`, administrador `200`, Visitante `403`) y arrays reales comprobados en el detalle privado. Se observaron 6 colores y 7 talles, no cantidades fijas del contrato. Frontend: build, lint, formato y 544 pruebas unitarias/componentes aprobados; navegador Chrome con 48 escenarios comerciales, 40 de cuentas, 16 de tienda demo y 6 de lectura contra Django aprobados. Las escrituras se simularon, sin cambiar productos, pedidos ni stock reales: no equivale a validar todas las mutaciones comerciales contra Django.

## Prioridad 1 — catálogos para alta de variantes (resuelta e integrada)

### GET `/api/color/` — catálogo de colores

**Estado:** implementado, activo tras reiniciar el backend local e integrado en el alta. Se observaron 6 colores. Es un listado privado de API: no es una ruta pública ni habilita escrituras.

**Permisos implementados:** usuario autenticado del grupo `Administrador`. Sólo lectura; no crear ni modificar colores desde este endpoint. `401` sin autenticación, `403` sin ese grupo y `405` para métodos de escritura con un administrador.

**Parámetros:** `page` y `page_size` (máximo 100); `search` por título opcional. Orden estable por `title`, `id`.

```json
{
  "count": 2,
  "next": null,
  "previous": null,
  "results": [
    { "id": 25, "title": "Blanco" },
    { "id": 12, "title": "Negro" }
  ]
}
```

IDs y colores de este ejemplo son ilustrativos, no identificadores garantizados de la base.

**Pantalla integrada:** `/gestion/nuevo`, selector de color. El contrato también permite un selector de filtro en gestión, pero eso no implica que dicho selector ya esté implementado.

**Comportamiento actual:** `getProductVariantOptions` en `src/lib/admin-api.ts` carga ambos catálogos paginados y valida `{id, title}`, IDs y completitud. Construye las peticiones de página dentro de la API configurada: no sigue enlaces de paginación del servidor con el token. El alta queda habilitada con ambos catálogos válidos, completos y no vacíos, y opciones reales seleccionadas. Si una ruta no está disponible, el contrato es incompatible o faltan opciones, informa el bloqueo; no usa IDs fijos, escritura manual de IDs ni opciones ficticias.

### GET `/api/size/` — catálogo de talles

**Estado:** implementado, activo tras reiniciar el backend local e integrado en el alta; se observaron 7 talles. Listado privado de API, sin rutas de detalle ni escritura.

**Permisos y paginación implementados:** los mismos que para colores. `page_size` es 20 por defecto y se limita a 100; se admite `search` por título. Orden fijo por `title`, `id`, no por el valor numérico del talle.

```json
{
  "count": 3,
  "next": null,
  "previous": null,
  "results": [
    { "id": 32, "title": "40" },
    { "id": 8, "title": "L" },
    { "id": 7, "title": "M" }
  ]
}
```

**Pantalla dependiente:** `/gestion/nuevo`, selector de talle de ropa o calzado. No interpretar ni transformar números de talle: mostrar el título definido por el backend.

**Criterios compartidos cubiertos por tests de backend:**

- Devolver `401` sin sesión y `403` sin grupo `Administrador`, conforme al esquema DRF del proyecto.
- No exponer escritura ni ampliar permisos de Visitante por accidente.
- Aplicar paginación estándar, orden estable y límites razonables.
- Incluir ambos recursos en OpenAPI y añadir pruebas de permisos, paginación y datos vacíos.
- Mantener el contrato `{id, title}` o coordinar el cambio con `src/lib/admin-api.ts`.
- El usuario debe poder crear una variante con IDs reales obtenidos de estas consultas.

## Prioridad 2 — editar relaciones sin inferencias por nombre (resuelta e integrada)

### Ampliar GET `/api/product/{id}/`

**Estado:** implementado en el detalle privado. Se conservan `categories` y `suppliers` como cadenas y se agregan IDs reales, sin inferirlos por nombre ni exigir nombres únicos.

**Ampliación compatible implementada:** `category_ids` y `supplier_ids` son arrays de enteros de sólo lectura; cuando no hay relaciones se devuelven `[]`. Los campos anteriores se mantienen para no romper consumidores y sus cadenas no se deben interpretar como nombres garantizados.

```json
{
  "id": 101,
  "categories": ["Category object (14)"],
  "category_ids": [14],
  "suppliers": ["Proveedor de ejemplo"],
  "supplier_ids": [23]
}
```

**Permisos:** conservar filtrado por rol del endpoint; no ampliar la exposición de contactos de proveedores. La edición requiere `Administrador`.

**Pantalla dependiente:** edición de categorías y proveedores de una variante existente.

**Comportamiento actual:** el formulario multipart edita nombre, precio, activo e imagen y omite las relaciones y el stock mediante una lista explícita de campos permitidos. El editor independiente `src/features/management/ProductRelationsEditor.tsx` usa los IDs reales del detalle y los listados administrativos de categorías/proveedores; no convierte cadenas a IDs. El ajuste de stock permanece en su acción dedicada.

**No requiere nuevas rutas de escritura:** el serializer de actualización ya acepta `categories` y `suppliers` como arrays de IDs. Usar los nuevos arrays del detalle para preparar esa escritura, no enviar `category_ids`/`supplier_ids` como nombres de campos de actualización. Omitir una relación la conserva y enviar `[]` la vacía. Los listados administrativos de categorías y proveedores también existen.

**Integración del frontend implementada:** `ProductDetail` y `parseDetail` en `src/lib/admin-api.ts` consumen los arrays y validan IDs enteros positivos sin duplicados. Una API anterior que omita un array no se interpreta como una relación vacía: la edición de esa relación queda bloqueada, sin impedir leer el producto ni editar los campos compatibles. El contrato y ejemplos del backend están en `ecommerce/docs/api_guide.md`, secciones 3.1 y 3.2.

**Contrato de escritura y seguridad del editor:**

- `updateProductRelations` envía PATCH `/api/product/{id}/` con **JSON**, separado del formulario multipart de imagen/datos de venta. Ejemplo: `{"categories": [14]}` modifica sólo categorías; `{"suppliers": []}` vacía proveedores y conserva categorías. No se envían `category_ids`/`supplier_ids` como campos de escritura.
- Sólo se envían las relaciones modificadas: omitir conserva; `[]` borra. Si se vacía una relación previamente no vacía, el editor exige confirmación explícita. La separación de formularios conserva la semántica de arrays vacíos sin depender de su representación multipart.
- Los IDs actuales que no aparecen en el catálogo se muestran como referencias no disponibles y se conservan salvo eliminación explícita; no se descartan al cargar ni al modificar otras selecciones. Los nombres duplicados no se usan como identidad.
- Si falta el array de IDs de una relación, o su catálogo falla/no termina de cargar, esa relación no se puede editar ni guardar. No se deducen IDs ni se trata la ausencia de datos como una orden de borrado.
- Ante red cortada, timeout, error de servidor o respuesta de éxito incompatible, el resultado puede ser incierto: se bloquea el editor y se exige recargar el producto y descartar la selección local antes de preparar otra escritura. No se repite el PATCH automáticamente.
- El alta de la UI envía datos de venta, imagen opcional, stock inicial, color y talle; al confirmarse navega al editor del producto creado para asignar categorías/proveedores desde este formulario separado. No exige escribir IDs manualmente.

## Prioridad 3 — idempotencia de ajustes de stock y activación (pendiente)

**Endpoints existentes afectados:** PATCH `/api/product/{id}/update_stock/` y PATCH `/api/product/{id}/toggle_status/`.

Actualmente sumar stock o alternar activo no garantiza replay seguro si se pierde la respuesta. Propuesta: aceptar `Idempotency-Key`, guardar una huella por actor/producto/acción y devolver el mismo resultado para el mismo contenido; rechazar una clave reutilizada con otros datos. Debe ser transaccional y probado bajo concurrencia, no una deduplicación temporal sólo en memoria.

**Comportamiento actual del frontend:** sin reintentos automáticos. Ante un resultado incierto se consulta el producto, se bloquean las acciones de esa pantalla y se exige revisar los datos antes de preparar una operación nueva. No se promete recuperar una mutación de stock sin duplicarla hasta que exista soporte de idempotencia del servidor.

## Opcionales — no bloquean el circuito comercial actual

| Propuesta                                                | Dependencia y límites                                                                                                                                                         |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/api/product/{id}/stock_movements/`                 | Mostrar auditoría de inventario en gestión. Admin, paginado, sólo lectura; cantidades con signo, saldo, motivo y fecha. No reconstruir movimientos históricos inexistentes.   |
| Ampliar snapshot de línea con `color_name` y `size_name` | Mostrar nombres históricos de variante en pedidos. Deben guardarse al comprar; no completar pedidos viejos con nombres actuales fingiendo un snapshot.                        |
| Entidad producto base y endpoint de variantes            | Agrupar talles/colores de una misma prenda sin deducir relaciones por nombre. Requiere diseño de dominio, migraciones y contrato propios. No es un simple cambio de frontend. |
| PATCH de perfil                                          | Permitir editar datos de cuenta. Requiere validar permisos, email, duplicados y eventual reverificación; no se ofrece edición hasta definir este contrato.                    |

Estas propuestas opcionales **no están implementadas ni se presentan como disponibles** en la interfaz.

## Endpoints existentes reutilizados — no desarrollar de nuevo

| Flujo                  | Endpoints                                                                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Cuenta                 | `/api/register/`, `/api/login/`, `/api/profile/`, `/api/logout/`                                                                               |
| Correo                 | `/api/password-reset/`, `/api/password-reset/confirm/`, `/api/email-verification/`, `/api/email-verification/confirm/`                         |
| Geografía              | GET `/api/geo/countries/`, `/api/geo/provinces/?country_id=…`, `/api/geo/cities/?province_id=…`                                                |
| Catálogo               | GET `/api/product/public_catalog/`, `/api/product/{id}/public_detail/`, `/api/category/public_list/`                                           |
| Checkout               | POST `/api/order/` con `Idempotency-Key` y autenticación                                                                                       |
| Pedidos propios        | GET `/api/order/my_orders/`, GET `/api/order/{id}/`, POST `/api/order/{id}/cancel/`                                                            |
| Gestión de pedidos     | GET `/api/order/`, POST `/api/order/{id}/record_payment/`, POST `/api/order/{id}/transition/`                                                  |
| Gestión de variantes   | GET/POST `/api/product/`, GET/PATCH/DELETE `/api/product/{id}/`                                                                                |
| Stock y activación     | PATCH `/api/product/{id}/update_stock/`, PATCH `/api/product/{id}/toggle_status/`; GET `/api/product/low_stock/`, `/api/product/out_of_stock/` |
| Referencias existentes | CRUD administrativo de `/api/category/` y `/api/suppliers/`; GET privado paginado de `/api/color/` y `/api/size/` (sólo lectura)               |

## Integraciones que necesitan otro proyecto de contrato

Pasarela de pago, webhooks, devoluciones, cotización y tracking de envíos y emisión fiscal real no se resuelven agregando un botón ni una ruta ficticia. Siguen fuera del alcance implementado; necesitan contratos, credenciales, validación y desarrollo del backend. El registro manual de pago existente no inicia cobros.
