# Guía de construcción del frontend

## Objetivo

Construir en `FrontEcommerce` una tienda de moda para ropa, zapatillas y accesorios con React, Vite y TypeScript, conectada al backend Django REST Framework de `ecommerce`.

Primero se implementará el circuito del cliente: explorar productos, gestionar el carrito, iniciar sesión, confirmar un pedido y consultar su estado. El panel administrativo se abordará después.

El diseño seguirá la skill `frontend-design` instalada en `.agents/skills/frontend-design/SKILL.md`. No requiere UX Pilot.

## Cómo usar esta guía

- `[x]` indica trabajo realizado; `[ ]`, trabajo pendiente.
- No marcar una funcionalidad como terminada si sólo tiene una maqueta o datos simulados.
- Al terminar una tarea, registrar la comprobación realizada y cualquier limitación relevante.
- Actualizar este documento en cada entrega, conservando pendientes y decisiones abiertas.
- No modificar el backend sin identificar y acordar previamente la necesidad.
- Los nombres de rutas y la estructura técnica de esta guía son propuestas hasta su implementación.

## Estado actual

| Etapa                   | Estado                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Análisis inicial        | Contratos públicos y circuito transaccional verificados contra Django aislado                                          |
| Guía de trabajo         | Creada                                                                                                                 |
| Identidad y diseño      | Propuesta implementada: Andar, nombre provisional; identidad final pendiente                                           |
| Base React + Vite       | Implementada y validada                                                                                                |
| Integración con API     | Lecturas y mutaciones verificadas con datos sintéticos en Django aislado                                               |
| Tienda y cuenta         | Catálogo con imagen, registro, login, perfil y logout verificados en Django aislado. SMTP pendiente                    |
| Checkout y pedidos      | Compra, recuperación idempotente, cancelación y cumplimiento verificados con Django aislado                            |
| Panel administrativo    | Alta, relaciones, edición, ajuste de stock, activación y gestión de pedidos verificados en Django aislado              |
| Validación y despliegue | 544 pruebas del frontend, 7 escenarios Chrome, 835 pruebas SQLite y 4 de concurrencia PostgreSQL. Despliegue pendiente |

**Próximo paso:** configurar el dominio y SMTP del entorno de destino y repetir las comprobaciones de publicación. La instancia local del puerto 8000 ya incluye `4446b42`. La identidad definitiva y las ampliaciones de backend siguen pendientes.

## 0. Preparación y análisis

- [x] Revisar la estructura inicial de ambos proyectos.
- [x] Leer el contrato de API y la documentación de autenticación.
- [x] Contrastar el catálogo documentado con vistas, modelos y serializadores.
- [x] Identificar los límites de pagos, logística, facturación y variantes.
- [x] Instalar y leer la skill `frontend-design` de `anthropics/skills`.
- [x] Crear esta guía de seguimiento.
- [x] Revisar los contratos concretos de perfil, categorías y geografía antes de implementar sus consumidores.
- [x] Revisar contratos de pedidos, snapshots, pagos manuales y transiciones antes de implementar sus consumidores.
- [x] Verificar versiones disponibles de Node.js y del gestor de paquetes: Node 26.3.0 y npm 11.16.0.
- [x] Confirmar disponibilidad del backend local tras reiniciarlo: catálogos privados de colores/talles activos y detalle privado con arrays reales de relaciones. Esta actualización no ejecuta seeds ni modifica datos.
- [x] Comprobar la API en ejecución: en la revisión inicial health correcto y catálogo/categorías vacíos; en la fase posterior se verificaron 6 colores, 7 talles y lectura de IDs reales del detalle privado. Las cantidades observadas no son constantes del contrato.

**Criterio de finalización:** entorno y contratos verificados, sin asumir que la documentación equivale a una prueba de funcionamiento.

## 1. Brief e identidad visual

Aplicar el proceso de la skill: planificar, revisar contra el brief, construir y criticar.

- [ ] Definir o confirmar el nombre de la tienda y su público objetivo.
- [ ] Confirmar el estilo de indumentaria y si existen logo, fotografías o identidad de marca.
- [ ] Acordar el alcance visual inicial: catálogo/inicio, detalle, carrito y autenticación.
- [x] Proponer una paleta de 4 a 6 colores con nombre, hexadecimal y función.
- [x] Elegir una o dos familias tipográficas y una escala de tamaños y pesos.
- [x] Definir espaciados, anchos de contenido, radios, bordes y jerarquía de controles.
- [x] Comparar alternativas de distribución mediante wireframes de escritorio y móvil.
- [x] Explicar qué decisiones vinculan el diseño con esta tienda y no con una plantilla genérica.
- [x] Revisar y ajustar el plan antes de implementar las pantallas.
- [x] Registrar la dirección propuesta en `ODD/direccion visual.md`; no implica aprobación definitiva de marca.

**Criterio de finalización:** brief definido, dirección visual revisada y tokens suficientes para construir una interfaz coherente.

## 2. Base técnica

Stack propuesto: React, Vite, TypeScript, React Router, TanStack Query, React Hook Form, Zod y Zustand. Confirmar versiones compatibles al instalar; incorporar cada dependencia cuando tenga una función concreta.

- [x] Inicializar React + Vite + TypeScript preservando `ODD`, las skills y archivos existentes.
- [x] Elegir npm y conservar `package-lock.json` como único lockfile de paquetes.
- [x] Configurar scripts de desarrollo, build, lint y pruebas.
- [x] Organizar `src/app`, `src/components`, `src/features`, `src/lib` y `src/styles`.
- [x] Configurar navegación, layouts y página de ruta inexistente.
- [x] Crear configuración de entorno y `.env.example` sin secretos.
- [x] Elegir proxy Vite local para `/api` y `/media` y documentar la opción.
- [x] Configurar el cliente HTTP y tipos de datos compartidos del catálogo público.
- [x] Incorporar Vitest, Testing Library y Playwright; pruebas de compra se añadirán al implementar checkout.
- [x] Verificar que la base compila y que lint y pruebas iniciales pasan.

**Criterio de finalización:** proyecto ejecutable y compilable con instrucciones reproducibles.

## 3. Integración y reglas de API

Referencias del backend:

- `ecommerce/docs/api_guide.md`.
- `ecommerce/apps/person/README.md`.
- `ecommerce/core/settings.py`.
- OpenAPI: `/api/schema/`; documentación interactiva: `/api/docs/`.

- [x] Configurar origen local de Vite, puerto 5173, y proxy al backend en puerto 8000.
- [ ] Alinear `CORS_ALLOWED_ORIGINS` cuando se utilice acceso directo entre orígenes.
- [ ] Alinear `FRONTEND_URL` para los enlaces de correo; el valor predeterminado de desarrollo del backend es `http://localhost:3000`.
- [x] Implementar y probar resolución de imágenes relativas/absolutas; comprobación con media real pendiente de datos.
- [x] Consumir `count`, `next`, `previous` y `results`, no el alias `products`; validar paginación multipágina con datos reales cuando existan.
- [x] Normalizar errores de cuenta por campo/anidados y mostrar mensajes seguros para errores generales (`detail`, `error`, `non_field_errors`); catálogo conserva su manejo de errores.
- [x] Diferenciar los errores de red, acceso, recurso ausente, conflicto, límite de consultas y servicio temporalmente indisponible en las pantallas principales. En checkout, bloquear el pedido si falla la revisión de disponibilidad y respetar `Retry-After` en respuestas `429` y `503` del POST sin perder la clave del intento.
- [x] Respetar `Retry-After` en formularios de cuenta y evitar reintentos automáticos; extender la política a futuras mutaciones de checkout.
- [x] Limitar llamadas redundantes mediante TanStack Query, debounce y revalidación controlada; sin reintentos automáticos.
- [x] Restringir paginación de categorías, omitir credenciales en lecturas públicas y no registrar tokens. Autenticación implementada en la segunda entrega.
- [x] Integrar catálogos privados paginados `{id, title}` de colores/talles; validar páginas completas e IDs, sin seguir URLs de paginación externas con el token.
- [x] Consumir `category_ids`/`supplier_ids` reales y validar arrays de IDs enteros positivos sin duplicados. Si falta un array, conservar su ausencia, no transformarla en `[]`.

**Criterio de finalización:** capa de API probada con respuestas reales y fallos controlados.

## 4. Sistema de interfaz

- [x] Implementar los tokens visuales definidos en la etapa de diseño.
- [x] Crear encabezado, navegación móvil, contenedor principal y pie de página.
- [x] Crear botones, enlaces, campos, selectores, avisos y componentes de carga para esta entrega.
- [x] Definir estados de carga, vacío, error y éxito en las pantallas implementadas.
- [x] Incorporar etiquetas, HTML semántico, foco visible y navegación por teclado; auditoría exhaustiva pendiente.
- [x] Gestionar foco y cierre por teclado en el menú móvil y en las confirmaciones de gestión y pedidos. Los formularios de confirmación son secciones en línea.
- [x] Respetar `prefers-reduced-motion` y evitar animación decorativa innecesaria.
- [x] Revisar contraste y distribución con axe-core y Chrome a 320, 768 y 1440 px en las rutas detalladas en el registro, con un nombre de producto de 100 caracteres.

**Criterio de finalización:** componentes accesibles y coherentes, no sólo una pantalla estática.

## 5. Catálogo y detalle

API principal: `GET /api/product/public_catalog/`, `GET /api/product/{id}/public_detail/` y `GET /api/category/public_list/`.

- [x] Mostrar productos con imagen, nombre, precio ARS, talle y color. Verificado en catálogo y detalle contra Django con un producto sintético.
- [x] Implementar categorías, búsqueda con debounce y ordenamiento admitido por la API; probados con dataset demo y contratos simulados.
- [x] Mantener filtros y página en la URL para compartir y recuperar la navegación.
- [x] Incorporar paginación y reiniciarla al cambiar filtros; prueba multipágina real pendiente de datos.
- [x] Diseñar estados sin resultados, sin imagen y de error de carga.
- [x] Crear detalle público con cantidad y acción para agregar al carrito; probado con demo, pendiente de producto real.
- [x] Tratar cada `id` como una variante independiente; no agrupar productos por nombre.
- [x] No inventar cantidades de stock, descuentos, reseñas, descripciones ni galerías. Demo explícita sin fallback automático.
- [x] Definir cómo obtener las opciones para filtros por ID. Las referencias privadas requieren administrador. Se documentó en `ODD/endpoints pendientes.md` el contrato público de facetas a acordar antes de implementar estos filtros.
- [x] Tratar un detalle no disponible sin afirmar que sabemos si se agotó, se desactivó o no existe.

**Criterio de finalización:** catálogo y detalle utilizables sin autenticación y conectados a la API real.

## 6. Carrito

- [x] Implementar estado del carrito con persistencia local validada y sin credenciales ni dirección; separar demo y real.
- [x] Agregar, quitar y modificar cantidades enteras positivas por variante.
- [x] Agrupar entradas del mismo `id` y calcular el contador de unidades.
- [x] Mostrar subtotal orientativo en ARS usando centavos enteros.
- [x] Revalidar disponibilidad y precio antes de preparar el intento; el backend sigue siendo la autoridad.
- [x] Bloquear artículos no disponibles y exigir revisión de cambios de precio sin modificar silenciosamente la compra.
- [x] Conservar el carrito al iniciar sesión o volver del login, usando un destino local validado.
- [x] Probar persistencia, cantidades y cálculos con pruebas unitarias y navegador en modo demo.

**Criterio de finalización:** carrito recuperable y editable que no se presenta como una reserva de inventario.

## 7. Autenticación y cuenta

- [x] Implementar registro con `username`, `email`, `password` y `persona`; probar mutaciones con API simulada, no con cuentas reales.
- [x] Consultar país/provincia/ciudad según contratos reales, con paginación y reinicio de selecciones dependientes; validar geografía real en modo lectura.
- [x] Implementar login, consulta del perfil y logout; probar éxito, errores, revocación fallida y expiración mediante respuestas simuladas.
- [x] Aplicar token DRF sólo en memoria, sin URLs ni claves de caché, y documentar que recargar requiere iniciar sesión de nuevo.
- [x] No asumir JWT ni refresh token: manejar `401` autenticado y solicitar nuevo login.
- [x] Separar rutas de cliente y gestión, esperando el perfil y el grupo `Administrador`; el servidor conserva la autorización efectiva.
- [x] Cancelar consultas en curso y limpiar datos privados de la caché al cerrar sesión o cambiar de cuenta.
- [x] Implementar solicitud y confirmación de recuperación de contraseña; respuestas simuladas, sin envíos reales.
- [x] Implementar solicitud y confirmación de verificación de email; no afirmar entrega por una respuesta genérica.
- [x] Respetar `/password-reset/confirm/` y `/email-verification/confirm/` y retirar parámetros sensibles del historial visible, conservándolos sólo en memoria.
- [x] No consumir tokens por un GET, no incluir analytics/imágenes externas en esas páginas y mantener `no-referrer`.
- [x] No exigir verificación de email para ingresar ni añadir una barrera inexistente a futuras compras.
- [x] Mostrar perfil en modo lectura y accesos a pedidos y, para el rol correspondiente, a gestión.
- [x] Validar registro, login, perfil y logout contra Django con una cuenta sintética en una base aislada.
- [x] Verificar los enlaces de recuperación y verificación con `FRONTEND_URL` configurado y SMTP local aislado. Los correos llegaron al buzón de prueba y sus formularios se completaron en Chrome.
- [ ] Configurar `FRONTEND_URL` y el proveedor SMTP en el entorno de destino y comprobar la entrega allí.

**Criterio de finalización:** registro, login, logout y flujos de correo probados; no afirmar entrega efectiva sólo por una respuesta genérica.

## 8. Checkout

API principal: `POST /api/order/` con autenticación e `Idempotency-Key`.

- [x] Proteger checkout y recuperar su navegación después del login.
- [x] Mostrar resumen y dirección opcional validada según el contrato.
- [x] Usar «Confirmar pedido», no «Pagar ahora».
- [x] Enviar sólo artículos/cantidades y dirección opcional; no precios, total, estado ni propietario elegidos por el cliente.
- [x] Generar una clave por intento, congelando contenido y ID real de cuenta antes del POST.
- [x] Guardar intento/dirección en sessionStorage de la pestaña, sin tokens; conservar ante timeout, recarga y resultado desconocido.
- [x] Deduplicar envíos y bloquear compras nuevas mientras el resultado sea incierto.
- [x] Mantener clave/cuerpo en recuperación, incluso si el producto ya no está públicamente disponible; tratar conflictos definitivos por separado.
- [x] Mostrar confirmación y datos recibidos del servidor, sin confundir pedido con pago.
- [x] Retirar sólo líneas sin cambios posteriores; no vaciar la bolsa de otra sesión ni retener artículos comprados por haber aceptado un precio actualizado.
- [x] Probar `201`, replay `200`, `409`, almacenamiento corrupto/no disponible, red cortada y recuperación después de recarga con fixtures.
- [x] Validar checkout transaccional contra Django en una base aislada. Una respuesta descartada tras el `201` se recuperó con `200`, el mismo pedido y una sola reserva. La cancelación restituyó la unidad reservada.

**Criterio de finalización:** una compra real genera un único pedido incluso si se pierde la respuesta y se reintenta.

## 9. Pedidos del cliente

API principal: `GET /api/order/my_orders/`, `GET /api/order/{id}/` y `POST /api/order/{id}/cancel/`.

- [x] Mostrar listado propio paginado, filtros por estado y estado vacío.
- [x] Mostrar snapshots, importes, dirección e historial sin sustituirlos por datos actuales.
- [x] Traducir estados y separar reserva, pago confirmado, envío, entrega y cancelación.
- [x] Mostrar vencimiento real del servidor; el reloj no cancela pedidos por su cuenta.
- [x] Confirmar explícitamente la cancelación de pendientes y refrescar tras éxito o conflicto.
- [x] Consultar el estado real cuando cambia o vence una reserva, sin inventar cancelación.
- [x] Mantener pedidos `legacy_incomplete` en lectura.
- [x] No ofrecer cancelación de pagados, reembolsos ni tracking no implementados.

**Criterio de finalización:** el cliente puede consultar y cancelar un pendiente propio sin acceder a pedidos ajenos.

## 10. Panel administrativo

Ruta implementada: `/gestion`. Las operaciones se conectan a contratos existentes; los faltantes se documentan para desarrollar después.

- [x] Revisar contratos y documentar faltantes en `ODD/endpoints pendientes.md`, sin editar backend.
- [x] Crear layout y protección por grupo real `Administrador`.
- [x] Implementar listado y edición multipart de nombre, precio, activo e imagen, conservando relaciones por omisión.
- [x] Habilitar formulario de alta con GET `/api/color/` y `/api/size/` válidos, completos y no vacíos, seleccionando IDs reales. Mantener bloqueo si faltan, están vacíos o sus contratos son incompatibles.
- [x] Mantener el alta centrada en datos de venta, imagen opcional, stock inicial, color y talle; tras crear, navegar al editor para asignar relaciones.
- [x] Habilitar edición inequívoca con `category_ids`/`supplier_ids` del detalle privado y listados administrativos de categorías/proveedores, sin inferir IDs por etiquetas.
- [x] Guardar relaciones mediante PATCH JSON con `categories`/`suppliers`, separado del multipart de imagen/datos de venta: omitir conserva, `[]` vacía con confirmación explícita si había elementos.
- [x] Conservar IDs actuales que no figuren en los listados salvo eliminación explícita; bloquear la relación cuyo array de IDs falte o cuyo catálogo no esté listo.
- [x] Bloquear el editor ante resultado incierto y exigir recargar el producto descartando la selección local; no reintentar la escritura automáticamente.
- [x] Validar alta/relaciones: 32 nuevos tests del editor, 544 unitarios/componentes totales y 48 escenarios comerciales Chrome aprobados en 320/390/768/1440 px. Casos de IDs duplicados por nombre, omisión/vaciado, referencias ausentes y recuperación sin repetir PATCH.
- [x] Validar en Chrome el alta desde catálogos, la asignación de categoría y proveedor, y el vaciado del proveedor conservando la categoría, con Django aislado y datos sintéticos.
- [x] Integrar la idempotencia de `update_stock` y `toggle_status` desde `8586418`. Guardar en la pestaña la clave y los datos por cuenta y producto, y recuperar manualmente la misma operación.
- [x] Activar/desactivar con confirmación y gestionar borrado protegido, recomendando desactivar.
- [x] Ajustar stock sólo mediante `update_stock`. Ante un resultado incierto, bloquear otras ediciones del producto y ofrecer recuperar el mismo ajuste. Mostrar las existencias vigentes con una lectura posterior.
- [x] Mostrar filtros de stock bajo y agotado. Combinar en gestión con color y talle seleccionados desde los catálogos privados, guardar los IDs en la URL y reiniciar la página al cambiar un filtro.
- [x] Consultar pedidos administrativos con filtros y paginación.
- [x] Registrar únicamente pago conciliado manualmente con referencia, importe exacto y confirmación explícita.
- [x] Registrar envío/entrega sólo en los estados permitidos.
- [x] Bloquear mutaciones de pedidos históricos incompletos.
- [x] Diferir el CRUD visual independiente de categorías/proveedores; sus endpoints existentes no necesitan inventarse nuevamente.
- [x] No inventar métricas ni auditoría de stock por API; historial de movimientos queda documentado como ampliación opcional.

**Criterio de finalización:** operaciones autorizadas, con manejo de conflictos y sin simular cobros bancarios ni automatización logística.

## 11. Validación y publicación

- [x] Ejecutar pruebas de carrito, importes, transporte privado y recuperación idempotente.
- [x] Ejecutar pruebas de controles de formulario, contraseñas, errores, sesión y peticiones. Ampliarlas al implementar checkout.
- [x] Probar con Playwright el circuito artículo → bolsa → login → checkout → pedido → cancelación, mediante API interceptada.
- [x] Probar conflictos de stock/clave, expiración de sesión, replay y red cortada mediante pruebas unitarias y navegador con fixtures.
- [x] Probar separación visual y acceso a consultas de cliente/administrador. En la fase posterior se verificaron en vivo GET `/api/color/` y GET `/api/size/`: anónimo `401`, administrador `200`, Visitante `403`.
- [x] Verificar en Django aislado edición de producto, ajuste de stock, desactivación y reactivación, registro manual de pago, envío y entrega. Comprobar rechazo de escrituras de producto por un cliente y de lectura de un pedido ajeno.
- [x] Verificar desde la UI el borrado protegido (`409`) con un pedido asociado y con stock inicial auditado, y el borrado exitoso (`204`) para una variante sin movimientos ni pedidos.
- [x] Revisar capturas de inicio, cuenta, registro, checkout y gestión en móvil/escritorio. Auditoría visual exhaustiva del resto pendiente.
- [x] Revisar teclado, foco, contraste y movimiento reducido en Chrome en las vistas y acciones registradas. La revisión automática se complementó con pruebas de teclado, con una revisión de lectores de pantalla todavía pendiente.
- [x] Ejecutar lint, tipos, formato, 409 pruebas unitarias/componentes y build con carga diferida de checkout/pedidos/gestión en la tercera entrega (antecedente histórico, no validación de los cambios nuevos).
- [x] Registrar antecedentes posteriores comunicados: frontend con 512 pruebas aprobadas antes de los nuevos tests; backend con 98 tests aislados SQLite aprobados en fase anterior. No son conteos finales de esta actualización.
- [x] Cerrar validación de esta integración: build, lint, formato, 544 tests unitarios/componentes y 110 escenarios de navegador aprobados (48 comercio, 40 cuenta, 16 tienda demo, 6 lectura real). Capturas del editor de relaciones revisadas en móvil/escritorio.
- [x] Verificar el fallback del build servido por Apache local, incluidos accesos directos a productos y flujos de correo. API, media y assets inexistentes devolvieron `404`.
- [ ] Repetir la validación de rutas, cabeceras y HTTPS en el dominio de destino.
- [x] Documentar API, CORS/proxy, media, HTTPS y cabeceras de producción en `README.md`.
- [x] Actualizar `README.md` con instalación, comandos, configuración y limitaciones.
- [x] Registrar exactamente qué validaciones se ejecutaron y qué queda sin verificar.

**Criterio de finalización:** entrega reproducible, validada y sin presentar funcionalidades pendientes como integraciones terminadas.

## Límites acordes al backend actual

No incluir en el alcance inicial como funcionalidades terminadas:

- Cobro con tarjeta, pasarela, validación bancaria automática o webhooks.
- Reembolsos y devoluciones.
- Cálculo de envío, transportista o tracking.
- Facturación fiscal real con AFIP.
- Promociones, cupones e impuestos adicionales.
- Agrupación fiable de variantes por producto base, SKU único, descripción comercial o galería múltiple.

Cualquier incorporación requiere revisar y, cuando corresponda, ampliar el backend antes de ofrecerla en la interfaz.

## Decisiones abiertas

| Decisión                                 | Situación                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Nombre, público e identidad de marca     | Andar y moda urbana como propuesta; confirmación final pendiente                                          |
| Dirección visual y fotografías           | Blanco/cobalto, DM Sans + Space Grotesk; fotos Unsplash de referencia a reemplazar                        |
| Versiones y gestor de paquetes           | npm, React 19, Vite 8 y TypeScript 5.9; versiones exactas en lockfile                                     |
| Acceso a Django por proxy o CORS directo | Proxy Vite en desarrollo; producción debe configurar proxy o CORS explícitamente                          |
| Sesión persistente                       | Propuesta inicial: token en memoria; persistencia segura requiere diseño adicional                        |
| Instrucciones para pago manual           | Falta definir contenido comercial real; no inventar datos bancarios                                       |
| Panel administrativo                     | Alta, relaciones, edición, ajuste de stock, activación y gestión de pedidos verificados en Django aislado |

## Registro de avances

### Recuperación idempotente de stock y activación

- Swagger del puerto 8000 publica `Idempotency-Key` para ambos PATCH. El equipo de backend informó 846 pruebas y 47 subpruebas en PostgreSQL, incluidas operaciones simultáneas. También documentó el borrado protegido por movimientos de stock inicial y agregó los encabezados CORS.
- En Chrome con Django `8586418` y SQLite temporal, el primer PATCH de cada operación devolvió `200`, se descartó esa respuesta y se recargó el navegador. Al recuperar desde la interfaz, el mismo encabezado y cuerpo devolvieron `Idempotency-Replayed: true`. El replay no retiró stock ni alternó el estado una segunda vez. Una clave de retiro usada con una cantidad y acción distintas devolvió `409`.
- Se aplicó otro cambio de stock y otro cambio de estado entre el primer PATCH y su replay. El editor mostró los datos actuales de Django en ambos casos. Las mutaciones se realizaron sobre datos sintéticos, fuera de la instancia del puerto 8000. La base aislada registró stock inicial 20, retiro de 13 y alta posterior de 2, sin movimientos duplicados.
- Pasaron build, lint, formato, 550 pruebas del frontend y 52 escenarios de comercio en Chrome. Los 6 escenarios de lectura contra el puerto 8000 pasaron al ejecutarse con un worker. La primera corrida concurrente falló en geografía, que respondió correctamente en la repetición secuencial.

### Catálogos de gestión y recuperación de checkout

- En el puerto 8000 se confirmó que Swagger responde, OpenAPI publica `GET /api/color/` y `GET /api/size/` y el detalle documenta `category_ids` y `supplier_ids`. Los dos GET devolvieron `401` sin sesión. El equipo de backend informó la actualización a `569b617`, los permisos de Administrador y Visitante, el rechazo de POST con `405` y 99 pruebas aprobadas.
- El listado de gestión filtra por IDs de color y talle con las opciones de Django. Conserva el resto de los filtros del enlace y reinicia la paginación al cambiar una selección. En Chrome a 390 y 1440 px se verificó la combinación de color, talle y stock bajo contra Django aislado. El listado y el alta compartieron los catálogos durante la navegación.
- Checkout bloquea el POST si la revisión de disponibilidad falla, incluso cuando la pantalla conserva precios anteriores. Un `503` del POST con `Retry-After` conserva la clave y el cuerpo, espera el plazo del servidor incluso tras recargar y permite recuperar el mismo intento.
- Pasaron build, lint, formato y 548 pruebas unitarias y de componentes. Chrome aprobó 52 escenarios de comercio, 6 de lectura contra el puerto 8000 y los 2 recorridos administrativos aislados. Las comprobaciones contra el puerto 8000 fueron de lectura.

### Accesibilidad, borrado protegido y prueba de publicación local

- Se corrigieron nombres accesibles de la bolsa, las imágenes enlazadas del catálogo y el enlace de marca de cuenta. El menú móvil admite Escape desde el botón o los enlaces. Las confirmaciones de productos y pedidos reciben el foco al abrirse y lo devuelven al control de origen al cancelar. El conflicto de borrado se muestra junto a la confirmación.
- axe-core 4.14.1 ejecutó comprobaciones WCAG 2.0/2.1 A y AA en 30 combinaciones de vista y ancho. Se revisaron inicio, catálogo, dos detalles, bolsa, ingreso, registro, ambos enlaces de correo y edición de producto a 320, 768 y 1440 px. No se detectaron infracciones automáticas ni desbordamiento horizontal en esas muestras. Una variante usó un nombre de 100 caracteres. Queda pendiente una revisión con lector de pantalla.
- En Django aislado `569b617`, el DELETE devolvió `409` para un producto con un pedido y para otro con un movimiento de stock inicial pero sin pedidos. El primer producto y su pedido conservaron sus datos. Una variante con stock cero y sin movimientos ni pedidos devolvió `204`. El frontend vuelve al listado sin volver a consultar el detalle eliminado. Se agregó una prueba de regresión para el caso en que esa lectura devolvería `404`.
- El build servido por Apache local abrió rutas directas de producto y de correo. El proxy entregó JSON y preservó los `404` de API, media y assets. Se comprobó el servicio de archivos y las cabeceras `Referrer-Policy` y `X-Content-Type-Options`. Django entregó los dos correos a un SMTP local aislado. Chrome abrió los enlaces, confirmó la verificación y permitió ingresar con la contraseña actualizada. El proveedor SMTP, HTTPS y los orígenes del entorno de destino siguen por validar.
- Validación del frontend de esta entrega: build, lint, formato, 545 pruebas unitarias y de componentes, 16 escenarios de tienda, 48 de comercio, 40 de cuenta y 6 de lectura contra el backend del puerto 8000 en Chrome.

### Comprobación de la instancia local en el puerto 8000

- La instancia en `http://localhost:8000` respondió `200` en Swagger y en `/health/ready/`. Pasaron los 6 escenarios de lectura del frontend en Chrome de escritorio y móvil, con 2 productos y 2 categorías disponibles en el catálogo público durante la prueba.
- Los GET de `/api/color/` y `/api/size/` devolvieron `404`. OpenAPI tampoco publicó esas rutas ni los campos `category_ids` y `supplier_ids` en `ProductDetail`. El alta y el editor de relaciones requieren levantar una revisión que incluya `4446b42`, tal como se comprobó en la instancia aislada. Esta revisión usó únicamente lecturas.

### Validación transaccional en Django aislado — 2026-12-21

- El checkout local `6106b51` devolvió `404` para colores y talles y omitió los arrays de IDs en el detalle. El commit `4446b42` incorpora esos contratos. La prueba completa usó `origin/main` en `569b617`, desde un checkout temporal, con Django 5.2.17 del entorno local. La rama de trabajo del backend quedó en `6106b51`.
- Chrome verificó alta con imagen, asignación y vaciado de relaciones, edición, ajuste de stock y activación. También verificó registro, logout, login, compra con dirección, acceso al pedido propio, cancelación y el circuito administrativo de pago manual, envío y entrega. El pago usó una referencia sintética.
- El primer POST de checkout llegó a Django y devolvió `201`. Se descartó esa respuesta en el navegador. Tras recargar e iniciar sesión, se repitieron la clave y el cuerpo, Django devolvió `200` con el mismo ID, el cliente tuvo un solo pedido y el stock quedó en 7 de 8 unidades. La cancelación devolvió el stock a 8.
- Validación de esta entrega: build y 544 pruebas del frontend, 1 circuito transaccional de escritorio y 6 escenarios de lectura en Chrome de escritorio/móvil. En el backend revisado pasaron 835 pruebas con SQLite, con 5 omitidas, y 4 pruebas de concurrencia en PostgreSQL temporal. Los tests de Django emitieron avisos por el directorio `staticfiles` ausente en el checkout aislado.
- Las escrituras se hicieron sobre SQLite temporal con cuentas y artículos sintéticos. Quedan pendientes SMTP, prueba del entorno desplegado y la auditoría de accesibilidad. El circuito transaccional de navegador se ejecutó en escritorio.

### Actualización de contratos e integración administrativa — 2026-12-12

- Se conserva el historial de entregas anterior: los bloqueos de alta/relaciones allí descritos corresponden a ese momento, no al estado actual.
- Backend reiniciado: GET `/api/color/` y GET `/api/size/` activos, paginados con opciones `{id, title}`; 6 colores y 7 talles observados. Permisos live verificados: anónimo `401`, administrador `200`, Visitante `403`. El detalle privado devuelve `category_ids`/`supplier_ids` como arrays reales.
- Integración existente revisada en `src/lib/admin-api.ts`, `src/features/management/ProductRelationsEditor.tsx` y el formulario de producto: alta habilitada con catálogos válidos y relaciones editables después desde el producto creado.
- Contrato: lectura por `category_ids`/`supplier_ids`, escritura por `categories`/`suppliers` mediante PATCH JSON independiente del multipart. Omitir conserva; `[]` vacía con confirmación si había elementos. Se preservan referencias desconocidas salvo eliminación explícita y se bloquea la edición de relaciones sin IDs. Resultado incierto exige recarga y descartar selección local antes de otra escritura.
- Validación: backend con 98 tests aislados SQLite aprobados durante la verificación. Frontend con build, lint, formato y 544 pruebas unitarias/componentes aprobados; Chrome con 48 escenarios comerciales, 40 de cuentas, 16 de tienda demo y 6 de lectura contra Django aprobados. Capturas responsive del editor revisadas. No se declara validación transaccional completa contra Django: las escrituras se simularon sin alterar datos reales.
- Siguen pendientes idempotencia de stock/alternancia, movimientos de inventario y las demás ampliaciones documentadas, además de pruebas reales autorizadas, SMTP y despliegue.
- Alcance: adaptador administrativo, editor de relaciones independiente, pruebas unitarias/de navegador y documentación del frontend. Sin cambios en código del backend, datos comerciales ni commit.

### Tercera entrega — 2026-12-12

- Documento solicitado: `ODD/endpoints pendientes.md`, con rutas, métodos, permisos, contratos, prioridades y pantallas dependientes. No se desarrollaron endpoints nuevos en Django.
- Checkout: intento por cuenta real y pestaña, clave/cuerpo inmutables, dirección opcional, revisión de precio, recuperación después de red cortada/recarga y protección de cambios posteriores en la bolsa.
- Pedidos: listado/detalle, snapshots, reserva, estados, cancelación y bloqueo de históricos incompletos.
- Gestión: rutas por grupo `Administrador`, productos, edición multipart, stock dedicado, activación/borrado protegido, pago manual y transiciones administrativas. Alta bloqueada explícitamente por falta de catálogos de colores/talles; relaciones conservadas hasta disponer de IDs inequívocos.
- Revisión: corregida reconciliación tras aceptar precios nuevos, validación de importes persistidos y bloqueo/revisión de ajustes de stock o activación inciertos. Las ampliaciones de idempotencia necesarias en backend quedan documentadas.
- Validación: 409 pruebas unitarias/componentes aprobadas; 36 escenarios comerciales y 16 de tienda aprobados en 320/390/768/1440 px. Cuentas: 36 aprobados en suite y 4 de navegación/logout aprobados tras sincronizar la prueba con la llegada al catálogo. 6 escenarios de lectura contra Django real aprobados por separado, sin crear pedidos ni alterar inventario.
- Vite 8 bloqueó el inicio de una suite al coincidir con otro servidor de prueba del proyecto; se documentó ejecutar suites de navegador secuencialmente, sin eludir el bloqueo.
- Límites: las mutaciones comerciales se simularon en navegador. Falta validación autorizada de extremo a extremo con datos reales, SMTP y despliegue. Las integraciones de pago, logística y facturación no se simulan como terminadas.

### Segunda entrega — 2026-12-12

- Cuenta: login, registro con geografía, perfil protegido, logout, recuperación y verificación por correo.
- Seguridad: token sólo en memoria, claves de caché sin tokens, cancelación/limpieza de consultas privadas, validación del retorno local y confirmación de enlaces sólo por POST explícito.
- Revisión final: logout desacoplado de la pantalla, deduplicado y protegido contra cambios de sesión. Cambiar al catálogo mientras se revoca no cancela la petición ni causa una redirección tardía. Regresión probada en los cuatro viewports.
- Responsive: cuenta y formularios probados en 320, 390, 768 y 1440 px; capturas de cuenta y registro revisadas. Foco de errores corregido para esperar a que finalice el envío del formulario.
- Validación: build, lint, formato y 250 pruebas unitarias/componentes aprobados; 40 escenarios de cuentas aprobados en lotes por viewport; 16 escenarios de tienda/demo y 6 escenarios de lectura contra Django aprobados.
- La ejecución conjunta de navegadores agotó su límite de 120 segundos; se completó la validación de cuentas en lotes más pequeños y se limitaron workers a dos para próximas ejecuciones.
- Límite: los POST de cuentas/correo se interceptaron con fixtures. No se crearon usuarios ni se enviaron mensajes en el backend real. Se validó geografía real sin enviar el registro. Falta prueba autorizada con cuenta y SMTP reales.
- Siguiente entrega: checkout idempotente y pedidos. Configuración de correo del backend y aprobación final de marca pendientes.

### Historial anterior

| Fecha      | Entrega                                                                                             | Validación / limitaciones                                                                                                                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-12 | Análisis inicial, instalación de `frontend-design` y guía de trabajo                                | Lectura estática del backend y verificación de archivos de la skill.                                                                                                                                                                                                       |
| 2026-12-12 | Primera entrega responsive de moda: dirección visual, React/Vite, inicio, catálogo, detalle y bolsa | Build y lint aprobados; 97 pruebas unitarias/componentes, 12 Playwright demo (320/390/768/1440 px) y 4 Playwright contra API real aprobadas. Backend disponible pero sin categorías/productos; no se alteraron datos. Autenticación, checkout y pedidos siguen pendientes. |
