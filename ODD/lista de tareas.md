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

| Etapa                   | Estado                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Análisis inicial        | Contratos públicos revisados y validados en ejecución; resto del backend pendiente                               |
| Guía de trabajo         | Creada                                                                                                           |
| Identidad y diseño      | Propuesta implementada: Andar, nombre provisional; identidad final pendiente                                     |
| Base React + Vite       | Implementada y validada                                                                                          |
| Integración con API     | Lectura pública validada contra backend real vacío; catálogo con productos pendiente de validar con datos reales |
| Tienda y cuenta         | Inicio, catálogo, detalle y bolsa implementados; cuenta pendiente                                                |
| Checkout y pedidos      | Pendiente                                                                                                        |
| Panel administrativo    | Etapa posterior                                                                                                  |
| Validación y despliegue | Build, lint, 97 tests unitarios/componentes y 16 pruebas de navegador aprobados; despliegue pendiente            |

**Próximo paso:** validar el catálogo con productos reales cuando estén disponibles y continuar con autenticación y cuenta. Después implementar checkout idempotente y pedidos. No se cargaron seeds ni se modificó el backend.

## 0. Preparación y análisis

- [x] Revisar la estructura inicial de ambos proyectos.
- [x] Leer el contrato de API y la documentación de autenticación.
- [x] Contrastar el catálogo documentado con vistas, modelos y serializadores.
- [x] Identificar los límites de pagos, logística, facturación y variantes.
- [x] Instalar y leer la skill `frontend-design` de `anthropics/skills`.
- [x] Crear esta guía de seguimiento.
- [ ] Revisar los contratos concretos de perfil, categorías, geografía y pedidos antes de implementar sus consumidores.
- [x] Verificar versiones disponibles de Node.js y del gestor de paquetes: Node 26.3.0 y npm 11.16.0.
- [ ] Confirmar cómo iniciar el backend local sin alterar datos existentes.
- [x] Comprobar la API en ejecución y los datos disponibles para desarrollo: health correcto, catálogo y categorías vacíos. Falta validar lecturas con productos reales.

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
- [ ] Normalizar errores por campo, errores anidados, `detail` y otros formatos presentes en la API.
- [ ] Tratar errores de red, `401`, `403`, `404`, `409`, `429` y `503` con mensajes y acciones apropiadas.
- [ ] Respetar `Retry-After` y evitar reintentos indiscriminados, especialmente en mutaciones.
- [x] Limitar llamadas redundantes mediante TanStack Query, debounce y revalidación controlada; sin reintentos automáticos.
- [x] Restringir paginación de categorías, omitir credenciales en lecturas públicas y no registrar tokens. Autenticación todavía no implementada.

**Criterio de finalización:** capa de API probada con respuestas reales y fallos controlados.

## 4. Sistema de interfaz

- [x] Implementar los tokens visuales definidos en la etapa de diseño.
- [x] Crear encabezado, navegación móvil, contenedor principal y pie de página.
- [x] Crear botones, enlaces, campos, selectores, avisos y componentes de carga para esta entrega.
- [x] Definir estados de carga, vacío, error y éxito en las pantallas implementadas.
- [x] Incorporar etiquetas, HTML semántico, foco visible y navegación por teclado; auditoría exhaustiva pendiente.
- [ ] Gestionar foco y cierre por teclado en cualquier diálogo o panel superpuesto.
- [x] Respetar `prefers-reduced-motion` y evitar animación decorativa innecesaria.
- [ ] Revisar contraste, textos largos y distribución en móvil, tableta y escritorio.

**Criterio de finalización:** componentes accesibles y coherentes, no sólo una pantalla estática.

## 5. Catálogo y detalle

API principal: `GET /api/product/public_catalog/`, `GET /api/product/{id}/public_detail/` y `GET /api/category/public_list/`.

- [ ] Mostrar productos reales con imagen, nombre, precio ARS, talle y color.
- [x] Implementar categorías, búsqueda con debounce y ordenamiento admitido por la API; probados con dataset demo y contratos simulados.
- [x] Mantener filtros y página en la URL para compartir y recuperar la navegación.
- [x] Incorporar paginación y reiniciarla al cambiar filtros; prueba multipágina real pendiente de datos.
- [x] Diseñar estados sin resultados, sin imagen y de error de carga.
- [x] Crear detalle público con cantidad y acción para agregar al carrito; probado con demo, pendiente de producto real.
- [x] Tratar cada `id` como una variante independiente; no agrupar productos por nombre.
- [x] No inventar cantidades de stock, descuentos, reseñas, descripciones ni galerías. Demo explícita sin fallback automático.
- [ ] Definir cómo obtener opciones de talle y color antes de ofrecer filtros por ID; verificar si requieren endpoints adicionales.
- [x] Tratar un detalle no disponible sin afirmar que sabemos si se agotó, se desactivó o no existe.

**Criterio de finalización:** catálogo y detalle utilizables sin autenticación y conectados a la API real.

## 6. Carrito

- [x] Implementar estado del carrito con persistencia local validada y sin credenciales ni dirección; separar demo y real.
- [x] Agregar, quitar y modificar cantidades enteras positivas por variante.
- [x] Agrupar entradas del mismo `id` y calcular el contador de unidades.
- [x] Mostrar subtotal orientativo en ARS usando centavos enteros.
- [ ] Revalidar los productos antes de confirmar; el precio y stock definitivos los determina el backend.
- [ ] Resolver artículos que ya no están disponibles y cambios de precio.
- [ ] Conservar el carrito al iniciar sesión o volver del login.
- [x] Probar persistencia, cantidades y cálculos con pruebas unitarias y navegador en modo demo.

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
- [x] Revisar capturas del inicio en móvil y escritorio; ajustar encuadre editorial. Revisión visual completa de todas las pantallas todavía pendiente.
- [ ] Revisar teclado, foco, contraste y movimiento reducido.
- [x] Ejecutar lint, comprobación de tipos, 97 pruebas unitarias/componentes y build de producción de esta entrega.
- [ ] Verificar reescritura de rutas de la SPA para accesos directos y enlaces de correo.
- [ ] Documentar API, CORS/proxy, media, HTTPS y cabeceras necesarias para producción.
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

| Decisión                                 | Situación                                                                          |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| Nombre, público e identidad de marca     | Andar y moda urbana como propuesta; confirmación final pendiente                   |
| Dirección visual y fotografías           | Blanco/cobalto, DM Sans + Space Grotesk; fotos Unsplash de referencia a reemplazar |
| Versiones y gestor de paquetes           | npm, React 19, Vite 8 y TypeScript 5.9; versiones exactas en lockfile              |
| Acceso a Django por proxy o CORS directo | Proxy Vite en desarrollo; producción debe configurar proxy o CORS explícitamente   |
| Sesión persistente                       | Propuesta inicial: token en memoria; persistencia segura requiere diseño adicional |
| Instrucciones para pago manual           | Falta definir contenido comercial real; no inventar datos bancarios                |
| Panel administrativo                     | Posterior al MVP de clientes                                                       |

## Registro de avances

| Fecha      | Entrega                                                                                             | Validación / limitaciones                                                                                                                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-12 | Análisis inicial, instalación de `frontend-design` y guía de trabajo                                | Lectura estática del backend y verificación de archivos de la skill.                                                                                                                                                                                                       |
| 2026-12-12 | Primera entrega responsive de moda: dirección visual, React/Vite, inicio, catálogo, detalle y bolsa | Build y lint aprobados; 97 pruebas unitarias/componentes, 12 Playwright demo (320/390/768/1440 px) y 4 Playwright contra API real aprobadas. Backend disponible pero sin categorías/productos; no se alteraron datos. Autenticación, checkout y pedidos siguen pendientes. |
