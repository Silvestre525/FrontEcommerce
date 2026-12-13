import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../lib/catalog'
import type { ProductDetail } from '../../lib/admin-api'
import { useSession } from '../auth/session'
import { ProductRelationsEditor } from './ProductRelationsEditor'

const mocks = vi.hoisted(() => ({
  getManagementCategories:
    vi.fn<typeof import('../../lib/admin-api').getManagementCategories>(),
  getManagementSuppliers:
    vi.fn<typeof import('../../lib/admin-api').getManagementSuppliers>(),
  getManagementProduct:
    vi.fn<typeof import('../../lib/admin-api').getManagementProduct>(),
  updateProductRelations:
    vi.fn<typeof import('../../lib/admin-api').updateProductRelations>(),
}))
vi.mock('../../lib/admin-api', async (original) => ({
  ...(await original<typeof import('../../lib/admin-api')>()),
  ...mocks,
}))

const token = 'ab'.repeat(20)
const fetchMock = vi.fn<typeof fetch>()
const clients: QueryClient[] = []
const product: ProductDetail = {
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
  category_ids: [5],
  supplier_ids: [9],
  is_available: true,
  is_low_stock: true,
}
const resources = [
  {
    key: 'categories',
    idsKey: 'category_ids',
    otherKey: 'suppliers',
    title: 'Categorías',
    singular: 'Categoría',
    name: 'Camisas',
    id: 5,
    alternative: 6,
    unknown: 905,
    clear: 'Quitar todas las categorías',
    retry: 'Reintentar categorías',
    catalog: mocks.getManagementCategories,
    other: { label: 'Proveedor: Proveedor original (#10)', ids: [9, 10] },
  },
  {
    key: 'suppliers',
    idsKey: 'supplier_ids',
    otherKey: 'categories',
    title: 'Proveedores',
    singular: 'Proveedor',
    name: 'Proveedor original',
    id: 9,
    alternative: 10,
    unknown: 909,
    clear: 'Quitar todos los proveedores',
    retry: 'Reintentar proveedores',
    catalog: mocks.getManagementSuppliers,
    other: { label: 'Categoría: Camisas (#6)', ids: [5, 6] },
  },
] as const
const confirmation =
  'Confirmo que quiero vaciar las relaciones que dejé sin selección.'
const success =
  'Categorías y proveedores guardados. Las relaciones no modificadas se conservaron.'
const reloadName = 'Recargar y descartar la selección local'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

function mount(initialProduct: ProductDetail = product) {
  const generation = useSession.getState().generation
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  clients.push(client)
  const onSaved = vi.fn(async (saved: ProductDetail) => {
    view.rerender(editor(saved))
  })
  function editor(value: ProductDetail) {
    return (
      <QueryClientProvider client={client}>
        <ProductRelationsEditor
          product={value}
          token={token}
          generation={generation}
          onSaved={onSaved}
        />
      </QueryClientProvider>
    )
  }
  const view = render(editor(initialProduct))
  return { ...view, client, onSaved }
}

const checkbox = (name: string) => screen.getByRole('checkbox', { name })
const saveButton = () =>
  screen.getByRole('button', { name: /^Guarda.*relaciones/ })
const submit = () =>
  fireEvent.submit(
    screen.getByRole('form', { name: 'Editar relaciones del producto' }),
  )
async function ready() {
  await waitFor(() => {
    expect(checkbox('Categoría: Camisas (#5)')).toBeEnabled()
    expect(checkbox('Proveedor: Proveedor original (#9)')).toBeEnabled()
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  useSession.getState().start(token)
  // Any unexpected transport call fails locally instead of reaching a real API.
  fetchMock.mockRejectedValue(new Error('Unexpected network request'))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('VITE_API_BASE_URL', '')
  mocks.getManagementCategories.mockResolvedValue([
    { id: 5, name: 'Camisas' },
    { id: 6, name: 'Camisas' },
  ])
  mocks.getManagementSuppliers.mockResolvedValue([
    { id: 9, name: 'Proveedor original' },
    { id: 10, name: 'Proveedor original' },
  ])
  mocks.getManagementProduct.mockResolvedValue(product)
  mocks.updateProductRelations.mockImplementation(
    async (_token, _id, fields) => ({
      ...product,
      ...(fields.categories === undefined
        ? {}
        : { category_ids: fields.categories }),
      ...(fields.suppliers === undefined
        ? {}
        : { supplier_ids: fields.suppliers }),
    }),
  )
})
afterEach(() => {
  cleanup()
  for (const client of clients.splice(0)) client.clear()
  useSession.getState().end()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('ProductRelationsEditor', () => {
  it('does not write or call onSaved when no relation has been touched', async () => {
    const { onSaved, client } = mount()
    await ready()
    expect(saveButton()).toBeDisabled()
    submit()
    expect(mocks.updateProductRelations).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
    expect(mocks.getManagementCategories).toHaveBeenCalledWith(
      token,
      expect.any(AbortSignal),
    )
    expect(mocks.getManagementSuppliers).toHaveBeenCalledWith(
      token,
      expect.any(AbortSignal),
    )
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((query) => query.queryKey),
      ),
    ).not.toContain(token)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(resources)(
    'selects duplicate $key names by ID and omits the untouched resource',
    async (resource) => {
      const user = userEvent.setup()
      const { onSaved } = mount()
      await ready()
      const first = checkbox(
        `${resource.singular}: ${resource.name} (#${resource.id})`,
      )
      const second = checkbox(
        `${resource.singular}: ${resource.name} (#${resource.alternative})`,
      )
      expect(first).toBeChecked()
      expect(second).not.toBeChecked()
      await user.click(second)
      await user.click(first)
      expect(first).not.toBeChecked()
      expect(second).toBeChecked()
      await user.click(saveButton())
      await screen.findByText(success)
      expect(mocks.updateProductRelations).toHaveBeenCalledExactlyOnceWith(
        token,
        product.id,
        { [resource.key]: [resource.alternative] },
        expect.any(AbortSignal),
      )
      expect(mocks.updateProductRelations.mock.calls[0]![2]).not.toHaveProperty(
        resource.otherKey,
      )
      expect(onSaved).toHaveBeenCalledTimes(1)
      expect(second).toBeChecked()
      expect(saveButton()).toBeDisabled()
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it.each(resources)(
    'clears $key only with explicit confirmation and sends [] as actual JSON',
    async (resource) => {
      const user = userEvent.setup()
      // Keep the real relation serializer and HTTP transport for this assertion only.
      const api = await vi.importActual<typeof import('../../lib/admin-api')>(
        '../../lib/admin-api',
      )
      mocks.updateProductRelations.mockImplementation(
        api.updateProductRelations,
      )
      const saved = { ...product, [resource.idsKey]: [], [resource.key]: [] }
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify(saved), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      const { onSaved } = mount()
      await ready()
      await user.click(screen.getByRole('button', { name: resource.clear }))
      expect(checkbox(confirmation)).not.toBeChecked()
      expect(saveButton()).toBeDisabled()
      submit()
      expect(mocks.updateProductRelations).not.toHaveBeenCalled()
      expect(fetchMock).not.toHaveBeenCalled()
      await user.click(checkbox(confirmation))
      await user.click(saveButton())
      await screen.findByText(success)
      expect(mocks.updateProductRelations).toHaveBeenCalledExactlyOnceWith(
        token,
        product.id,
        { [resource.key]: [] },
        expect.any(AbortSignal),
      )
      expect(fetchMock).toHaveBeenCalledTimes(1)
      const [url, init] = fetchMock.mock.calls[0]!
      expect(new URL(String(url)).pathname).toBe('/api/product/7/')
      expect(init?.method).toBe('PATCH')
      expect(new Headers(init?.headers).get('Content-Type')).toBe(
        'application/json',
      )
      expect(init?.body).toBe(JSON.stringify({ [resource.key]: [] }))
      expect(init?.body).not.toBeInstanceOf(FormData)
      expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved)
      expect(
        screen.queryByRole('checkbox', { name: confirmation }),
      ).not.toBeInTheDocument()
    },
  )

  it('resets clear confirmation after another edit and discards without writing', async () => {
    const user = userEvent.setup()
    mount()
    await ready()
    await user.click(
      screen.getByRole('button', { name: 'Quitar todas las categorías' }),
    )
    await user.click(checkbox(confirmation))
    expect(saveButton()).toBeEnabled()
    await user.click(checkbox('Proveedor: Proveedor original (#10)'))
    expect(checkbox(confirmation)).not.toBeChecked()
    expect(saveButton()).toBeDisabled()
    submit()
    expect(mocks.updateProductRelations).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole('button', { name: 'Descartar selección' }),
    )
    expect(checkbox('Categoría: Camisas (#5)')).toBeChecked()
    expect(checkbox('Proveedor: Proveedor original (#10)')).not.toBeChecked()
    expect(
      screen.queryByRole('checkbox', { name: confirmation }),
    ).not.toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
  })

  it.each(resources)(
    'preserves unknown $key IDs when another option is selected',
    async (resource) => {
      const user = userEvent.setup()
      mount({ ...product, [resource.idsKey]: [resource.id, resource.unknown] })
      await ready()
      const unknown = checkbox(
        `${resource.singular}: Referencia no disponible en el listado (#${resource.unknown})`,
      )
      expect(unknown).toBeChecked()
      await user.click(
        checkbox(
          `${resource.singular}: ${resource.name} (#${resource.alternative})`,
        ),
      )
      expect(unknown).toBeChecked()
      await user.click(saveButton())
      await screen.findByText(success)
      expect(mocks.updateProductRelations).toHaveBeenCalledExactlyOnceWith(
        token,
        product.id,
        {
          [resource.key]: [resource.id, resource.unknown, resource.alternative],
        },
        expect.any(AbortSignal),
      )
      expect(unknown).toBeChecked()
    },
  )

  it.each(resources)(
    'disables $key without detail IDs instead of inferring them from names',
    async (resource) => {
      const user = userEvent.setup()
      mount({ ...product, [resource.idsKey]: undefined })
      await screen.findByText(/El detalle de la API no incluye todos los IDs/)
      await waitFor(() => expect(checkbox(resource.other.label)).toBeEnabled())
      const unavailable = checkbox(
        `${resource.singular}: ${resource.name} (#${resource.id})`,
      )
      expect(unavailable).toBeDisabled()
      expect(unavailable).not.toBeChecked()
      expect(
        screen.getByRole('button', { name: resource.clear }),
      ).toBeDisabled()
      await user.click(unavailable)
      expect(saveButton()).toBeDisabled()
      await user.click(checkbox(resource.other.label))
      await user.click(saveButton())
      await screen.findByText(success)
      expect(mocks.updateProductRelations).toHaveBeenCalledExactlyOnceWith(
        token,
        product.id,
        { [resource.otherKey]: resource.other.ids },
        expect.any(AbortSignal),
      )
    },
  )

  it('disables both resources when both ID arrays are absent', async () => {
    mount({ ...product, category_ids: undefined, supplier_ids: undefined })
    await screen.findByRole('checkbox', { name: 'Categoría: Camisas (#5)' })
    for (const input of screen.getAllByRole('checkbox')) {
      expect(input).toBeDisabled()
      expect(input).not.toBeChecked()
    }
    expect(saveButton()).toBeDisabled()
    submit()
    expect(mocks.updateProductRelations).not.toHaveBeenCalled()
  })

  it.each(resources)(
    'keeps selected $key IDs after catalog failure and lets the other resource save',
    async (resource) => {
      const user = userEvent.setup()
      resource.catalog.mockRejectedValueOnce(
        new ApiError('Catálogo no disponible', 503),
      )
      mount()
      await screen.findByRole('button', { name: resource.retry })
      const preserved = checkbox(
        `${resource.singular}: Referencia no disponible en el listado (#${resource.id})`,
      )
      expect(preserved).toBeChecked()
      expect(preserved).toBeDisabled()
      expect(
        screen.getByRole('button', { name: resource.clear }),
      ).toBeDisabled()
      expect(saveButton()).toBeDisabled()
      await user.click(checkbox(resource.other.label))
      await user.click(saveButton())
      await screen.findByText(success)
      expect(mocks.updateProductRelations).toHaveBeenCalledExactlyOnceWith(
        token,
        product.id,
        { [resource.otherKey]: resource.other.ids },
        expect.any(AbortSignal),
      )
      expect(preserved).toBeChecked()
      await user.click(screen.getByRole('button', { name: resource.retry }))
      const recovered = await screen.findByRole('checkbox', {
        name: `${resource.singular}: ${resource.name} (#${resource.id})`,
      })
      await waitFor(() => expect(recovered).toBeEnabled())
      expect(recovered).toBeChecked()
      expect(resource.catalog).toHaveBeenCalledTimes(2)
      expect(mocks.updateProductRelations).toHaveBeenCalledTimes(1)
    },
  )

  it('preserves a local draft across a failed catalog refetch and blocks it until catalog recovery', async () => {
    const user = userEvent.setup()
    const { client } = mount()
    await ready()
    await user.click(checkbox('Categoría: Camisas (#6)'))
    mocks.getManagementCategories.mockRejectedValueOnce(
      new ApiError('Catálogo caído', 503),
    )
    await act(async () => {
      await client.refetchQueries({
        queryKey: [
          'private',
          'management',
          useSession.getState().generation,
          'relation-categories',
        ],
      })
    })
    await screen.findByRole('button', { name: 'Reintentar categorías' })
    expect(checkbox('Categoría: Camisas (#5)')).toBeChecked()
    expect(checkbox('Categoría: Camisas (#6)')).toBeChecked()
    expect(checkbox('Categoría: Camisas (#6)')).toBeDisabled()
    await user.click(checkbox('Proveedor: Proveedor original (#10)'))
    expect(saveButton()).toBeDisabled()
    submit()
    expect(mocks.updateProductRelations).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole('button', { name: 'Reintentar categorías' }),
    )
    await waitFor(() => expect(saveButton()).toBeEnabled())
    expect(checkbox('Categoría: Camisas (#6)')).toBeChecked()
    await user.click(saveButton())
    await screen.findByText(success)
    expect(mocks.updateProductRelations).toHaveBeenCalledExactlyOnceWith(
      token,
      product.id,
      { categories: [5, 6], suppliers: [9, 10] },
      expect.any(AbortSignal),
    )
  })

  it.each([0, 408, 500, 502, 200, 204])(
    'blocks an uncertain PATCH (%s) through failed/pending reloads until a successful GET',
    async (status) => {
      const user = userEvent.setup()
      mocks.updateProductRelations.mockRejectedValueOnce(
        new ApiError('Resultado incierto', status),
      )
      const reload = deferred<ProductDetail>()
      mocks.getManagementProduct
        .mockRejectedValueOnce(new ApiError('Recarga rechazada', 403))
        .mockReturnValueOnce(reload.promise)
      const { onSaved } = mount()
      await ready()
      await user.click(checkbox('Categoría: Camisas (#6)'))
      await user.click(saveButton())
      await screen.findByText(/No pudimos confirmar el resultado/)
      expect(mocks.getManagementProduct).not.toHaveBeenCalled()
      expect(onSaved).not.toHaveBeenCalled()
      expect(saveButton()).toBeDisabled()
      expect(
        screen.getByRole('button', { name: 'Descartar selección' }),
      ).toBeDisabled()
      for (const input of screen.getAllByRole('checkbox'))
        expect(input).toBeDisabled()
      submit()
      expect(mocks.updateProductRelations).toHaveBeenCalledTimes(1)

      await user.click(screen.getByRole('button', { name: reloadName }))
      await screen.findByText('No tenés permiso para realizar esta acción.')
      expect(
        screen.getByText(/No pudimos confirmar el resultado/),
      ).toBeInTheDocument()
      expect(checkbox('Categoría: Camisas (#6)')).toBeChecked()
      expect(saveButton()).toBeDisabled()
      expect(onSaved).not.toHaveBeenCalled()
      submit()
      expect(mocks.updateProductRelations).toHaveBeenCalledTimes(1)

      await user.click(screen.getByRole('button', { name: reloadName }))
      expect(screen.getByRole('button', { name: reloadName })).toBeDisabled()
      expect(saveButton()).toBeDisabled()
      expect(checkbox('Proveedor: Proveedor original (#10)')).toBeDisabled()
      expect(mocks.getManagementProduct).toHaveBeenCalledTimes(2)
      expect(mocks.getManagementProduct).toHaveBeenLastCalledWith(
        token,
        product.id,
        expect.any(AbortSignal),
      )
      const reloaded = { ...product, category_ids: [6], supplier_ids: [10] }
      await act(async () => reload.resolve(reloaded))
      await waitFor(() =>
        expect(checkbox('Categoría: Camisas (#5)')).toBeEnabled(),
      )
      expect(onSaved).toHaveBeenCalledExactlyOnceWith(reloaded)
      expect(checkbox('Categoría: Camisas (#5)')).not.toBeChecked()
      expect(checkbox('Categoría: Camisas (#6)')).toBeChecked()
      expect(checkbox('Proveedor: Proveedor original (#9)')).not.toBeChecked()
      expect(checkbox('Proveedor: Proveedor original (#10)')).toBeChecked()
      expect(
        screen.queryByText(/No pudimos confirmar el resultado/),
      ).not.toBeInTheDocument()
      expect(saveButton()).toBeDisabled()
      await user.click(checkbox('Categoría: Camisas (#5)'))
      expect(saveButton()).toBeEnabled()
      expect(mocks.updateProductRelations).toHaveBeenCalledTimes(1)
    },
  )

  const lifecycleChanges = [
    'logout',
    'different token',
    'same token, new generation',
    'unmount',
  ] as const
  function changeLifecycle(
    change: (typeof lifecycleChanges)[number],
    unmount: () => void,
  ) {
    act(() => {
      if (change === 'unmount') unmount()
      else if (change === 'logout') useSession.getState().end()
      else
        useSession
          .getState()
          .start(change === 'different token' ? 'cd'.repeat(20) : token)
    })
  }

  describe.each(['resolve', 'reject'] as const)('late PATCH %s', (outcome) => {
    it.each(lifecycleChanges)(
      'does not call onSaved or write again after %s',
      async (change) => {
        const user = userEvent.setup()
        const pending = deferred<ProductDetail>()
        mocks.updateProductRelations.mockReturnValueOnce(pending.promise)
        const { onSaved, unmount } = mount()
        await ready()
        await user.click(checkbox('Categoría: Camisas (#6)'))
        await user.click(saveButton())
        expect(mocks.updateProductRelations).toHaveBeenCalledTimes(1)
        const signal = mocks.updateProductRelations.mock.calls[0]![3]!
        changeLifecycle(change, unmount)
        if (change === 'unmount') expect(signal.aborted).toBe(true)
        await act(async () => {
          // Deliberately ignore abort in the mock to exercise stale-response guards.
          if (outcome === 'resolve')
            pending.resolve({ ...product, category_ids: [6] })
          else pending.reject(new ApiError('Respuesta tardía', 503))
        })
        if (change !== 'unmount') submit()
        expect(onSaved).not.toHaveBeenCalled()
        expect(mocks.updateProductRelations).toHaveBeenCalledTimes(1)
        expect(mocks.getManagementProduct).not.toHaveBeenCalled()
        expect(screen.queryByText(success)).not.toBeInTheDocument()
        expect(
          screen.queryByText(/No pudimos confirmar el resultado/),
        ).not.toBeInTheDocument()
      },
    )
  })

  it.each(lifecycleChanges)(
    'ignores a successful late reload after %s',
    async (change) => {
      const user = userEvent.setup()
      mocks.updateProductRelations.mockRejectedValueOnce(
        new ApiError('Resultado incierto', 500),
      )
      const pending = deferred<ProductDetail>()
      mocks.getManagementProduct.mockReturnValueOnce(pending.promise)
      const { onSaved, unmount } = mount()
      await ready()
      await user.click(checkbox('Categoría: Camisas (#6)'))
      await user.click(saveButton())
      await user.click(await screen.findByRole('button', { name: reloadName }))
      expect(mocks.getManagementProduct).toHaveBeenCalledTimes(1)
      const signal = mocks.getManagementProduct.mock.calls[0]![2]!
      changeLifecycle(change, unmount)
      if (change === 'unmount') expect(signal.aborted).toBe(true)
      await act(async () => pending.resolve({ ...product, category_ids: [6] }))
      if (change !== 'unmount') {
        submit()
        expect(
          screen.getByText(/No pudimos confirmar el resultado/),
        ).toBeInTheDocument()
        expect(checkbox('Categoría: Camisas (#5)')).toBeChecked()
      }
      expect(onSaved).not.toHaveBeenCalled()
      expect(mocks.updateProductRelations).toHaveBeenCalledTimes(1)
      expect(mocks.getManagementProduct).toHaveBeenCalledTimes(1)
      expect(screen.queryByText(success)).not.toBeInTheDocument()
    },
  )
})
