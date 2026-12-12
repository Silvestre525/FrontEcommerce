import { expect, test } from '@playwright/test'

test('catálogo real a través del proxy, sin productos ficticios', async ({
  page,
  request,
}) => {
  const api = await request.get('/api/product/public_catalog/?page_size=12')
  expect(api.ok()).toBe(true)
  const data = await api.json()
  const categories = await request.get(
    '/api/category/public_list/?page_size=100',
  )
  expect(categories.ok()).toBe(true)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/catalogo')
  await expect(page.locator('.catalog-results')).toContainText(
    `${data.count} ${data.count === 1 ? 'artículo' : 'artículos'}`,
  )
  await expect(page.getByRole('note')).toHaveCount(0)
  await expect(page.locator('.product-card')).toHaveCount(data.results.length)
  if (!data.count)
    await expect(
      page.getByRole('heading', { name: 'No encontramos esa combinación.' }),
    ).toBeVisible()
  if (data.results.length) {
    await page.goto(`/producto/${data.results[0].id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      data.results[0].name,
    )
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  expect(errors).toEqual([])
})

test('geografía pública y formulario de registro real sin crear cuentas', async ({
  page,
  request,
}) => {
  const response = await request.get('/api/geo/countries/?page_size=100')
  expect(response.ok()).toBe(true)
  const countries = await response.json()
  expect(Array.isArray(countries.results)).toBe(true)
  await page.goto('/registro')
  await expect(
    page.getByRole('heading', { name: 'Hacé lugar para vos.' }),
  ).toBeVisible()
  if (countries.results.length) {
    const country = countries.results[0]
    await page
      .getByLabel('País', { exact: true })
      .selectOption(String(country.id))
    await expect(page.getByLabel('Provincia', { exact: true })).toBeEnabled()
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('inicio real y bolsa vacía sin cobros ni checkout simulado', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Salí.')
  await expect(page.getByRole('note')).toHaveCount(0)
  await page.goto('/bolsa')
  await expect(
    page.getByRole('heading', {
      name: 'Tu bolsa tiene lugar para algo nuevo.',
    }),
  ).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})
