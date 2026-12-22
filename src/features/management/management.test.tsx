import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../lib/catalog'
import { VariantCatalogUnavailableError } from '../../lib/admin-api'
import { useSession } from '../auth/session'
import { writeProductMutation } from './productMutationAttempt'
import {
  ManagementLayout,
  ManagementProductsPage,
  ProductEditorPage,
} from './index'

const mocks = vi.hoisted(() => ({
  getManagementProduct: vi.fn(),
  getProductVariantOptions: vi.fn(),
  listManagementProducts: vi.fn(),
  getManagementCategories: vi.fn(),
  getManagementSuppliers: vi.fn(),
  updateManagementProduct: vi.fn(),
  createManagementProduct: vi.fn(),
  adjustManagementStock: vi.fn(),
  toggleManagementProduct: vi.fn(),
  deleteManagementProduct: vi.fn(),
}))
vi.mock('../../lib/admin-api', async (original) => ({
  ...(await original<typeof import('../../lib/admin-api')>()),
  ...mocks,
}))
vi.mock('../auth/useProfile', () => ({
  useProfile: () => ({ data: { groups: ['Administrador'] } }),
}))
const token = 'ab'.repeat(20)
const originalProduct = {
  id: 7,
  name: 'Camisa Andar',
  price: '12500.50',
  stock: 8,
  is_active: true,
  img: null,
  color: { id: 42, title: 'Azul' },
  size: { id: 63, title: 'M' },
  categories: ['Camisas'],
  suppliers: ['Proveedor original'],
  is_available: true,
  is_low_stock: true,
}
const options = {
  colors: [{ id: 42, title: 'Azul' }],
  sizes: [{ id: 63, title: 'M' }],
}
let serverProduct = { ...originalProduct }
const clients: QueryClient[] = []
function Location() {
  return (
    <output data-testid="location">
      {useLocation().pathname}
      {useLocation().search}
    </output>
  )
}
function mount(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  clients.push(client)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Location />
        <Routes>
          <Route path="/gestion" element={<ManagementLayout />}>
            <Route index element={<ManagementProductsPage />} />
            <Route path="nuevo" element={<ProductEditorPage />} />
            <Route path="productos/:id" element={<ProductEditorPage />} />
            <Route path="pedidos" element={<p>Pedidos del módulo externo</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}
beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  serverProduct = { ...originalProduct }
  useSession.getState().start(token, 11)
  mocks.getManagementProduct.mockImplementation(async () => serverProduct)
  mocks.getProductVariantOptions.mockResolvedValue(options)
  mocks.getManagementCategories.mockResolvedValue([{ id: 5, name: 'Camisas' }])
  mocks.getManagementSuppliers.mockResolvedValue([])
  mocks.listManagementProducts.mockResolvedValue({
    count: 0,
    next: null,
    previous: null,
    results: [],
  })
  mocks.updateManagementProduct.mockImplementation(
    async (_token, _id, fields) => {
      serverProduct = { ...serverProduct, ...fields }
      return serverProduct
    },
  )
})
afterEach(() => {
  cleanup()
  for (const client of clients.splice(0)) client.clear()
  useSession.getState().end()
})

describe('management product UI', () => {
  it('exports the layout with the three integration links', async () => {
    mount('/gestion')
    expect(
      screen.getByRole('navigation', { name: 'Gestión' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Productos' })).toHaveAttribute(
      'href',
      '/gestion',
    )
    expect(
      screen.getAllByRole('link', { name: 'Nuevo producto' })[0],
    ).toHaveAttribute('href', '/gestion/nuevo')
    expect(screen.getByRole('link', { name: 'Pedidos' })).toHaveAttribute(
      'href',
      '/gestion/pedidos',
    )
    await screen.findByText('No hay productos para mostrar')
    expect(
      await screen.findByRole('option', { name: 'Azul' }),
    ).toBeInTheDocument()
  })
  it('blocks creation explicitly when variant endpoints are missing and never sends a POST', async () => {
    mocks.getProductVariantOptions.mockRejectedValue(
      new VariantCatalogUnavailableError(),
    )
    mount('/gestion/nuevo')
    expect(
      await screen.findByText(
        'Faltan los catálogos de talles y colores en la API',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Crear producto' }),
    ).toBeDisabled()
    expect(screen.getByLabelText('Color')).toBeDisabled()
    expect(screen.getByLabelText('Talle')).toBeDisabled()
    expect(mocks.createManagementProduct).not.toHaveBeenCalled()
    expect(screen.queryByLabelText(/ID/)).not.toBeInTheDocument()
  })
  it('creates only with real selected variant IDs and initial integer stock', async () => {
    const user = userEvent.setup()
    mocks.createManagementProduct.mockResolvedValue(originalProduct)
    mount('/gestion/nuevo')
    await screen.findByRole('option', { name: 'Azul' })
    await user.type(screen.getByLabelText('Nombre'), 'Camisa Andar')
    await user.type(screen.getByLabelText('Precio (ARS)'), '12500,50')
    await user.clear(screen.getByLabelText('Stock inicial'))
    await user.type(screen.getByLabelText('Stock inicial'), '8')
    expect(
      screen.getByRole('button', { name: 'Crear producto' }),
    ).toBeDisabled()
    await user.selectOptions(screen.getByLabelText('Color'), '42')
    await user.selectOptions(screen.getByLabelText('Talle'), '63')
    await user.click(screen.getByRole('button', { name: 'Crear producto' }))
    await waitFor(() =>
      expect(mocks.createManagementProduct).toHaveBeenCalledTimes(1),
    )
    expect(mocks.createManagementProduct).toHaveBeenCalledWith(
      token,
      {
        name: 'Camisa Andar',
        price: '12500.50',
        stock: 8,
        color: 42,
        size: 63,
        is_active: true,
      },
      expect.any(AbortSignal),
    )
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/gestion/productos/7',
      ),
    )
  })
  it('keeps creation blocked for an empty real catalog', async () => {
    mocks.getProductVariantOptions.mockResolvedValue({
      colors: [],
      sizes: options.sizes,
    })
    mount('/gestion/nuevo')
    await screen.findByText(
      /Los catálogos no tienen colores o talles disponibles/,
    )
    expect(
      screen.getByRole('button', { name: 'Crear producto' }),
    ).toBeDisabled()
    expect(mocks.createManagementProduct).not.toHaveBeenCalled()
  })
  it('validates uploads and lets the same file be selected again after removal', async () => {
    const user = userEvent.setup({ applyAccept: false })
    mount('/gestion/productos/7')
    const input = await screen.findByLabelText('Imagen')
    await user.upload(
      input,
      new File(['svg'], 'fake.svg', { type: 'image/svg+xml' }),
    )
    expect(
      screen.getByText('Elegí una imagen JPEG, PNG, GIF o WebP.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    ).toBeDisabled()
    const file = new File(['image'], 'camisa.webp', { type: 'image/webp' })
    await user.upload(input, file)
    expect(screen.getByText('Archivo elegido: camisa.webp')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Quitar imagen' }))
    expect(
      screen.getByText('La imagen se quitará al guardar.'),
    ).toBeInTheDocument()
    await user.upload(input, file)
    expect(screen.getByText('Archivo elegido: camisa.webp')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    ).toBeEnabled()
    expect(mocks.updateManagementProduct).not.toHaveBeenCalled()
  })
  it('synchronizes the saved active flag after confirming a status toggle', async () => {
    const user = userEvent.setup()
    mocks.toggleManagementProduct.mockImplementation(async () => {
      serverProduct = { ...serverProduct, is_active: false }
      return { product: serverProduct, message: 'Desactivado' }
    })
    mount('/gestion/productos/7')
    await screen.findByLabelText('Nombre')
    await user.click(
      screen.getByRole('button', { name: 'Desactivar producto' }),
    )
    expect(mocks.toggleManagementProduct).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    await screen.findByText('Cambio de estado confirmado.')
    expect(
      screen.getByRole('checkbox', { name: 'Activo para la venta' }),
    ).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() =>
      expect(mocks.updateManagementProduct).toHaveBeenCalledWith(
        token,
        7,
        expect.objectContaining({ is_active: false }),
        expect.any(AbortSignal),
      ),
    )
  })
  it('edits without loading variant catalogs or resending stock and relation names', async () => {
    const user = userEvent.setup()
    const client = mount('/gestion/productos/7')
    await screen.findByLabelText('Nombre')
    expect(screen.queryByLabelText('Stock inicial')).not.toBeInTheDocument()
    expect(screen.getByText('Proveedor original')).toBeInTheDocument()
    expect(mocks.getProductVariantOptions).not.toHaveBeenCalled()
    await user.clear(screen.getByLabelText('Nombre'))
    await user.type(screen.getByLabelText('Nombre'), 'Camisa nueva')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await screen.findByText('Cambios guardados. Las relaciones se conservaron.')
    expect(mocks.updateManagementProduct).toHaveBeenCalledWith(
      token,
      7,
      { name: 'Camisa nueva', price: '12500.50', is_active: true },
      expect.any(AbortSignal),
    )
    expect(mocks.adjustManagementStock).not.toHaveBeenCalled()
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((query) => query.queryKey),
      ),
    ).not.toContain(token)
  })
  it('requires stock confirmation and blocks all mutation controls during the request', async () => {
    const user = userEvent.setup()
    let finish!: (value: unknown) => void
    mocks.adjustManagementStock.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    mount('/gestion/productos/7')
    await screen.findByLabelText('Cantidad')
    await user.type(screen.getByLabelText('Cantidad'), '3')
    await user.click(screen.getByRole('button', { name: 'Revisar ajuste' }))
    expect(mocks.adjustManagementStock).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(mocks.adjustManagementStock).toHaveBeenCalledWith(
      token,
      7,
      'add',
      3,
      expect.any(AbortSignal),
      expect.any(String),
    )
    expect(
      screen.getByRole('button', { name: 'Recuperar la misma operación' }),
    ).toBeDisabled()
    expect(
      screen.getByLabelText('Editar producto').closest('[inert]'),
    ).not.toBeNull()
    serverProduct = { ...serverProduct, stock: 11 }
    await act(async () =>
      finish({
        product: serverProduct,
        previous_stock: 8,
        current_stock: 11,
        message: 'Stock actualizado',
      }),
    )
    expect(
      await screen.findByText(
        'Ajuste confirmado. Stock al aplicar la operación: 8 → 11.',
      ),
    ).toBeInTheDocument()
    expect(mocks.updateManagementProduct).not.toHaveBeenCalled()
  })
  it('does not apply late mutations after the session generation changes', async () => {
    const user = userEvent.setup()
    let finish!: (value: unknown) => void
    mocks.updateManagementProduct.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    const client = mount('/gestion/productos/7')
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    await screen.findByLabelText('Nombre')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() =>
      expect(mocks.updateManagementProduct).toHaveBeenCalledTimes(1),
    )
    act(() => useSession.getState().end())
    await act(async () =>
      finish({ ...serverProduct, name: 'Respuesta tardía' }),
    )
    expect(invalidate).not.toHaveBeenCalled()
    expect(
      screen.queryByText('Cambios guardados. Las relaciones se conservaron.'),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Respuesta tardía')).not.toBeInTheDocument()
  })
  it('recovers a stored operation only for its account and product', async () => {
    writeProductMutation(12, 7, { key: 'different-account', kind: 'toggle' })
    writeProductMutation(11, 8, { key: 'different-product', kind: 'toggle' })
    mount('/gestion/productos/7')
    expect(
      await screen.findByRole('button', { name: 'Desactivar producto' }),
    ).toBeEnabled()
    expect(screen.queryByText('Operación guardada')).not.toBeInTheDocument()
    expect(mocks.toggleManagementProduct).not.toHaveBeenCalled()
  })
  it('does not send an operation that could not be saved before sending', async () => {
    const user = userEvent.setup()
    mount('/gestion/productos/7')
    await user.click(
      await screen.findByRole('button', { name: 'Desactivar producto' }),
    )
    const write = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementationOnce(() => {
        throw new Error('Storage unavailable')
      })
    try {
      await user.click(screen.getByRole('button', { name: 'Confirmar' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'No pudimos guardar o recuperar',
      )
      expect(mocks.toggleManagementProduct).not.toHaveBeenCalled()
    } finally {
      write.mockRestore()
    }
  })
  it('handles protected deletion by recommending deactivation', async () => {
    const user = userEvent.setup()
    mocks.deleteManagementProduct.mockRejectedValue(
      new ApiError('Protegido', 409),
    )
    mount('/gestion/productos/7')
    await screen.findByLabelText('Nombre')
    await user.click(screen.getByText('Eliminación permanente'))
    const review = screen.getByRole('button', { name: 'Revisar eliminación' })
    await user.click(review)
    expect(
      screen.getByRole('heading', { name: 'Confirmar eliminación' }),
    ).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(review).toHaveFocus()
    await user.click(review)
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeDisabled()
    await user.type(
      screen.getByLabelText('Escribí Camisa Andar para confirmar'),
      'Camisa Andar',
    )
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(
      await screen.findByText(
        'El producto tiene referencias protegidas. Desactivalo para conservar su historial.',
      ),
    ).toBeInTheDocument()
    expect(mocks.deleteManagementProduct).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/gestion/productos/7',
    )
  })
  it('leaves the editor after deletion without refetching the deleted detail', async () => {
    const user = userEvent.setup()
    mocks.deleteManagementProduct.mockImplementation(async () => {
      mocks.getManagementProduct.mockRejectedValue(new ApiError('Ausente', 404))
    })
    mount('/gestion/productos/7')
    await screen.findByLabelText('Nombre')
    await user.click(screen.getByText('Eliminación permanente'))
    await user.click(
      screen.getByRole('button', { name: 'Revisar eliminación' }),
    )
    await user.type(
      screen.getByLabelText('Escribí Camisa Andar para confirmar'),
      'Camisa Andar',
    )
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    await screen.findByText('No hay productos para mostrar')
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/gestion$/)
    expect(mocks.getManagementProduct).toHaveBeenCalledTimes(1)
  })
  it('keeps URL filters and debounces search while resetting pagination', async () => {
    const user = userEvent.setup()
    mount('/gestion?stock=low&is_active=false&color=42&size=63&page=3')
    await screen.findByText('No hay productos para mostrar')
    expect(mocks.listManagementProducts).toHaveBeenLastCalledWith(
      token,
      expect.objectContaining({
        stock: 'low',
        is_active: 'false',
        color: '42',
        size: '63',
        page: 3,
      }),
      expect.any(AbortSignal),
    )
    await user.type(screen.getByLabelText('Buscar productos'), 'camisa')
    expect(mocks.listManagementProducts).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(mocks.listManagementProducts).toHaveBeenCalledTimes(2),
    )
    expect(mocks.listManagementProducts).toHaveBeenLastCalledWith(
      token,
      expect.objectContaining({
        search: 'camisa',
        color: '42',
        size: '63',
        page: 1,
      }),
      expect.any(AbortSignal),
    )
    expect(mocks.getProductVariantOptions).toHaveBeenCalledWith(
      token,
      expect.any(AbortSignal),
    )
  })
  it('loads variant filters, keeps unknown link IDs and resets the page on selection', async () => {
    const user = userEvent.setup()
    mount('/gestion?stock=low&color=999&page=3')
    const color = await screen.findByRole('combobox', { name: 'Color' })
    const size = screen.getByRole('combobox', { name: 'Talle' })
    await screen.findByRole('option', { name: 'Azul' })
    expect(color).toHaveValue('999')
    expect(
      screen.getByRole('option', { name: 'Color del enlace' }),
    ).toBeInTheDocument()
    await user.selectOptions(color, '42')
    await user.selectOptions(size, '63')
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/gestion?stock=low&color=42&size=63',
    )
    expect(mocks.listManagementProducts).toHaveBeenLastCalledWith(
      token,
      expect.objectContaining({
        color: '42',
        size: '63',
        stock: 'low',
        page: 1,
      }),
      expect.any(AbortSignal),
    )
  })
  it('keeps the list usable when references fail and clears an active filter', async () => {
    const user = userEvent.setup()
    mocks.getProductVariantOptions.mockRejectedValueOnce(
      new ApiError('Error', 503),
    )
    mount('/gestion?size=63')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No pudimos cargar colores y talles',
    )
    expect(screen.getByRole('combobox', { name: 'Talle' })).toBeDisabled()
    await user.click(
      screen.getByRole('button', { name: 'Quitar filtro de talle' }),
    )
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/gestion$/)
    await user.click(
      screen.getByRole('button', { name: 'Reintentar colores y talles' }),
    )
    await screen.findByRole('option', { name: 'M' })
    expect(screen.getByRole('combobox', { name: 'Talle' })).toBeEnabled()
  })
})
