import { expect, test, type Page } from '@playwright/test'
import { orderFixture } from '../src/features/orders/test-data'

const token = 'a'.repeat(40)
const pageOf = (results: unknown[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
})
async function setup(page: Page, admin = false) {
  const state = {
    product: {
      id: 1,
      name: 'Remera de prueba',
      price: '12000.50',
      img: null,
      stock_available: true,
      color_name: 'Blanco',
      size_name: 'M',
      categories: ['Ropa'],
    },
    stock: 20,
    categoryIds: [1],
    supplierIds: [7],
    relationWrites: [] as Array<{
      categories?: number[]
      suppliers?: number[]
    }>,
    order: orderFixture({
      id: 31,
      total: '12000.50',
      person: 3,
      details: [
        {
          id: 1,
          product: 1,
          product_name: 'Remera de prueba',
          product_snapshot: {
            id: 1,
            name: 'Remera de prueba',
            color_id: 1,
            size_id: 2,
          },
          quantity: 1,
          price_at_purchase: '12000.50',
          subtotal: '12000.50',
        },
      ],
      shipping_address: {},
    }),
    creates: [] as Array<{ key: string; body: unknown }>,
    payments: 0,
    privateReads: 0,
  }
  const detail = () => ({
    ...state.product,
    stock: state.stock,
    is_active: true,
    color: { id: 1, title: 'Blanco' },
    size: { id: 2, title: 'M' },
    category_ids: state.categoryIds,
    supplier_ids: state.supplierIds,
    categories: state.categoryIds.map(() => 'Ropa'),
    suppliers: state.supplierIds.map(() => 'Proveedor'),
    is_available: true,
    is_low_stock: false,
    creation_date: '2026-12-01T10:00:00Z',
    update_date: '2026-12-01T10:00:00Z',
  })
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    const method = route.request().method()
    if (path === '/api/login/')
      return route.fulfill({ json: { token, user_id: 11, username: 'ana' } })
    if (path === '/api/profile/')
      return route.fulfill({
        json: {
          username: 'ana',
          email: 'ana@example.test',
          email_verified: false,
          persona: {
            name: 'Ana',
            last_name: 'Pérez',
            dni: '12345678',
            city: 100,
          },
          groups: [admin ? 'Administrador' : 'Visitante'],
        },
      })
    if (path === '/api/product/1/public_detail/')
      return route.fulfill({ json: state.product })
    if (path === '/api/product/public_catalog/')
      return route.fulfill({ json: pageOf([state.product]) })
    if (path === '/api/category/public_list/')
      return route.fulfill({ json: pageOf([{ id: 1, name: 'Ropa' }]) })
    if (path === '/api/category/')
      return route.fulfill({
        json: pageOf([
          { id: 1, name: 'Ropa' },
          { id: 2, name: 'Ropa' },
        ]),
      })
    if (path === '/api/suppliers/')
      return route.fulfill({
        json: pageOf([
          { id: 7, company_name: 'Proveedor' },
          { id: 8, company_name: 'Proveedor' },
        ]),
      })
    if (path === '/api/color/' || path === '/api/size/')
      return route.fulfill({
        status: 404,
        json: { detail: 'Pendiente de implementar' },
      })
    if (path === '/api/product/') {
      state.privateReads++
      return route.fulfill({
        json: pageOf([{ ...detail(), total_categories: 1 }]),
      })
    }
    if (path === '/api/product/1/' && method === 'GET')
      return route.fulfill({ json: detail() })
    if (path === '/api/product/1/' && method === 'PATCH') {
      if (
        route.request().headers()['content-type']?.includes('application/json')
      ) {
        const body = route.request().postDataJSON()
        expect(
          Object.keys(body).every((key) =>
            ['categories', 'suppliers'].includes(key),
          ),
        ).toBe(true)
        state.relationWrites.push(body)
        if (body.categories !== undefined) state.categoryIds = body.categories
        if (body.suppliers !== undefined) state.supplierIds = body.suppliers
        return route.fulfill({ json: detail() })
      }
      const body = route.request().postData() || ''
      expect(body).not.toContain('name="stock"')
      expect(body).not.toContain('name="categories"')
      return route.fulfill({ json: detail() })
    }
    if (path === '/api/product/1/update_stock/') {
      const body = route.request().postDataJSON()
      expect(body).toEqual({ action: 'add', quantity: 3 })
      const previous = state.stock
      state.stock += 3
      return route.fulfill({
        json: {
          product: detail(),
          previous_stock: previous,
          current_stock: state.stock,
          message: 'Stock actualizado',
        },
      })
    }
    if (path === '/api/order/' && method === 'POST') {
      state.creates.push({
        key: route.request().headers()['idempotency-key'],
        body: route.request().postDataJSON(),
      })
      return route.fulfill({ status: 201, json: state.order })
    }
    if (
      (path === '/api/order/my_orders/' || path === '/api/order/') &&
      method === 'GET'
    )
      return route.fulfill({ json: pageOf([state.order]) })
    if (path === '/api/order/31/') return route.fulfill({ json: state.order })
    if (path === '/api/order/31/cancel/') {
      state.order.status = 'CANCELLED'
      return route.fulfill({ json: state.order })
    }
    if (path === '/api/order/31/record_payment/') {
      state.payments++
      expect(route.request().postDataJSON()).toEqual({
        reference: 'transferencia-test-1',
        amount: state.order.total,
        currency: 'ARS',
      })
      state.order.status = 'PAID'
      state.order.payment = {
        provider: 'manual',
        reference: 'transferencia-test-1',
        amount: state.order.total,
        currency: 'ARS',
        confirmed_at: '2026-12-12T10:00:00Z',
      }
      return route.fulfill({ json: state.order })
    }
    if (path === '/api/order/31/transition/') {
      state.order.status = route.request().postDataJSON().status
      return route.fulfill({ json: state.order })
    }
    return route.fulfill({ status: 404, json: { detail: 'Ruta no simulada' } })
  })
  return state
}
async function login(page: Page, next: string) {
  await page.goto(`/ingresar?next=${encodeURIComponent(next)}`)
  await page.getByLabel('Usuario', { exact: true }).fill('ana')
  await page
    .getByLabel('Contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
}
async function checkoutFromProduct(page: Page, beforeCheckout?: () => void) {
  await page.goto('/producto/1')
  await page.getByRole('button', { name: 'Agregar a mi bolsa' }).click()
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Ver mi bolsa' })
    .click()
  beforeCheckout?.()
  await page.getByRole('link', { name: 'Continuar con mi pedido' }).click()
  await page.getByLabel('Usuario', { exact: true }).fill('ana')
  await page
    .getByLabel('Contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Un paso más para hacerlo tuyo.' }),
  ).toBeVisible()
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
}

test('compra completa con dirección y cancelación de pendiente', async ({
  page,
}) => {
  const state = await setup(page)
  await checkoutFromProduct(page)
  await page.getByLabel('Quiero agregar una dirección al pedido').check()
  await page.getByLabel('Destinatario', { exact: true }).fill('Ana Pérez')
  await page.getByLabel('Calle y altura', { exact: true }).fill('Calle 123')
  await page.getByLabel('Ciudad', { exact: true }).fill('Posadas')
  await page.getByLabel('Provincia', { exact: true }).fill('Misiones')
  await page.getByLabel('Código postal', { exact: true }).fill('3300')
  await noOverflow(page)
  await page.screenshot({
    path: test.info().outputPath('checkout.png'),
    fullPage: true,
  })
  await page
    .getByRole('button', { name: 'Confirmar pedido', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Pedido #31 confirmado.' }),
  ).toBeVisible()
  expect(state.creates).toHaveLength(1)
  expect(state.creates[0].key).toMatch(/^[!-~]{1,128}$/)
  expect(state.creates[0].body).toEqual({
    items: [{ product: 1, quantity: 1 }],
    shipping_address: {
      recipient: 'Ana Pérez',
      line1: 'Calle 123',
      line2: '',
      city: 'Posadas',
      province: 'Misiones',
      postal_code: '3300',
      country: 'AR',
    },
  })
  await page.getByRole('link', { name: 'Ver mi pedido', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Pedido #31', exact: true }),
  ).toBeVisible()
  const cancel = page.getByRole('button', {
    name: 'Cancelar pedido',
    exact: true,
  })
  await cancel.click()
  await expect(
    page.locator('legend', { hasText: 'Confirmar cancelación' }),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(cancel).toBeFocused()
  await cancel.click()
  await page
    .getByRole('button', { name: 'Confirmar cancelación', exact: true })
    .click()
  await expect(page.locator('.order-status')).toContainText('Cancelado')
  await expect(
    page.getByRole('heading', { name: 'Opciones del pedido' }),
  ).toBeFocused()
  await noOverflow(page)
})

test('corte de red y recarga recuperan misma clave sin consultar stock otra vez', async ({
  page,
}) => {
  const state = await setup(page)
  let sent = false
  await page.route('**/api/order/', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    state.creates.push({
      key: route.request().headers()['idempotency-key'],
      body: route.request().postDataJSON(),
    })
    if (!sent) {
      sent = true
      return route.abort('failed')
    }
    return route.fulfill({
      status: 200,
      headers: { 'Idempotency-Replayed': 'true' },
      json: state.order,
    })
  })
  await checkoutFromProduct(page)
  await page
    .getByRole('button', { name: 'Confirmar pedido', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Recuperemos el mismo intento.' }),
  ).toBeVisible()
  await page.route('**/api/product/1/public_detail/', (route) =>
    route.fulfill({ status: 404, json: { detail: 'Ya no disponible' } }),
  )
  await page.reload()
  await page.getByLabel('Usuario', { exact: true }).fill('ana')
  await page
    .getByLabel('Contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Recuperemos el mismo intento.' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Recuperar el mismo pedido' }).click()
  await expect(
    page.getByRole('heading', { name: 'Pedido #31 confirmado.' }),
  ).toBeVisible()
  expect(state.creates).toHaveLength(2)
  expect(state.creates[1]).toEqual(state.creates[0])
})

test('precio actualizado requiere revisión y retira los artículos comprados', async ({
  page,
}) => {
  const state = await setup(page)
  let price = '12000.50'
  await page.route('**/api/product/1/public_detail/', (route) =>
    route.fulfill({ json: { ...state.product, price } }),
  )
  await checkoutFromProduct(page, () => {
    price = '13000.50'
    state.order.total = price
  })
  await expect(
    page.getByRole('button', { name: 'Confirmar pedido', exact: true }),
  ).toBeDisabled()
  await page
    .getByLabel('Revisé y acepto los precios actuales que se muestran.')
    .check()
  await page
    .getByRole('button', { name: 'Confirmar pedido', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Pedido #31 confirmado.' }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Bolsa 0 artículos' }),
  ).toBeVisible()
})

test('una revisión fallida bloquea confirmar aunque queden precios anteriores', async ({
  page,
}) => {
  const state = await setup(page)
  await checkoutFromProduct(page)
  const confirm = page.getByRole('button', {
    name: 'Confirmar pedido',
    exact: true,
  })
  const update = page.getByRole('button', { name: 'Actualizar disponibilidad' })
  await expect(confirm).toBeEnabled()
  let unavailable = true
  await page.route('**/api/product/1/public_detail/', (route) =>
    unavailable
      ? route.fulfill({ status: 503, json: { detail: 'Unavailable' } })
      : route.fallback(),
  )
  await update.click()
  await expect(page.getByRole('alert')).toContainText(
    'El servicio no está disponible',
  )
  await expect(confirm).toBeDisabled()
  expect(state.creates).toHaveLength(0)
  unavailable = false
  await update.click()
  await expect(confirm).toBeEnabled()
})

test('cliente sin permisos no consulta endpoints de gestión', async ({
  page,
}) => {
  const state = await setup(page)
  await login(page, '/gestion')
  await expect(
    page.getByRole('heading', {
      name: 'Esta sección es para administradores.',
    }),
  ).toBeVisible()
  expect(state.privateReads).toBe(0)
  await noOverflow(page)
})

test('gestión edita sin stock genérico y ajusta por acción dedicada', async ({
  page,
}) => {
  const state = await setup(page, true)
  await login(page, '/gestion')
  await page.getByRole('link', { name: 'Editar y ajustar stock' }).click()
  await page
    .getByRole('button', { name: 'Guardar cambios', exact: true })
    .click()
  await expect(page.getByRole('status')).toContainText('guardado', {
    ignoreCase: true,
  })
  await page.getByLabel('Cantidad', { exact: true }).fill('3')
  await page.getByRole('button', { name: 'Revisar ajuste' }).click()
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.locator('.management-stock-number')).toContainText('23')
  expect(state.stock).toBe(23)
  await noOverflow(page)
  await page.screenshot({
    path: test.info().outputPath('gestion.png'),
    fullPage: true,
  })
})

test('recupera un retiro con la misma clave tras recargar y muestra el stock actual', async ({
  page,
}) => {
  const state = await setup(page, true)
  const attempts: Array<{ key: string; body: unknown }> = []
  await page.route('**/api/product/1/update_stock/', async (route) => {
    attempts.push({
      key: route.request().headers()['idempotency-key'],
      body: route.request().postDataJSON(),
    })
    if (attempts.length === 1) {
      state.stock = 7
      return route.abort('failed')
    }
    return route.fulfill({
      headers: { 'Idempotency-Replayed': 'true' },
      json: {
        message: 'Stock actualizado',
        previous_stock: 20,
        current_stock: 7,
        product: {
          ...state.product,
          stock: 7,
          is_active: true,
          color: { id: 1, title: 'Negro' },
          size: { id: 1, title: 'M' },
          suppliers: [],
          is_available: true,
          is_low_stock: true,
        },
      },
    })
  })
  await login(page, '/gestion/productos/1')
  await page
    .getByRole('combobox', { name: 'Movimiento' })
    .selectOption('reduce')
  await page.getByLabel('Cantidad', { exact: true }).fill('13')
  await page.getByRole('button', { name: 'Revisar ajuste' }).click()
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  const recover = page.getByRole('button', {
    name: 'Recuperar la misma operación',
  })
  await expect(recover).toBeEnabled()
  expect(attempts).toHaveLength(1)
  expect(attempts[0].key).toMatch(/^[0-9a-f-]{36}$/)
  expect(attempts[0].body).toEqual({ action: 'reduce', quantity: 13 })
  state.stock = 9
  await login(page, '/gestion/productos/1')
  await expect(page.locator('.management-stock-number')).toContainText('9')
  await expect(recover).toBeEnabled()
  expect(attempts).toHaveLength(1)
  await recover.click()
  await expect(
    page.getByRole('status').filter({ hasText: 'Ajuste confirmado' }),
  ).toBeVisible()
  await expect(recover).toHaveCount(0)
  expect(attempts).toEqual([attempts[0], attempts[0]])
  await expect(page.locator('.management-stock-number')).toContainText('9')
})

test('alta bloqueada y documentada si faltan colores y talles', async ({
  page,
}) => {
  await setup(page, true)
  await login(page, '/gestion/nuevo')
  await expect(
    page.getByText('Faltan los catálogos de talles y colores en la API', {
      exact: false,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Crear producto', exact: true }),
  ).toBeDisabled()
  await noOverflow(page)
})

test('alta con catálogos reales conserva el título del talle y usa IDs', async ({
  page,
}) => {
  const state = await setup(page, true)
  const creates: string[] = []
  await page.route('**/api/color/**', (route) =>
    route.fulfill({ json: pageOf([{ id: 1, title: 'Blanco' }]) }),
  )
  await page.route('**/api/size/**', (route) =>
    route.fulfill({ json: pageOf([{ id: 2, title: '037.50' }]) }),
  )
  await page.route('**/api/product/', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const body = route.request().postData() || ''
    creates.push(body)
    for (const [name, value] of [
      ['color', '1'],
      ['size', '2'],
      ['stock', '0'],
    ]) {
      expect(body).toContain(`name="${name}"\r\n\r\n${value}`)
    }
    expect(body).not.toContain('name="categories"')
    expect(body).not.toContain('name="suppliers"')
    return route.fulfill({
      status: 201,
      json: {
        ...state.product,
        stock: 0,
        is_active: true,
        color: { id: 1, title: 'Blanco' },
        size: { id: 2, title: '037.50' },
        categories: [],
        suppliers: [],
        category_ids: [],
        supplier_ids: [],
        is_available: false,
        is_low_stock: true,
      },
    })
  })
  await login(page, '/gestion/nuevo')
  const create = page.getByRole('button', {
    name: 'Crear producto',
    exact: true,
  })
  await expect(create).toBeDisabled()
  await expect(
    page.getByRole('option', { name: '037.50', exact: true }),
  ).toBeAttached()
  await page.getByLabel('Nombre', { exact: true }).fill('Zapatillas de prueba')
  await page.getByLabel('Precio (ARS)', { exact: true }).fill('12000.50')
  await page
    .getByRole('combobox', { name: 'Color', exact: true })
    .selectOption('1')
  await page
    .getByRole('combobox', { name: 'Talle', exact: true })
    .selectOption('2')
  await expect(create).toBeEnabled()
  await noOverflow(page)
  await create.click()
  await expect(page).toHaveURL(/\/gestion\/productos\/1$/)
  await expect(
    page.getByRole('form', { name: 'Editar relaciones del producto' }),
  ).toBeVisible()
  expect(creates).toHaveLength(1)
})

test('relaciones por ID: omitir conserva y vaciar exige confirmación', async ({
  page,
}) => {
  const state = await setup(page, true)
  await login(page, '/gestion/productos/1')
  const form = page.getByRole('form', {
    name: 'Editar relaciones del producto',
  })
  await expect(
    form.getByLabel('Categoría: Ropa (#1)', { exact: true }),
  ).toBeChecked()
  await expect(form.locator('.relation-choice').first()).toHaveCSS(
    'display',
    'flex',
  )
  await expect(
    form.getByLabel('Proveedor: Proveedor (#7)', { exact: true }),
  ).toBeChecked()
  await form.getByLabel('Categoría: Ropa (#2)', { exact: true }).check()
  await form
    .getByRole('button', { name: 'Guardar relaciones', exact: true })
    .click()
  await expect(
    page.getByText('Categorías y proveedores guardados.', { exact: false }),
  ).toBeVisible()
  expect(state.relationWrites).toEqual([{ categories: [1, 2] }])
  expect(state.supplierIds).toEqual([7])
  await form
    .getByRole('button', { name: 'Quitar todos los proveedores' })
    .click()
  const save = form.getByRole('button', {
    name: 'Guardar relaciones',
    exact: true,
  })
  await expect(save).toBeDisabled()
  await form
    .getByLabel(
      'Confirmo que quiero vaciar las relaciones que dejé sin selección.',
    )
    .check()
  await save.click()
  await expect(
    page.getByText('Categorías y proveedores guardados.', { exact: false }),
  ).toBeVisible()
  expect(state.relationWrites).toEqual([
    { categories: [1, 2] },
    { suppliers: [] },
  ])
  expect(state.categoryIds).toEqual([1, 2])
  await noOverflow(page)
  await page.screenshot({
    path: test.info().outputPath('relaciones.png'),
    fullPage: true,
  })
})

test('relaciones con respuesta incierta se recuperan sin repetir el PATCH', async ({
  page,
}) => {
  const state = await setup(page, true)
  let patches = 0
  await page.route('**/api/product/1/', async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    patches++
    state.categoryIds = route.request().postDataJSON().categories
    return route.abort('failed')
  })
  await login(page, '/gestion/productos/1')
  const form = page.getByRole('form', {
    name: 'Editar relaciones del producto',
  })
  await form.getByLabel('Categoría: Ropa (#2)', { exact: true }).check()
  await form
    .getByRole('button', { name: 'Guardar relaciones', exact: true })
    .click()
  await expect(
    page.getByText('No pudimos confirmar el resultado.', { exact: false }),
  ).toBeVisible()
  await expect(
    form.getByLabel('Categoría: Ropa (#2)', { exact: true }),
  ).toBeDisabled()
  await page
    .getByRole('button', { name: 'Recargar y descartar la selección local' })
    .click()
  await expect(
    form.getByLabel('Categoría: Ropa (#2)', { exact: true }),
  ).toBeEnabled()
  await expect(
    form.getByLabel('Categoría: Ropa (#2)', { exact: true }),
  ).toBeChecked()
  await expect(
    form.getByRole('button', { name: 'Guardar relaciones', exact: true }),
  ).toBeDisabled()
  expect(patches).toBe(1)
  await noOverflow(page)
})

test('administrador registra pago conciliado y transiciones válidas', async ({
  page,
}) => {
  const state = await setup(page, true)
  await login(page, '/gestion/pedidos/31')
  await page.getByRole('button', { name: 'Registrar pago manual' }).click()
  await page
    .getByLabel('Referencia del pago', { exact: true })
    .fill('transferencia-test-1')
  await page
    .getByLabel(
      'Verifiqué manualmente la recepción del importe total y la referencia.',
    )
    .check()
  await page.getByRole('button', { name: 'Confirmar registro de pago' }).click()
  await expect(page.locator('.order-status')).toContainText('Pagado')
  expect(state.payments).toBe(1)
  await page
    .getByRole('button', { name: 'Registrar envío', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'Confirmar envío', exact: true })
    .click()
  await expect(page.locator('.order-status')).toContainText('Enviado')
  await page
    .getByRole('button', { name: 'Registrar entrega', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'Confirmar entrega', exact: true })
    .click()
  await expect(page.locator('.order-status')).toContainText('Entregado')
  await noOverflow(page)
})

test('pedido histórico es de sólo lectura', async ({ page }) => {
  const state = await setup(page, true)
  state.order.legacy_incomplete = true
  await login(page, '/gestion/pedidos/31')
  await expect(
    page.getByRole('heading', { name: 'Pedido histórico · Solo lectura' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Registrar pago manual' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Cancelar pedido' }),
  ).toHaveCount(0)
})
