import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  adjustManagementStock,
  createManagementProduct,
  deleteManagementProduct,
  getManagementProduct,
  toggleManagementProduct,
  updateManagementProduct,
  validateProductImage,
  type ProductDetail,
  type ProductFields,
} from '../../lib/admin-api'
import { ApiError } from '../../lib/catalog'
import { normalizeFieldErrors } from '../../lib/account-api'
import { Field, RequestError } from '../auth/FormParts'
import { useProfile } from '../auth/useProfile'
import { useSession } from '../auth/session'
import { useRequest } from '../auth/useRequest'
import { ProductRelationsEditor } from './ProductRelationsEditor'
import { useVariantOptions } from './useVariantOptions'
import {
  readProductMutation,
  writeProductMutation,
  type ProductMutationAttempt,
} from './productMutationAttempt'

function ManagementRequestError({ error }: { error: unknown }) {
  if (error instanceof Error && !(error instanceof ApiError))
    return (
      <p className="management-notice" role="alert">
        {error.message}
      </p>
    )
  return <RequestError error={error} />
}

export function ProductEditorPage() {
  const { id } = useParams<{ id: string }>()
  const generation = useSession((state) => state.generation)
  return <EditorSession key={`${generation}:${id ?? 'new'}`} id={id} />
}

function EditorSession({ id }: { id?: string }) {
  const { token, generation } = useSession()
  const profile = useProfile()
  const allowed = !!token && !!profile.data?.groups.includes('Administrador')
  const productId = id && /^\d+$/.test(id) ? Number(id) : 0
  const validId =
    Number.isSafeInteger(productId) && productId > 0 && productId <= 2147483647
  const detail = useQuery({
    queryKey: ['private', 'management', generation, 'product', productId],
    queryFn: ({ signal }) => getManagementProduct(token!, productId, signal),
    enabled: allowed && !!id && validId,
    retry: false,
    gcTime: 0,
  })
  const options = useVariantOptions(token, generation, allowed && !id)
  if (id && !validId)
    return (
      <div className="management-empty">
        <h2>Producto inválido</h2>
        <Link to="/gestion">Volver a productos</Link>
      </div>
    )
  if (!allowed)
    return (
      <p role="status">
        Se necesita una sesión de administrador para gestionar productos.
      </p>
    )
  if (id && detail.isPending) return <p role="status">Cargando producto…</p>
  if (id && detail.isError)
    return (
      <div className="management-notice">
        <RequestError error={detail.error} />
        <button
          className="management-button"
          onClick={() => void detail.refetch()}
        >
          Reintentar producto
        </button>
        <Link to="/gestion">Volver a productos</Link>
      </div>
    )
  return (
    <ProductForm
      product={id ? detail.data : undefined}
      token={token!}
      generation={generation}
      options={options.data}
      optionsError={!id ? options.error : null}
      optionsPending={!id && options.isPending}
      retryOptions={() => void options.refetch()}
    />
  )
}

function ProductForm({
  product,
  token,
  generation,
  options,
  optionsError,
  optionsPending,
  retryOptions,
}: {
  product?: ProductDetail
  token: string
  generation: number
  options: ReturnType<typeof useVariantOptions>['data']
  optionsError: unknown
  optionsPending: boolean
  retryOptions: () => void
}) {
  const creating = !product
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const navigate = useNavigate()
  const client = useQueryClient()
  const task = useRequest()
  const imageInput = useRef<HTMLInputElement>(null)
  const [fields, setFields] = useState<ProductFields>(() => ({
    name: product?.name ?? '',
    price: product?.price ?? '',
    is_active: product?.is_active ?? true,
  }))
  const [initialStock, setInitialStock] = useState('0')
  const [color, setColor] = useState('')
  const [size, setSize] = useState('')
  const [imageError, setImageError] = useState<unknown>(null)
  const [validationError, setValidationError] = useState<unknown>(null)
  const [notice, setNotice] = useState('')
  const userId = useSession((state) => state.userId)
  const [initialMutation] = useState(() =>
    userId && product
      ? readProductMutation(userId, product.id)
      : { attempt: null, error: '' },
  )
  const [pendingMutation, setPendingMutation] = useState(
    initialMutation.attempt,
  )
  const recoveryTitle = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (pendingMutation) recoveryTitle.current?.focus()
  }, [pendingMutation])
  const [action, setAction] = useState<'add' | 'reduce'>('add')
  const [quantity, setQuantity] = useState('')
  const [confirmation, setConfirmation] = useState<
    'stock' | 'toggle' | 'delete' | null
  >(null)
  const confirmationTitle = useRef<HTMLHeadingElement>(null)
  const confirmationTrigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (confirmation) {
      confirmationTitle.current?.focus()
    } else {
      confirmationTrigger.current?.focus()
      confirmationTrigger.current = null
    }
  }, [confirmation])
  const [deleteName, setDeleteName] = useState('')
  const fieldErrors =
    task.error instanceof ApiError
      ? normalizeFieldErrors(task.error.details)
      : {}
  const catalogsReady = !!options?.colors.length && !!options?.sizes.length
  const variantsSelected =
    !!options?.colors.some((item) => String(item.id) === color) &&
    !!options?.sizes.some((item) => String(item.id) === size)
  const current = () =>
    mounted.current &&
    useSession.getState().generation === generation &&
    useSession.getState().token === token

  async function refresh(updated?: ProductDetail | null) {
    if (!current()) return
    const key = ['private', 'management', generation, 'product', updated?.id]
    if (updated) {
      await client.cancelQueries({ queryKey: key, exact: true })
      if (!current()) return
      client.setQueryData(key, updated)
    }
    if (!current()) return
    await Promise.all([
      client.invalidateQueries({
        queryKey:
          updated === null
            ? ['private', 'management', generation, 'products']
            : ['private', 'management', generation],
      }),
      client.invalidateQueries({ queryKey: ['catalog'] }),
      client.invalidateQueries({ queryKey: ['product'] }),
    ])
  }
  async function refreshAfterMutation(productId: number) {
    // A replay returns the original snapshot, which may be older than the product.
    await refresh()
    if (!current()) return
    const latest = client.getQueryData<ProductDetail>([
      'private',
      'management',
      generation,
      'product',
      productId,
    ])
    if (latest)
      setFields((previous) => ({ ...previous, is_active: latest.is_active }))
  }
  function positiveInteger(value: string, minimum: number) {
    if (
      !/^\d+$/.test(value) ||
      !Number.isSafeInteger(Number(value)) ||
      Number(value) < minimum ||
      Number(value) > 2147483647
    )
      throw new Error(
        minimum
          ? 'Ingresá una cantidad entera mayor a cero.'
          : 'El stock inicial debe ser un entero no negativo.',
      )
    return Number(value)
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (
      task.blocked ||
      pendingMutation ||
      !current() ||
      imageError ||
      (creating && (!catalogsReady || !variantsSelected))
    )
      return
    setValidationError(null)
    setNotice('')
    const values = { ...fields, price: fields.price.trim().replace(',', '.') }
    const result = await task.run((signal) => {
      if (product)
        return updateManagementProduct(token, product.id, values, signal)
      return createManagementProduct(
        token,
        {
          ...values,
          stock: positiveInteger(initialStock, 0),
          color: Number(color),
          size: Number(size),
        },
        signal,
      )
    })
    if (!current() || !result.ok) return
    if (imageInput.current) imageInput.current.value = ''
    setFields({
      name: result.data.name,
      price: result.data.price,
      is_active: result.data.is_active,
    })
    setNotice(
      creating
        ? 'Producto creado.'
        : 'Cambios guardados. Las relaciones se conservaron.',
    )
    await refresh(result.data)
    if (creating && current())
      navigate(`/gestion/productos/${result.data.id}`, { replace: true })
  }
  async function runProductMutation(recovery?: ProductMutationAttempt) {
    if (
      !product ||
      !userId ||
      initialMutation.error ||
      task.blocked ||
      !current()
    )
      return

    const productId = product.id
    setValidationError(null)
    setNotice('')
    const result = await task.run(async (signal) => {
      const attempt: ProductMutationAttempt =
        recovery ??
        (confirmation === 'toggle'
          ? { kind: 'toggle', key: crypto.randomUUID() }
          : {
              kind: 'stock',
              key: crypto.randomUUID(),
              action,
              quantity: positiveInteger(quantity, 1),
            })
      if (
        !recovery &&
        attempt.kind === 'stock' &&
        attempt.action === 'reduce' &&
        attempt.quantity > product.stock
      )
        throw new Error('No podés retirar más unidades que el stock actual.')

      if (!recovery) {
        writeProductMutation(userId, productId, attempt)
        setPendingMutation(attempt)
      }

      let message: string
      try {
        if (attempt.kind === 'toggle') {
          await toggleManagementProduct(token, productId, signal, attempt.key)
          message = 'Cambio de estado confirmado.'
        } else {
          const updated = await adjustManagementStock(
            token,
            productId,
            attempt.action,
            attempt.quantity,
            signal,
            attempt.key,
          )
          message = `Ajuste confirmado. Stock al aplicar la operación: ${updated.previous_stock} → ${updated.current_stock}.`
        }
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 409 ||
            (!recovery &&
              [400, 403, 404, 405, 422, 429].includes(error.status)))
        ) {
          if (error.status === 409) await refreshAfterMutation(productId)
          writeProductMutation(userId, productId, null)
          if (current()) {
            setPendingMutation(null)
            if (error.status === 409) {
              setConfirmation(null)
              setQuantity('')
              setValidationError(
                new Error(
                  'La clave de esta operación ya se usó con otros datos. Revisá el estado y el stock actuales antes de confirmar una operación nueva.',
                ),
              )
            }
          }
        }
        throw error
      }
      writeProductMutation(userId, productId, null)
      await refreshAfterMutation(productId)
      return message
    })
    if (!current()) return
    if (result.ok) {
      setPendingMutation(null)
      setConfirmation(null)
      setQuantity('')
      setNotice(result.data)
    }
  }

  async function confirmAction() {
    if (
      !product ||
      !confirmation ||
      task.blocked ||
      pendingMutation ||
      !current()
    )
      return
    if (confirmation !== 'delete') {
      await runProductMutation()
      return
    }
    setNotice('')
    setValidationError(null)
    const result = await task.run(async (signal) => {
      if (deleteName !== product.name)
        throw new Error(
          'Escribí el nombre exacto del producto para eliminarlo.',
        )
      await deleteManagementProduct(token, product.id, signal)
    })
    if (!current() || !result.ok) return
    setConfirmation(null)
    // The deleted detail will return 404. Refresh the lists while leaving it.
    void refresh(null)
    navigate('/gestion', { replace: true })
  }
  function reviewAction(
    selected: NonNullable<typeof confirmation>,
    trigger: HTMLButtonElement | null,
  ) {
    confirmationTrigger.current = trigger
    task.clearError()
    setConfirmation(selected)
  }

  function dismissConfirmation() {
    task.clearError()
    setConfirmation(null)
  }

  function reviewStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!product || task.blocked || pendingMutation) return
    try {
      const amount = positiveInteger(quantity, 1)
      if (action === 'reduce' && amount > product.stock)
        throw new Error('No podés retirar más unidades que el stock actual.')
      setValidationError(null)
      reviewAction(
        'stock',
        event.currentTarget.querySelector<HTMLButtonElement>(
          'button[type="submit"]',
        ),
      )
    } catch (error) {
      setValidationError(error)
    }
  }
  return (
    <div className="management-page">
      <Link to="/gestion" className="management-back">
        Volver a productos
      </Link>
      <div className="management-title-row">
        <div>
          <h2>{creating ? 'Nuevo producto' : product.name}</h2>
          <p>
            {creating
              ? 'Definí la variante y sus existencias iniciales.'
              : 'Editá los datos de venta. Ajustá las existencias por separado.'}
          </p>
        </div>
        {product && (
          <span
            className={`management-badge ${product.is_active ? '' : 'management-badge-muted'}`}
          >
            {product.is_active ? 'Activo' : 'Inactivo'}
          </span>
        )}
      </div>
      {notice && (
        <p className="management-success" role="status">
          {notice}
        </p>
      )}
      <ManagementRequestError error={validationError} />
      {!confirmation && !pendingMutation && (
        <ManagementRequestError error={task.error} />
      )}
      {initialMutation.error && (
        <p className="management-notice" role="alert">
          {initialMutation.error}
        </p>
      )}
      {pendingMutation && (
        <section
          className="management-panel management-confirmation"
          aria-labelledby="pending-product-operation"
        >
          <h3 id="pending-product-operation" ref={recoveryTitle} tabIndex={-1}>
            Operación guardada
          </h3>
          <p>
            {pendingMutation.kind === 'stock'
              ? `${pendingMutation.action === 'add' ? 'Agregar' : 'Retirar'} ${pendingMutation.quantity} unidades.`
              : 'Cambiar el estado del producto.'}
          </p>
          <p>
            {task.busy
              ? 'Consultando el resultado de la operación…'
              : 'Confirmá la recuperación para enviar la misma clave y los mismos datos.'}
          </p>
          <p>
            El stock y el estado corresponden a la última consulta del producto.
          </p>
          <ManagementRequestError error={task.error} />
          <button
            className="management-button management-primary"
            type="button"
            disabled={task.blocked}
            onClick={() => void runProductMutation(pendingMutation)}
          >
            Recuperar la misma operación
          </button>
        </section>
      )}
      <div className="management-editor-grid" inert={!!pendingMutation}>
        <div className="management-editor-main">
          <form
            className="management-panel management-form"
            onSubmit={(event) => void save(event)}
            aria-label={creating ? 'Crear producto' : 'Editar producto'}
          >
            <h3>Datos del producto</h3>
            <fieldset disabled={task.blocked || confirmation !== null}>
              <Field
                id="product-name"
                label="Nombre"
                value={fields.name}
                required
                minLength={2}
                maxLength={100}
                error={fieldErrors.name}
                onChange={(event) =>
                  setFields({ ...fields, name: event.target.value })
                }
              />
              <Field
                id="product-price"
                label="Precio (ARS)"
                inputMode="decimal"
                value={fields.price}
                required
                maxLength={11}
                pattern="[0-9]+([.,][0-9]{1,2})?"
                hint="Hasta dos decimales. Mayor a cero si está activo."
                error={fieldErrors.price}
                onChange={(event) =>
                  setFields({ ...fields, price: event.target.value })
                }
              />
              <label className="management-check">
                <input
                  type="checkbox"
                  checked={fields.is_active}
                  onChange={(event) =>
                    setFields({ ...fields, is_active: event.target.checked })
                  }
                />
                Activo para la venta
              </label>
              {creating ? (
                <>
                  <Field
                    id="product-initial-stock"
                    label="Stock inicial"
                    type="number"
                    min={0}
                    max={2147483647}
                    step={1}
                    value={initialStock}
                    required
                    error={fieldErrors.stock}
                    onChange={(event) => setInitialStock(event.target.value)}
                  />
                  {optionsPending && (
                    <p role="status">Cargando talles y colores…</p>
                  )}
                  {optionsError instanceof Error && (
                    <div className="management-notice" role="alert">
                      <p>{optionsError.message}</p>
                      <p>
                        Se requieren GET /api/color/ y GET /api/size/, paginados
                        con opciones reales. El alta está deshabilitada hasta
                        contar con ambos catálogos.
                      </p>
                      <button
                        type="button"
                        className="management-button"
                        onClick={retryOptions}
                      >
                        Reintentar catálogos
                      </button>
                    </div>
                  )}
                  {!optionsPending && !optionsError && !catalogsReady && (
                    <p className="management-notice" role="status">
                      Los catálogos no tienen colores o talles disponibles. No
                      se puede crear una variante sin opciones reales.
                    </p>
                  )}
                  <label>
                    Color
                    <select
                      required
                      disabled={!catalogsReady}
                      value={color}
                      onChange={(event) => setColor(event.target.value)}
                    >
                      <option value="">Elegí un color</option>
                      {options?.colors.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Talle
                    <select
                      required
                      disabled={!catalogsReady}
                      value={size}
                      onChange={(event) => setSize(event.target.value)}
                    >
                      <option value="">Elegí un talle</option>
                      {options?.sizes.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="management-note">
                    El producto se crea sin categorías ni proveedores; ambas
                    relaciones son opcionales y se pueden asignar después desde
                    el editor.
                  </p>
                </>
              ) : (
                <div className="management-relations">
                  <h4>Variante y relaciones actuales</h4>
                  <dl>
                    <div>
                      <dt>Color</dt>
                      <dd>{product.color.title}</dd>
                    </div>
                    <div>
                      <dt>Talle</dt>
                      <dd>{product.size.title}</dd>
                    </div>
                    <div>
                      <dt>Categorías</dt>
                      <dd>
                        {product.categories.join(', ') || 'Sin categorías'}
                      </dd>
                    </div>
                    <div>
                      <dt>Proveedores</dt>
                      <dd>
                        {product.suppliers.join(', ') || 'Sin proveedores'}
                      </dd>
                    </div>
                  </dl>
                  <p className="management-note">
                    Los datos de venta conservan estas relaciones. Usá el
                    formulario de categorías y proveedores para cambiarlas por
                    sus IDs.
                  </p>
                </div>
              )}
              <div className="management-image-field">
                <label htmlFor="product-image">Imagen</label>
                {product?.img &&
                  fields.img !== null &&
                  !(fields.img instanceof File) && (
                    <img
                      className="management-image-preview"
                      src={product.img}
                      alt={`Imagen actual de ${product.name}`}
                    />
                  )}
                <input
                  id="product-image"
                  ref={imageInput}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  aria-describedby="product-image-hint"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    try {
                      validateProductImage(file)
                      setImageError(null)
                      setFields({ ...fields, img: file })
                    } catch (error) {
                      setImageError(error)
                      event.target.value = ''
                    }
                  }}
                />
                <p id="product-image-hint" className="management-note">
                  JPEG, PNG, GIF o WebP, hasta 5 MiB. El servidor valida el
                  contenido, las dimensiones (4096 px / 16 MP) y rechaza
                  imágenes animadas.
                </p>
                {fields.img instanceof File && (
                  <p>Archivo elegido: {fields.img.name}</p>
                )}
                {fields.img === null && <p>La imagen se quitará al guardar.</p>}
                <ManagementRequestError error={imageError} />
                {(product?.img || fields.img !== undefined || !!imageError) && (
                  <div className="management-actions">
                    <button
                      type="button"
                      className="management-button"
                      onClick={() => {
                        setFields({ ...fields, img: null })
                        if (imageInput.current) imageInput.current.value = ''
                        setImageError(null)
                      }}
                    >
                      Quitar imagen
                    </button>
                    <button
                      type="button"
                      className="management-button"
                      onClick={() => {
                        setFields({ ...fields, img: undefined })
                        if (imageInput.current) imageInput.current.value = ''
                        setImageError(null)
                      }}
                    >
                      Conservar imagen original
                    </button>
                  </div>
                )}
              </div>
              <button
                type="submit"
                className="management-button management-primary"
                disabled={
                  task.blocked ||
                  !!imageError ||
                  (creating && (!catalogsReady || !variantsSelected))
                }
              >
                {task.busy && !confirmation
                  ? 'Guardando…'
                  : creating
                    ? 'Crear producto'
                    : 'Guardar cambios'}
              </button>
            </fieldset>
          </form>
          {product && (
            <ProductRelationsEditor
              key={`${generation}:${product.id}`}
              product={product}
              token={token}
              generation={generation}
              onSaved={refresh}
            />
          )}
        </div>
        {product && (
          <aside className="management-editor-side">
            <section className="management-panel">
              <h3>Existencias</h3>
              <p className="management-stock-number">
                {product.stock}
                <span>unidades actuales</span>
              </p>
              <p className="management-note">
                Guardar los datos del producto nunca cambia su stock.
              </p>
              <form
                className="management-form"
                onSubmit={reviewStock}
                aria-label="Ajustar stock"
              >
                <fieldset
                  disabled={
                    task.blocked ||
                    confirmation !== null ||
                    !userId ||
                    !!initialMutation.error
                  }
                >
                  <label>
                    Movimiento
                    <select
                      value={action}
                      onChange={(event) =>
                        setAction(event.target.value as 'add' | 'reduce')
                      }
                    >
                      <option value="add">Agregar unidades</option>
                      <option value="reduce">Retirar unidades</option>
                    </select>
                  </label>
                  <Field
                    id="stock-quantity"
                    label="Cantidad"
                    type="number"
                    required
                    min={1}
                    max={
                      action === 'reduce'
                        ? product.stock
                        : 2147483647 - product.stock
                    }
                    step={1}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                  />
                  <button
                    className="management-button"
                    type="submit"
                    disabled={action === 'reduce' && product.stock === 0}
                  >
                    Revisar ajuste
                  </button>
                </fieldset>
              </form>
            </section>
            <section className="management-panel">
              <h3>Estado del producto</h3>
              <p>
                Desactivar conserva el historial y evita nuevas ventas de esta
                variante.
              </p>
              <button
                className="management-button"
                disabled={
                  task.blocked ||
                  confirmation !== null ||
                  !userId ||
                  !!initialMutation.error
                }
                onClick={(event) => reviewAction('toggle', event.currentTarget)}
              >
                {product.is_active ? 'Desactivar producto' : 'Activar producto'}
              </button>
            </section>
            <details className="management-panel management-danger">
              <summary>Eliminación permanente</summary>
              <p>
                Preferí desactivar. El borrado es permanente y puede estar
                bloqueado si hay movimientos de stock o pedidos asociados.
              </p>
              <button
                className="management-button"
                disabled={task.blocked || confirmation !== null}
                onClick={(event) => {
                  setDeleteName('')
                  reviewAction('delete', event.currentTarget)
                }}
              >
                Revisar eliminación
              </button>
            </details>
            {confirmation && !pendingMutation && (
              <section
                className="management-panel management-confirmation"
                role="region"
                aria-label="Confirmar operación"
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && !task.blocked) {
                    event.preventDefault()
                    dismissConfirmation()
                  }
                }}
              >
                <h3 ref={confirmationTitle} tabIndex={-1}>
                  {confirmation === 'stock'
                    ? 'Confirmar ajuste de stock'
                    : confirmation === 'toggle'
                      ? 'Confirmar cambio de estado'
                      : 'Confirmar eliminación'}
                </h3>
                <p>
                  {confirmation === 'stock'
                    ? `${action === 'add' ? 'Agregar' : 'Retirar'} ${quantity} unidades de ${product.name}.`
                    : confirmation === 'toggle'
                      ? `${product.is_active ? 'Desactivar' : 'Activar'} ${product.name}.`
                      : 'Esta operación elimina el producto de forma permanente.'}
                </p>
                {confirmation === 'delete' && (
                  <Field
                    id="delete-product-name"
                    label={`Escribí ${product.name} para confirmar`}
                    value={deleteName}
                    autoComplete="off"
                    disabled={task.blocked}
                    onChange={(event) => setDeleteName(event.target.value)}
                  />
                )}
                {confirmation === 'delete' &&
                task.error instanceof ApiError &&
                task.error.status === 409 ? (
                  <p className="management-notice" role="alert">
                    El producto tiene referencias protegidas. Desactivalo para
                    conservar su historial.
                  </p>
                ) : (
                  <ManagementRequestError error={task.error} />
                )}
                <div className="management-actions">
                  <button
                    className="management-button management-primary"
                    disabled={
                      task.blocked ||
                      (confirmation === 'delete' && deleteName !== product.name)
                    }
                    onClick={() => void confirmAction()}
                  >
                    {task.busy ? 'Procesando…' : 'Confirmar'}
                  </button>
                  <button
                    className="management-button"
                    disabled={task.blocked}
                    onClick={dismissConfirmation}
                  >
                    Cancelar
                  </button>
                </div>
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
