import { expect, test, type Page } from '@playwright/test'

const token = 'a'.repeat(40)
const profile = {
  username: 'ana',
  email: 'ana@example.com',
  email_verified: false,
  persona: { name: 'Ana', last_name: 'Pérez', dni: '12345678', city: 100 },
  groups: ['Visitante'],
}
const product = {
  id: 1,
  name: 'Remera de prueba',
  price: '12000.50',
  img: null,
  stock_available: true,
  color_name: 'Blanco',
  size_name: 'M',
  categories: ['Ropa'],
}
const pageOf = (results: unknown[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
})

async function mockAccountApi(page: Page) {
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    const privateEndpoint = [
      '/api/profile/',
      '/api/logout/',
      '/api/email-verification/',
    ].includes(path)
    expect(route.request().headers().authorization).toBe(
      privateEndpoint ? `Token ${token}` : undefined,
    )
    if (path === '/api/login/' || path === '/api/register/')
      return route.fulfill({
        status: path === '/api/register/' ? 201 : 200,
        json: { token, user_id: 11, username: 'ana' },
      })
    if (path === '/api/profile/') return route.fulfill({ json: profile })
    if (path === '/api/logout/') return route.fulfill({ status: 204 })
    if (path === '/api/geo/countries/')
      return route.fulfill({
        json: pageOf([
          { id: 1, name: 'Argentina' },
          { id: 2, name: 'Brasil' },
        ]),
      })
    if (path === '/api/geo/provinces/')
      return route.fulfill({ json: pageOf([{ id: 10, name: 'Misiones' }]) })
    if (path === '/api/geo/cities/')
      return route.fulfill({ json: pageOf([{ id: 100, name: 'Posadas' }]) })
    if (path === '/api/category/public_list/')
      return route.fulfill({ json: pageOf([{ id: 1, name: 'Ropa' }]) })
    if (path === '/api/product/public_catalog/')
      return route.fulfill({ json: pageOf([product]) })
    if (path === '/api/product/1/public_detail/')
      return route.fulfill({ json: product })
    if (
      [
        '/api/password-reset/',
        '/api/password-reset/confirm/',
        '/api/email-verification/',
        '/api/email-verification/confirm/',
      ].includes(path)
    )
      return route.fulfill({ json: { detail: 'Solicitud procesada.' } })
    return route.fulfill({
      status: 404,
      json: { detail: 'Endpoint no simulado.' },
    })
  })
}

async function login(page: Page) {
  await page.getByLabel('Usuario', { exact: true }).fill('ana')
  await page
    .getByLabel('Contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
}

async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
}

test.beforeEach(async ({ page }) => mockAccountApi(page))

test('login, bolsa conservada, cuenta y sesión sólo en memoria', async ({
  page,
}) => {
  await page.goto('/producto/1')
  await page.getByRole('button', { name: 'Agregar a mi bolsa' }).click()
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Ver mi bolsa' })
    .click()
  await page.getByRole('link', { name: 'Ingresar sin perder mi bolsa' }).click()
  await login(page)
  await expect(page).toHaveURL(/\/bolsa$/)
  await expect(page.locator('.cart-item')).toHaveCount(1)
  await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Hola, Ana.' })).toBeVisible()
  await expect(page.locator('.profile-data')).toContainText('ana@example.com')
  await noOverflow(page)
  expect(
    await page.evaluate(() =>
      JSON.stringify({
        local: { ...localStorage },
        session: { ...sessionStorage },
      }),
    ),
  ).not.toContain(token)
  await page.screenshot({
    path: test.info().outputPath('cuenta.png'),
    fullPage: true,
  })
  await page.reload()
  await expect(page).toHaveURL(/\/ingresar\?next=/)
  await page.goto('/bolsa')
  await expect(page.locator('.cart-item')).toHaveCount(1)
})

test('registro con geografía realista y errores anidados', async ({ page }) => {
  let submissions = 0
  await page.route('**/api/register/', async (route) => {
    submissions++
    const body = route.request().postDataJSON()
    expect(body.persona).toEqual({
      name: 'Ana',
      last_name: 'Pérez',
      dni: '12345678',
      city: 100,
    })
    expect(body).not.toHaveProperty('confirmation')
    expect(body).not.toHaveProperty('country')
    if (submissions === 1)
      return route.fulfill({
        status: 400,
        json: { persona: { dni: ['Revisá el documento.'] } },
      })
    return route.fulfill({
      status: 201,
      json: { token, user_id: 11, username: 'ana' },
    })
  })
  await page.goto('/registro')
  await page.getByLabel('Nombre', { exact: true }).fill('Ana')
  await page.getByLabel('Apellido', { exact: true }).fill('Pérez')
  await page.getByLabel('Documento', { exact: true }).fill('12345678')
  await page.getByLabel('País', { exact: true }).selectOption('1')
  await page.getByLabel('Provincia', { exact: true }).selectOption('10')
  await page.getByLabel('Ciudad', { exact: true }).selectOption('100')
  await page.getByLabel('País', { exact: true }).selectOption('2')
  await expect(page.getByLabel('Provincia', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Ciudad', { exact: true })).toHaveValue('')
  await page.getByLabel('País', { exact: true }).selectOption('1')
  await page.getByLabel('Provincia', { exact: true }).selectOption('10')
  await page.getByLabel('Ciudad', { exact: true }).selectOption('100')
  await page.getByLabel('Usuario', { exact: true }).fill('ana')
  await page
    .getByLabel('Correo electrónico', { exact: true })
    .fill('ana@example.com')
  await page
    .getByLabel('Contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page
    .getByLabel('Repetir contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await noOverflow(page)
  await page.screenshot({
    path: test.info().outputPath('registro.png'),
    fullPage: true,
  })
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click()
  await expect(page.getByText('Revisá el documento.')).toBeVisible()
  await expect(page.getByLabel('Documento', { exact: true })).toBeFocused()
  await page
    .getByLabel('Contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page
    .getByLabel('Repetir contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click()
  await expect(page.getByRole('heading', { name: 'Hola, Ana.' })).toBeVisible()
  expect(submissions).toBe(2)
})

test('login inválido, bloqueo Retry-After y redirección externa rechazada', async ({
  page,
}) => {
  let attempts = 0
  await page.route('**/api/login/', async (route) => {
    attempts++
    return route.fulfill({
      status: 429,
      headers: { 'Retry-After': '2' },
      json: { detail: 'Throttled' },
    })
  })
  await page.goto('/ingresar?next=https://evil.example')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await expect(page.getByText('Ingresá tu usuario.')).toBeVisible()
  expect(attempts).toBe(0)
  await login(page)
  await expect(page.getByRole('alert')).toContainText('Demasiados intentos')
  await expect(
    page.getByRole('button', { name: 'Ingresar', exact: true }),
  ).toBeDisabled()
  await expect(
    page.getByRole('button', { name: 'Ingresar', exact: true }),
  ).toBeEnabled({ timeout: 5000 })
  await page.unroute('**/api/login/')
  await page.route('**/api/login/', (route) =>
    route.fulfill({ json: { token, user_id: 11, username: 'ana' } }),
  )
  await page
    .getByLabel('Contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await expect(page).toHaveURL(/\/cuenta$/)
})

test('logout revoca y limpia la cuenta sin borrar la bolsa', async ({
  page,
}) => {
  await page.goto('/ingresar')
  await login(page)
  await expect(page.getByRole('heading', { name: 'Hola, Ana.' })).toBeVisible()
  const logoutRequest = page.waitForRequest('**/api/logout/')
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  expect((await logoutRequest).method()).toBe('POST')
  await expect(
    page.getByRole('heading', { name: 'Qué bueno verte.' }),
  ).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText('ana@example.com')
  await page.goto('/cuenta')
  await expect(page).toHaveURL(/\/ingresar\?next=/)
})

test('logout continúa al navegar sin redirección tardía', async ({ page }) => {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/logout/', async (route) => {
    await pending
    await route.fulfill({ status: 204 })
  })
  await page.goto('/ingresar')
  await login(page)
  await expect(page.getByRole('heading', { name: 'Hola, Ana.' })).toBeVisible()
  const request = page.waitForRequest('**/api/logout/')
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  await request
  if (
    test.info().project.name === 'mobile' ||
    test.info().project.name === 'small-mobile'
  ) {
    await page.getByRole('button', { name: 'Abrir menú' }).click()
    await page
      .getByRole('navigation', { name: 'Navegación móvil' })
      .getByRole('link', { name: 'Explorar catálogo' })
      .click()
  } else
    await page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Explorar catálogo' })
      .click()
  await expect(
    page.getByRole('heading', { name: 'Encontrá lo que va con vos.' }),
  ).toBeVisible()
  release()
  await expect(
    page.getByRole('link', { name: 'Ingresar a mi cuenta' }),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/catalogo$/)
})

test('sesión vencida durante la consulta del perfil', async ({ page }) => {
  await page.route('**/api/profile/', (route) =>
    route.fulfill({ status: 401, json: { detail: 'Token expired' } }),
  )
  await page.goto('/ingresar')
  await login(page)
  await expect(page.getByRole('main')).toContainText(
    'Tu sesión venció o fue revocada.',
  )
  await expect(page).toHaveURL(/\/ingresar/)
  await expect(
    page.getByRole('link', { name: 'Ingresar a mi cuenta' }),
  ).toBeVisible()
})

test('recuperación genérica y confirmación sin consumir por GET', async ({
  page,
}) => {
  let confirmations = 0
  await page.route('**/api/password-reset/confirm/', async (route) => {
    confirmations++
    expect(route.request().postDataJSON()).toEqual({
      uid: 'MTE',
      token: 'example-reset-token',
      new_password: 'Solo-Para-Pruebas-123!',
    })
    return route.fulfill({ json: { detail: 'Contraseña actualizada.' } })
  })
  await page.goto('/password-reset/')
  await page
    .getByLabel('Correo electrónico', { exact: true })
    .fill('ana@example.com')
  await page
    .getByRole('button', { name: 'Solicitar enlace', exact: true })
    .click()
  await expect(page.getByRole('status')).toContainText(
    'no confirma que el mensaje haya sido entregado',
  )
  await page.goto('/password-reset/confirm/?uid=MTE&token=example-reset-token')
  await expect(page).toHaveURL(/\/password-reset\/confirm\/$/)
  expect(confirmations).toBe(0)
  await page
    .getByLabel('Nueva contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page
    .getByLabel('Repetir contraseña', { exact: true })
    .fill('Solo-Para-Pruebas-123!')
  await page.getByRole('button', { name: 'Actualizar contraseña' }).click()
  await expect(
    page.getByRole('heading', { name: 'Contraseña actualizada.' }),
  ).toBeVisible()
  expect(confirmations).toBe(1)
})

test('solicitud de verificación no marca el correo como verificado', async ({
  page,
}) => {
  await page.goto('/ingresar')
  await login(page)
  await expect(page.getByRole('heading', { name: 'Hola, Ana.' })).toBeVisible()
  const request = page.waitForRequest('**/api/email-verification/')
  await page.getByRole('button', { name: 'Solicitar verificación' }).click()
  expect((await request).method()).toBe('POST')
  await expect(page.getByRole('status')).toContainText(
    'no confirma que el mensaje haya sido entregado',
  )
  await expect(page.locator('.verification-badge')).toHaveText(
    'Pendiente de verificación',
  )
})

test('logout sin conexión limpia la sesión local y advierte sobre revocación', async ({
  page,
}) => {
  await page.route('**/api/logout/', (route) =>
    route.fulfill({ status: 503, json: { detail: 'Unavailable' } }),
  )
  await page.goto('/ingresar')
  await login(page)
  await expect(page.getByRole('heading', { name: 'Hola, Ana.' })).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  await expect(page.getByRole('main')).toContainText(
    'no pudimos confirmar la revocación en el servidor',
  )
  await expect(
    page.getByRole('link', { name: 'Ingresar a mi cuenta' }),
  ).toBeVisible()
})

test('verificación de email explícita y sin filtrar tokens por URL', async ({
  page,
}) => {
  let confirmations = 0
  await page.route('**/api/email-verification/confirm/', async (route) => {
    confirmations++
    expect(route.request().headers().authorization).toBeUndefined()
    expect(route.request().postDataJSON()).toEqual({
      uid: 'MTE',
      token: 'example-verify-token',
    })
    return route.fulfill({ json: { detail: 'Correo verificado.' } })
  })
  await page.goto(
    '/email-verification/confirm/?uid=MTE&token=example-verify-token',
  )
  await expect(page).toHaveURL(/\/email-verification\/confirm\/$/)
  expect(confirmations).toBe(0)
  await expect(page.getByRole('main')).not.toContainText('example-verify-token')
  await noOverflow(page)
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click()
  await expect(
    page.getByRole('heading', { name: 'Correo verificado.' }),
  ).toBeVisible()
  expect(confirmations).toBe(1)
})
