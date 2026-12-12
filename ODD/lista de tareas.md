# Guía de construcción del frontend

## Objetivo

Construir en `FrontEcommerce` una tienda de indumentaria con React, Vite y TypeScript, conectada al backend Django REST Framework de `ecommerce`.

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

| Etapa | Estado |
| --- | --- |
| Análisis inicial | Realizado mediante lectura de código y documentación; falta validación en ejecución |
| Guía de trabajo | Creada |
| Identidad y diseño | Pendiente |
| Base React + Vite | Pendiente |
| Integración con API | Pendiente |
| Tienda y cuenta | Pendiente |
| Checkout y pedidos | Pendiente |
| Panel administrativo | Etapa posterior |
| Validación y despliegue | Pendiente |

**Próximo paso:** definir el brief visual y el alcance de la primera versión antes de escribir componentes de interfaz.

## 0. Preparación y análisis

- [x] Revisar la estructura inicial de ambos proyectos.
- [x] Leer el contrato de API y la documentación de autenticación.
- [x] Contrastar el catálogo documentado con vistas, modelos y serializadores.
- [x] Identificar los límites de pagos, logística, facturación y variantes.
- [x] Instalar y leer la skill `frontend-design` de `anthropics/skills`.
- [x] Crear esta guía de seguimiento.
- [ ] Revisar los contratos concretos de perfil, categorías, geografía y pedidos antes de implementar sus consumidores.
- [ ] Verificar versiones disponibles de Node.js y del gestor de paquetes.
- [ ] Confirmar cómo iniciar el backend local sin alterar datos existentes.
- [ ] Comprobar la API en ejecución y los datos disponibles para desarrollo.

**Criterio de finalización:** entorno y contratos verificados, sin asumir que la documentación equivale a una prueba de funcionamiento.

## 1. Brief e identidad visual

Aplicar el proceso de la skill: planificar, revisar contra el brief, construir y criticar.

- [ ] Definir o confirmar el nombre de la tienda y su público objetivo.
- [ ] Confirmar el estilo de indumentaria y si existen logo, fotografías o identidad de marca.
- [ ] Acordar el alcance visual inicial: catálogo/inicio, detalle, carrito y autenticación.
- [ ] Proponer una paleta de 4 a 6 colores con nombre, hexadecimal y función.
- [ ] Elegir una o dos familias tipográficas y una escala de tamaños y pesos.
- [ ] Definir espaciados, anchos de contenido, radios, bordes y jerarquía de controles.
- [ ] Comparar alternativas de distribución mediante wireframes de escritorio y móvil.
- [ ] Explicar qué decisiones vinculan el diseño con esta tienda y no con una plantilla genérica.
- [ ] Revisar y ajustar el plan antes de implementar las pantallas.
- [ ] Registrar la dirección elegida en un documento de diseño dentro de `ODD`.

**Criterio de finalización:** brief definido, dirección visual revisada y tokens suficientes para construir una interfaz coherente.

## 2. Base técnica

Stack propuesto: React, Vite, TypeScript, React Router, TanStack Query, React Hook Form, Zod y Zustand. Confirmar versiones compatibles al instalar; incorporar cada dependencia cuando tenga una función concreta.

- [ ] Inicializar React + Vite + TypeScript preservando `ODD`, las skills y archivos existentes.
- [ ] Elegir un gestor de paquetes y conservar un único lockfile.
- [ ] Configurar scripts de desarrollo, build, lint y pruebas.
- [ ] Organizar `src/app`, `src/components`, `src/features`, `src/lib` y `src/styles`.
- [ ] Configurar navegación, layouts y página de ruta inexistente.
- [ ] Crear configuración de entorno y `.env.example` sin secretos.
- [ ] Elegir consulta directa a Django o proxy Vite y documentar la opción.
- [ ] Configurar el cliente HTTP y tipos de datos compartidos.
- [ ] Incorporar Vitest y Testing Library; añadir Playwright para el circuito completo.
- [ ] Verificar que la base compila y que lint y pruebas iniciales pasan.

**Criterio de finalización:** proyecto ejecutable y compilable con instrucciones reproducibles.

## 3. Integración y reglas de API

Referencias del backend:

- `ecommerce/docs/api_guide.md`.
- `ecommerce/apps/person/README.md`.
- `ecommerce/core/settings.py`.
- OpenAPI: `/api/schema/`; documentación interactiva: `/api/docs/`.

- [ ] Configurar origen local de Vite, normalmente `http://localhost:5173`, y acceso a la API.
- [ ] Alinear `CORS_ALLOWED_ORIGINS` cuando se utilice acceso directo entre orígenes.
- [ ] Alinear `FRONTEND_URL` para los enlaces de correo; el valor predeterminado de desarrollo del backend es `http://localhost:3000`.
- [ ] Resolver imágenes de media tanto con URLs relativas como absolutas, según la respuesta real.
- [ ] Consumir paginación mediante `count`, `next`, `previous` y `results`, no el alias `products`.
- [ ] Normalizar errores por campo, errores anidados, `detail` y otros formatos presentes en la API.
- [ ] Tratar errores de red, `401`, `403`, `404`, `409`, `429` y `503` con mensajes y acciones apropiadas.
- [ ] Respetar `Retry-After` y evitar reintentos indiscriminados, especialmente en mutaciones.
- [ ] Limitar llamadas redundantes mediante caché, debounce y configuración de revalidación; el catálogo público tiene límites de solicitudes.
- [ ] No enviar tokens a URLs externas ni registrar credenciales.

**Criterio de finalización:** capa de API probada con respuestas reales y fallos controlados.

## 4. Sistema de interfaz

- [ ] Implementar los tokens visuales definidos en la etapa de diseño.
- [ ] Crear encabezado, navegación móvil, contenedor principal y pie de página.
- [ ] Crear botones, enlaces, campos, selectores, avisos y componentes de carga.
- [ ] Definir estados de carga, vacío, error y éxito en cada pantalla.
- [ ] Asegurar etiquetas, HTML semántico, foco visible y navegación por teclado.
- [ ] Gestionar foco y cierre por teclado en cualquier diálogo o panel superpuesto.
- [ ] Respetar `prefers-reduced-motion` y evitar animación decorativa innecesaria.
- [ ] Revisar contraste, textos largos y distribución en móvil, tableta y escritorio.

**Criterio de finalización:** componentes accesibles y coherentes, no sólo una pantalla estática.

## 5. Catálogo y detalle

API principal: `GET /api/product/public_catalog/`, `GET /api/product/{id}/public_detail/` y `GET /api/category/public_list/`.

- [ ] Mostrar productos reales con imagen, nombre, precio ARS, talle y color.
- [ ] Implementar categorías, búsqueda con debounce y ordenamiento admitido por la API.
- [ ] Mantener filtros y página en la URL para compartir y recuperar la navegación.
- [ ] Incorporar paginación y reiniciarla al cambiar filtros.
- [ ] Diseñar estados sin resultados, sin imagen y de error de carga.
- [ ] Crear detalle público con cantidad y acción para agregar al carrito.
- [ ] Tratar cada `id` como una variante independiente; no agrupar productos por nombre.
- [ ] No inventar cantidades de stock, descuentos, reseñas, descripciones ni galerías.
- [ ] Definir cómo obtener opciones de talle y color antes de ofrecer filtros por ID; verificar si requieren endpoints adicionales.
- [ ] Tratar un detalle no disponible sin afirmar que sabemos si se agotó, se desactivó o no existe.

**Criterio de finalización:** catálogo y detalle utilizables sin autenticación y conectados a la API real.

## 6. Carrito

- [ ] Implementar estado del carrito con persistencia local y sin credenciales ni dirección de envío.
- [ ] Agregar, quitar y modificar cantidades enteras positivas por variante.
- [ ] Agrupar entradas del mismo `id` y calcular el contador de unidades.
- [ ] Mostrar subtotal orientativo en ARS sin errores de precisión monetaria.
- [ ] Revalidar los productos antes de confirmar; el precio y stock definitivos los determina el backend.
- [ ] Resolver artículos que ya no están disponibles y cambios de precio.
- [ ] Conservar el carrito al iniciar sesión o volver del login.
- [ ] Probar persistencia, cantidades y cálculos.

**Criterio de finalización:** carrito recuperable y editable que no se presenta como una reserva de inventario.

## 7. Autenticación y cuenta

- [ ] Implementar registro con `username`, `email`, `password` y `persona`.
- [ ] Consultar geografía para el campo ciudad según los contratos reales.
- [ ] Implementar login, consulta del perfil y logout.
- [ ] Aplicar token DRF en memoria y documentar que recargar requiere iniciar sesión de nuevo; revisar esta política antes de implementar si se necesita persistencia.
- [ ] No asumir JWT ni refresh token: manejar la expiración y solicitar nuevo login.
- [ ] Separar rutas de cliente y administración; los permisos efectivos siguen siendo responsabilidad del servidor.
- [ ] Limpiar datos privados de la caché al cerrar sesión o cambiar de cuenta.
- [ ] Implementar solicitud y confirmación de recuperación de contraseña.
- [ ] Implementar solicitud y confirmación de verificación de email.
- [ ] Respetar las rutas `/password-reset/confirm/` y `/email-verification/confirm/` utilizadas por el backend.
- [ ] No consumir tokens por un GET, no incluir analytics en esas páginas y configurar política de referencia adecuada.
- [ ] No exigir verificación de email para comprar si el backend no lo exige.
- [ ] Mostrar el perfil en modo lectura; no prometer edición sin comprobar que exista una operación compatible.

**Criterio de finalización:** registro, login, logout y flujos de correo probados; no afirmar entrega efectiva sólo por una respuesta genérica.

## 8. Checkout

API principal: `POST /api/order/` con autenticación e `Idempotency-Key`.

- [ ] Proteger el checkout y recuperar la navegación después del login.
- [ ] Mostrar resumen de artículos y dirección opcional con validación compatible con la API.
- [ ] Usar la acción «Confirmar pedido», no «Pagar ahora».
- [ ] Enviar únicamente campos admitidos, sin precios, totales ni estados controlados por el cliente.
- [ ] Generar una clave de idempotencia por intento comercial y mantenerla ligada al mismo contenido y usuario.
- [ ] Conservar clave y contenido ante timeout o resultado desconocido; no generar otra compra automáticamente.
- [ ] Evitar reenvíos simultáneos y distinguir una compra nueva de un reintento.
- [ ] Resolver conflictos de stock, idempotencia y sesión vencida sin perder información necesaria para recuperar el intento.
- [ ] Mostrar el ID, total, moneda, estado y vencimiento recibidos del servidor.
- [ ] Vaciar el carrito sólo cuando la compra esté confirmada, preservando cambios posteriores si los hubiera.
- [ ] Probar respuesta `201`, replay `200`, conflicto `409` y recuperación tras fallo de red.

**Criterio de finalización:** una compra real genera un único pedido incluso si se pierde la respuesta y se reintenta.

## 9. Pedidos del cliente

API principal: `GET /api/order/my_orders/`, `GET /api/order/{id}/` y `POST /api/order/{id}/cancel/`.

- [ ] Mostrar listado paginado de pedidos propios y estado vacío.
- [ ] Mostrar snapshots de artículos, total, dirección si existe e historial.
- [ ] Traducir estados a etiquetas comprensibles: pendiente, pagado, despachado, entregado y cancelado.
- [ ] Mostrar vencimiento de reserva a partir de los datos del servidor, no de un plazo fijo inventado.
- [ ] Permitir solicitar cancelación sólo cuando corresponda y actualizar los datos después de la respuesta.
- [ ] No asumir cancelación automática al llegar a cero en un contador: consultar el estado real.
- [ ] Tratar pedidos `legacy_incomplete` como lectura sin acciones comerciales.
- [ ] No ofrecer cancelación de pedidos pagados, reembolsos ni seguimiento de transportistas inexistentes.

**Criterio de finalización:** el cliente puede consultar y cancelar un pendiente propio sin acceder a pedidos ajenos.

## 10. Panel administrativo — etapa posterior

Implementar después de validar el circuito del cliente. Ruta propuesta: `/gestion`.

- [ ] Verificar contratos, roles y catálogos auxiliares necesarios para cada formulario administrativo.
- [ ] Crear layout y protección de rutas por permisos reales del perfil.
- [ ] Implementar listado, creación y edición de productos, con subida de imagen.
- [ ] Activar y desactivar productos; tratar borrados protegidos sin forzarlos.
- [ ] Ajustar stock mediante `update_stock`, nunca mediante edición genérica.
- [ ] Mostrar productos con stock bajo o agotado mediante endpoints disponibles.
- [ ] Consultar todos los pedidos visibles para el administrador.
- [ ] Registrar pagos manuales previamente verificados, con importe, moneda y referencia.
- [ ] Implementar despacho y entrega únicamente para transiciones permitidas.
- [ ] Mantener bloqueadas las mutaciones comerciales de pedidos históricos incompletos.
- [ ] Definir si categorías y proveedores entran en esta entrega según sus contratos.
- [ ] No crear métricas de ventas ni un historial de movimientos sin comprobar que existe una API adecuada.

**Criterio de finalización:** operaciones autorizadas, con manejo de conflictos y sin simular cobros bancarios ni automatización logística.

## 11. Validación y publicación

- [ ] Ejecutar pruebas unitarias de carrito, importes, normalización de errores y lógica de checkout.
- [ ] Ejecutar pruebas de componentes para formularios y estados de carga/error.
- [ ] Probar el circuito completo con Playwright: catálogo → carrito → login → checkout → pedido.
- [ ] Probar checkout con stock insuficiente, sesión vencida y reintento idempotente.
- [ ] Probar separación de permisos entre público, cliente y administrador.
- [ ] Revisar visualmente las pantallas en móvil y escritorio; usar capturas si el entorno lo permite.
- [ ] Revisar teclado, foco, contraste y movimiento reducido.
- [ ] Ejecutar lint, comprobación de tipos, pruebas y build de producción.
- [ ] Verificar reescritura de rutas de la SPA para accesos directos y enlaces de correo.
- [ ] Documentar API, CORS/proxy, media, HTTPS y cabeceras necesarias para producción.
- [ ] Actualizar `README.md` con instalación, comandos, configuración y limitaciones.
- [ ] Registrar exactamente qué validaciones se ejecutaron y qué queda sin verificar.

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

| Decisión | Situación |
| --- | --- |
| Nombre, público e identidad de marca | Pendiente de definición |
| Dirección visual y fotografías | Pendiente de definición |
| Versiones y gestor de paquetes | Verificar al crear la base |
| Acceso a Django por proxy o CORS directo | Definir al integrar |
| Sesión persistente | Propuesta inicial: token en memoria; persistencia segura requiere diseño adicional |
| Instrucciones para pago manual | Falta definir contenido comercial real; no inventar datos bancarios |
| Panel administrativo | Posterior al MVP de clientes |

## Registro de avances

| Fecha | Entrega | Validación / limitaciones |
| --- | --- | --- |
| 2026-12-12 | Análisis inicial, instalación de `frontend-design` y guía de trabajo | Lectura estática del backend y verificación de archivos de la skill. API, frontend y pruebas todavía no ejecutados. |
