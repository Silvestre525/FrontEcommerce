import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  ApiError,
  formatPrice,
  getProduct,
  priceToCents,
} from '../../lib/catalog'
import {
  ORDER_LABELS,
  formatOrderDate,
  type CheckoutPayload,
} from '../../lib/order-api'
import { ProductImage } from '../../components/ProductImage'
import { Field, RequestError } from '../auth/FormParts'
import { useSession } from '../auth/session'
import { useRequest, useServerErrorFocus } from '../auth/useRequest'
import { useCart, subtotalCents } from '../cart/store'
import {
  prepareAttempt,
  startAnotherAttempt,
  submitAttempt,
  useCheckoutAttempts,
} from './attempts'
import { shippingSchema, type ShippingValues } from './schemas'

function useRetryReady(timestamp: number | undefined) {
  const [ready, setReady] = useState(
    () => !timestamp || timestamp <= Date.now(),
  )
  useEffect(() => {
    if (!timestamp) return
    const deadline = timestamp
    let timer: number
    function checkDeadline() {
      const remaining = deadline - Date.now()
      if (remaining > 0)
        timer = window.setTimeout(
          checkDeadline,
          Math.min(remaining, 2147483647),
        )
      else setReady(true)
    }
    timer = window.setTimeout(
      checkDeadline,
      Math.min(Math.max(0, deadline - Date.now()), 2147483647),
    )
    return () => window.clearTimeout(timer)
  }, [timestamp])
  return ready
}
function AttemptPanel({ userId }: { userId: number }) {
  const { token, generation } = useSession()
  const { attempts, storageError } = useCheckoutAttempts()
  const attempt = attempts[String(userId)]
  const ready = useRetryReady(attempt?.retryAt)
  const task = useRequest()
  const client = useQueryClient()
  if (!attempt) return null
  const confirmed = attempt.status === 'confirmed' && attempt.confirmation
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['private'] })
    void client.invalidateQueries({ queryKey: ['catalog'] })
    void client.invalidateQueries({ queryKey: ['product'] })
  }
  return (
    <div className="checkout-attempt">
      <div className="checkout-attempt-icon">
        {confirmed ? (
          <CheckCircle2 size={32} aria-hidden="true" />
        ) : (
          <ShieldCheck size={32} aria-hidden="true" />
        )}
      </div>
      <h1>
        {confirmed
          ? `Pedido #${confirmed.id} confirmado.`
          : attempt.status === 'sending'
            ? 'Estamos confirmando tu pedido.'
            : attempt.status === 'rejected'
              ? 'Revisemos tu compra.'
              : 'Recuperemos el mismo intento.'}
      </h1>
      {confirmed ? (
        <>
          <p>
            La confirmación fue recibida del servidor. Este pedido no implica
            que el pago esté realizado.
          </p>
          <dl className="checkout-confirmation">
            <div>
              <dt>Total</dt>
              <dd>{formatPrice(confirmed.total)} ARS</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>{ORDER_LABELS[confirmed.status]}</dd>
            </div>
            <div>
              <dt>Reserva hasta</dt>
              <dd>{formatOrderDate(confirmed.expires_at)}</dd>
            </div>
          </dl>
          <Link className="button button-blue" to={`/pedidos/${confirmed.id}`}>
            Ver mi pedido <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <p className="field-hint">
            Sólo retiramos de tu bolsa los artículos que no cambiaste durante la
            confirmación. Revisá cualquier selección que haya quedado.
          </p>
        </>
      ) : (
        <>
          <p role="status">
            {attempt.error ||
              'Podés permanecer acá o navegar por la tienda. No vuelvas a iniciar otra compra: el intento queda guardado en esta pestaña.'}
          </p>
          {!ready && (
            <p className="checkout-safety-note" role="status">
              Esperá el plazo indicado por el servidor antes de continuar.
            </p>
          )}
          <ul className="checkout-frozen-lines">
            {attempt.cart.map((line) => (
              <li key={line.product.id}>
                {line.quantity} × {line.product.name}
              </li>
            ))}
          </ul>
          {attempt.status !== 'rejected' && (
            <button
              className="button button-blue"
              type="button"
              disabled={
                attempt.status === 'sending' || task.blocked || !ready || !token
              }
              onClick={() =>
                void task.run(() =>
                  submitAttempt(token!, userId, generation, refresh),
                )
              }
            >
              <RefreshCw size={17} aria-hidden="true" />
              {attempt.status === 'sending'
                ? 'Confirmación en curso…'
                : 'Recuperar el mismo pedido'}
            </button>
          )}
          <p className="checkout-safety-note">
            Reintentar usa la misma clave y los mismos artículos y dirección. No
            consulta disponibilidad antes de recuperar: el inventario puede
            estar reservado por este mismo pedido.
          </p>
          <Link className="text-link" to="/pedidos">
            Consultar mis pedidos
          </Link>
        </>
      )}
      {['confirmed', 'rejected'].includes(attempt.status) && (
        <button
          className="button button-outline"
          type="button"
          disabled={task.blocked || !ready || !!storageError}
          onClick={() => void task.run(async () => startAnotherAttempt(userId))}
        >
          {confirmed ? 'Preparar otra compra' : 'Volver a revisar la bolsa'}
        </button>
      )}
      <RequestError error={task.error} />
      {storageError && (
        <p className="form-message" role="alert">
          {storageError}
        </p>
      )}
    </div>
  )
}

export function CheckoutPage() {
  const { token, userId, generation } = useSession()
  const items = useCart((state) => state.items)
  const { attempts, storageError } = useCheckoutAttempts()
  const attempt = userId ? attempts[String(userId)] : undefined
  const [shipping, setShipping] = useState(false)
  const [approvedPrice, setApprovedPrice] = useState('')
  const task = useRequest()
  const client = useQueryClient()
  const form = useForm<ShippingValues>({
    resolver: zodResolver(shippingSchema),
    defaultValues: {
      recipient: '',
      line1: '',
      line2: '',
      city: '',
      province: '',
      postal_code: '',
      country: 'AR',
    },
  })
  useServerErrorFocus(
    form.formState.errors,
    form.formState.isSubmitting || task.busy,
    form.setFocus,
  )
  const review = useQuery({
    queryKey: [
      'private',
      'checkout-review',
      generation,
      items
        .map(
          (item) => `${item.product.id}:${item.quantity}:${item.product.price}`,
        )
        .join('|'),
    ],
    queryFn: ({ signal }) =>
      Promise.all(
        items.map(async (item) => {
          try {
            return {
              previous: item.product,
              product: await getProduct(item.product.id, signal),
              quantity: item.quantity,
            }
          } catch (error) {
            if (error instanceof ApiError && error.status === 404)
              return {
                previous: item.product,
                product: null,
                quantity: item.quantity,
              }
            throw error
          }
        }),
      ),
    enabled:
      !!token &&
      !!userId &&
      !attempt &&
      items.length > 0 &&
      items.length <= 100,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  if (!userId)
    return (
      <section className="container checkout-page">
        <h1>Ingresá nuevamente.</h1>
        <p>
          Necesitamos confirmar la identidad de tu cuenta antes de preparar el
          pedido.
        </p>
        <Link className="text-link" to="/cuenta">
          Ir a mi cuenta
        </Link>
      </section>
    )
  if (attempt)
    return (
      <section className="container checkout-page">
        <AttemptPanel
          key={`${attempt.key}:${attempt.retryAt || 0}`}
          userId={userId}
        />
      </section>
    )
  if (storageError)
    return (
      <section className="container checkout-page">
        <h1>Revisemos tu intento anterior.</h1>
        <p className="form-message" role="alert">
          {storageError}
        </p>
        <Link className="button button-blue" to="/pedidos">
          Consultar mis pedidos
        </Link>
      </section>
    )
  if (!items.length)
    return (
      <section className="container checkout-page">
        <h1>Tu bolsa todavía está vacía.</h1>
        <p>Agregá un artículo antes de confirmar un pedido.</p>
        <Link className="button button-blue" to="/catalogo">
          Explorar catálogo
        </Link>
      </section>
    )
  const rows = review.data || []
  const available =
    rows.length === items.length &&
    rows.every((row) => row.product?.stock_available)
  const priceChanged = rows.some(
    (row) =>
      row.product &&
      priceToCents(row.product.price) !== priceToCents(row.previous.price),
  )
  const priceFingerprint = rows
    .map((row) => `${row.product?.id}:${row.product?.price}`)
    .join('|')
  const approved = !priceChanged || approvedPrice === priceFingerprint
  const reviewedCart = rows.flatMap((row) =>
    row.product ? [{ product: row.product, quantity: row.quantity }] : [],
  )
  const cents = available ? subtotalCents(reviewedCart) : subtotalCents(items)
  const total = `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
  const canConfirm =
    available &&
    approved &&
    review.isSuccess &&
    !review.isFetching &&
    items.length <= 100 &&
    !task.blocked &&
    !form.formState.isSubmitting
  async function submit(address?: ShippingValues) {
    if (!token || !userId || !canConfirm) return
    const current = useSession.getState()
    if (current.generation !== generation) return
    const payload: CheckoutPayload = {
      items: reviewedCart.map((item) => ({
        product: item.product.id,
        quantity: item.quantity,
      })),
      ...(address ? { shipping_address: address } : {}),
    }
    await task.run(async () => {
      prepareAttempt(userId, payload, items)
      await submitAttempt(token, userId, generation, () => {
        void client.invalidateQueries({ queryKey: ['private'] })
        void client.invalidateQueries({ queryKey: ['catalog'] })
        void client.invalidateQueries({ queryKey: ['product'] })
      })
    })
  }
  return (
    <section className="container checkout-page">
      <div className="breadcrumb">
        <Link to="/bolsa">Mi bolsa</Link>
        <span>/</span>
        <span>Confirmar pedido</span>
      </div>
      <header className="checkout-heading">
        <h1>Un paso más para hacerlo tuyo.</h1>
        <p>
          Confirmá el pedido y revisá la reserva. Todavía no estás realizando un
          pago.
        </p>
      </header>
      <div className="checkout-layout">
        <div>
          <section className="checkout-section">
            <h2>Dirección de envío</h2>
            <p>
              Agregar una dirección es opcional. No calcula envío ni confirma
              cobertura logística.
            </p>
            <label className="checkout-check">
              <input
                type="checkbox"
                checked={shipping}
                onChange={(event) => setShipping(event.target.checked)}
                disabled={task.busy}
              />
              Quiero agregar una dirección al pedido
            </label>
            {shipping && (
              <form
                id="checkout-address"
                className="account-form"
                noValidate
                onSubmit={form.handleSubmit((values) => submit(values))}
              >
                <fieldset disabled={task.busy}>
                  <Field
                    id="shipping-recipient"
                    label="Destinatario"
                    autoComplete="shipping name"
                    maxLength={200}
                    error={form.formState.errors.recipient?.message}
                    {...form.register('recipient')}
                  />
                  <Field
                    id="shipping-line1"
                    label="Calle y altura"
                    autoComplete="shipping address-line1"
                    maxLength={200}
                    error={form.formState.errors.line1?.message}
                    {...form.register('line1')}
                  />
                  <Field
                    id="shipping-line2"
                    label="Piso, departamento u otra referencia (opcional)"
                    autoComplete="shipping address-line2"
                    maxLength={200}
                    error={form.formState.errors.line2?.message}
                    {...form.register('line2')}
                  />
                  <div className="form-row">
                    <Field
                      id="shipping-city"
                      label="Ciudad"
                      autoComplete="shipping address-level2"
                      maxLength={100}
                      error={form.formState.errors.city?.message}
                      {...form.register('city')}
                    />
                    <Field
                      id="shipping-province"
                      label="Provincia"
                      autoComplete="shipping address-level1"
                      maxLength={100}
                      error={form.formState.errors.province?.message}
                      {...form.register('province')}
                    />
                  </div>
                  <div className="form-row">
                    <Field
                      id="shipping-postal"
                      label="Código postal"
                      autoComplete="shipping postal-code"
                      maxLength={20}
                      error={form.formState.errors.postal_code?.message}
                      {...form.register('postal_code')}
                    />
                    <Field
                      id="shipping-country"
                      label="Código de país"
                      autoComplete="shipping country"
                      maxLength={2}
                      hint="Dos letras, por ejemplo AR."
                      error={form.formState.errors.country?.message}
                      {...form.register('country')}
                    />
                  </div>
                </fieldset>
              </form>
            )}
            <p className="checkout-safety-note">
              El intento y la dirección que elijas se guardan sólo en esta
              pestaña (sessionStorage), sin credenciales, para recuperar una
              confirmación interrumpida. La bolsa no guarda tu dirección.
            </p>
          </section>
          <section className="checkout-section">
            <h2>Disponibilidad y precios</h2>
            {items.length > 100 && (
              <p className="form-message" role="alert">
                El pedido admite hasta 100 artículos diferentes. Reducí tu bolsa
                antes de continuar.
              </p>
            )}
            {review.isPending && items.length <= 100 && (
              <p role="status">Consultando los artículos…</p>
            )}
            <RequestError error={review.error} />
            <button
              className="text-link"
              type="button"
              disabled={review.isFetching || task.busy || items.length > 100}
              onClick={() => void review.refetch()}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Actualizar disponibilidad
            </button>
            {rows.map((row) => (
              <div className="checkout-review-line" key={row.previous.id}>
                <div className="checkout-thumb">
                  <ProductImage
                    src={row.product?.img || row.previous.img}
                    alt={row.previous.name}
                  />
                </div>
                <div>
                  <h3>{row.previous.name}</h3>
                  <p>
                    {row.quantity} ×{' '}
                    {formatPrice(row.product?.price || row.previous.price)}
                  </p>
                  {!row.product?.stock_available && (
                    <p className="field-error">
                      Este artículo no está disponible. Revisá tu bolsa.
                    </p>
                  )}
                  {row.product && row.product.price !== row.previous.price && (
                    <p className="field-hint">
                      Precio anterior: {formatPrice(row.previous.price)}
                    </p>
                  )}
                </div>
              </div>
            ))}
            {priceChanged && (
              <label className="checkout-check">
                <input
                  type="checkbox"
                  checked={approvedPrice === priceFingerprint}
                  onChange={(event) =>
                    setApprovedPrice(
                      event.target.checked ? priceFingerprint : '',
                    )
                  }
                />
                Revisé y acepto los precios actuales que se muestran.
              </label>
            )}
            <Link className="text-link" to="/bolsa">
              Volver a editar mi bolsa
            </Link>
          </section>
        </div>
        <aside className="checkout-summary">
          <h2>Tu pedido</h2>
          <div className="summary-line">
            <span>Artículos</span>
            <strong>
              {items.reduce((sum, item) => sum + item.quantity, 0)}
            </strong>
          </div>
          <div className="summary-total">
            <span>Total orientativo</span>
            <strong>{formatPrice(total)}</strong>
          </div>
          <p>
            Precios en ARS. El total definitivo y el stock los valida el
            servidor al confirmar. No se ha calculado envío.
          </p>
          <RequestError error={task.error} />
          <button
            className="button button-blue form-submit"
            type={shipping ? 'submit' : 'button'}
            form={shipping ? 'checkout-address' : undefined}
            disabled={!canConfirm}
            onClick={shipping ? undefined : () => void submit()}
          >
            Confirmar pedido <ArrowRight size={18} aria-hidden="true" />
          </button>
          <p className="checkout-safety-note">
            Confirmar reserva inventario por el plazo que indique el pedido. El
            pago se concilia manualmente; no se solicitan tarjetas ni datos
            bancarios.
          </p>
        </aside>
      </div>
    </section>
  )
}
