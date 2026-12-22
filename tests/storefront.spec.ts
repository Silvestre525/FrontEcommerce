import { expect, test } from '@playwright/test'

test('inicio responsive y navegación móvil', async ({ page, isMobile }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Salí.')
  await expect(page.getByRole('note')).toContainText('Modo demostración')
  await expect(page.locator('.product-card')).toHaveCount(4)
  for (const image of await page
    .locator('.product-photo img, .style-photo img')
    .all()) {
    await image.scrollIntoViewIfNeeded()
    await image.evaluate((element: HTMLImageElement) =>
      element.decode().catch(() => {}),
    )
  }
  await page.locator('.site-footer').scrollIntoViewIfNeeded()
  await page
    .waitForFunction(
      () => Array.from(document.images).every((image) => image.complete),
      null,
      { timeout: 12000 },
    )
    .catch(() => {})
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({
    path: test.info().outputPath('storefront.png'),
    fullPage: true,
  })
  if (isMobile) {
    const toggle = page.getByRole('button', { name: /menú$/ })
    const mobileNav = page.getByRole('navigation', { name: 'Navegación móvil' })
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(mobileNav).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(mobileNav).toBeHidden()
    await expect(toggle).toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(mobileNav.getByRole('link', { name: 'Inicio' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(mobileNav).toBeHidden()
    await expect(toggle).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(
      page.getByRole('navigation', { name: 'Navegación móvil' }),
    ).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Navegación móvil' })
      .getByRole('link', { name: 'Explorar catálogo' })
      .click()
    await expect(page.getByRole('button', { name: 'Abrir menú' })).toBeVisible()
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  expect(errors).toEqual([])
})

test('búsqueda, detalle y bolsa persistente', async ({ page }) => {
  await page.goto('/catalogo')
  await expect(page.locator('.product-card')).toHaveCount(8)
  const search = page.getByRole('searchbox')
  await search.fill('zapatillas')
  await expect(page.locator('.product-card')).toHaveCount(2)
  await expect(search).toBeFocused()
  await page
    .getByRole('link', { name: 'Zapatillas Court', exact: true })
    .click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Zapatillas Court',
  )
  await page
    .getByRole('button', { name: 'Aumentar cantidad', exact: true })
    .click()
  await page.getByRole('button', { name: 'Agregar a mi bolsa' }).click()
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Ver mi bolsa', exact: true })
    .click()
  await expect(page.locator('.cart-item')).toHaveCount(1)
  await expect(
    page.getByRole('spinbutton', { name: 'Cantidad de Zapatillas Court' }),
  ).toHaveValue('2')
  await expect(page.locator('.summary-total')).toContainText('179.980,00')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  await page.reload()
  await expect(
    page.getByRole('spinbutton', { name: 'Cantidad de Zapatillas Court' }),
  ).toHaveValue('2')
  await expect(
    page.getByRole('heading', { name: 'Estás explorando una demostración' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Quitar Zapatillas Court' }).click()
  await expect(
    page.getByRole('heading', {
      name: 'Tu bolsa tiene lugar para algo nuevo.',
    }),
  ).toBeVisible()
})

test('filtros conservados, sin resultados y ruta inexistente', async ({
  page,
}) => {
  await page.goto('/catalogo?categories=2&ordering=-price')
  await expect(page.locator('.product-card')).toHaveCount(2)
  await expect(
    page.getByRole('button', { name: 'Zapatillas', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.product-title h3').first()).toHaveText(
    'Zapatillas Runner',
  )
  await page.getByRole('searchbox').fill('sin-resultados-xyz')
  await expect(
    page.getByRole('heading', { name: 'No encontramos esa combinación.' }),
  ).toBeVisible()
  await page.goto('/producto/999')
  await expect(
    page.getByRole('heading', { name: 'No encontramos lo que buscás' }),
  ).toBeVisible()
  await page.goto('/no-existe')
  await expect(
    page.getByRole('heading', { name: 'Nos salimos del camino.' }),
  ).toBeVisible()
})

test('las cuentas demo no envían credenciales ni consultan geografía real', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/'))
      requests.push(request.url())
  })
  await page.goto('/ingresar')
  await expect(
    page.getByRole('button', { name: 'Ingresar', exact: true }),
  ).toBeDisabled()
  await expect(page.getByLabel('Usuario', { exact: true })).toBeDisabled()
  await expect(page.getByRole('main')).toContainText(
    'Las cuentas no están habilitadas en modo demostración',
  )
  await page.goto('/registro')
  await expect(
    page.getByRole('button', { name: 'Crear mi cuenta' }),
  ).toBeDisabled()
  await expect(page.getByLabel('País', { exact: true })).toBeDisabled()
  expect(requests).toEqual([])
})
