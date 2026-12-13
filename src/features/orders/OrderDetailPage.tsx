import { Link, useParams } from 'react-router-dom'
import {
  formatOrderDate,
  ORDER_LABELS,
  type OrderDetail,
} from '../../lib/order-api'
import { formatPrice } from '../../lib/money'
import { RequestError } from '../auth/FormParts'
import { useSession } from '../auth/session'
import { OrderActions } from './OrderActions'
import { OrderStatusBadge, ReservationNote } from './OrderParts'
import { useOrder } from './queries'
import '../../styles/orders.css'

function OrderContents({
  order,
  administrative,
  refreshing,
}: {
  order: OrderDetail
  administrative: boolean
  refreshing: boolean
}) {
  const generation = useSession((state) => state.generation)
  const customer = order.customer_snapshot
  const address = order.shipping_address
  return (
    <>
      <header className="orders-heading">
        <div>
          <h1>Pedido #{order.id}</h1>
          <p>
            Creado el{' '}
            <time dateTime={order.creation_date}>
              {formatOrderDate(order.creation_date)}
            </time>
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </header>
      {order.legacy_incomplete && (
        <div className="order-notice order-warning" role="note">
          <h2>Pedido histórico · Solo lectura</h2>
          <p>
            Este pedido tiene información incompleta. Los datos no registrados
            se muestran como tales; no se reemplazan con datos actuales del
            catálogo o de la cuenta.
          </p>
        </div>
      )}
      <ReservationNote order={order} />
      <div className="order-detail-layout">
        <div>
          <section
            className="order-section"
            aria-labelledby="order-items-title"
          >
            <h2 id="order-items-title">Lo que compraste</h2>
            <p className="order-note">
              Nombres y precios registrados al momento de la compra.
            </p>
            {order.details.length ? (
              <div
                className="order-table-wrap"
                role="region"
                aria-label="Artículos del pedido"
                tabIndex={0}
              >
                <table className="order-items-table">
                  <caption className="sr-only">
                    Artículos y precios de compra del pedido {order.id}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Artículo</th>
                      <th scope="col">Cantidad</th>
                      <th scope="col">Precio unitario</th>
                      <th scope="col">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.details.map((line) => (
                      <tr key={line.id}>
                        <th scope="row">
                          {line.product_name ||
                            ('name' in line.product_snapshot
                              ? line.product_snapshot.name
                              : 'Nombre no registrado')}
                          {'id' in line.product_snapshot ? (
                            <span className="order-line-meta">
                              Producto #{line.product_snapshot.id}
                              {line.product_snapshot.color_id !== null &&
                                ` · Color #${line.product_snapshot.color_id}`}
                              {line.product_snapshot.size_id !== null &&
                                ` · Talle #${line.product_snapshot.size_id}`}
                            </span>
                          ) : (
                            <span className="order-line-meta">
                              Sin ficha histórica del producto
                            </span>
                          )}
                        </th>
                        <td>{line.quantity}</td>
                        <td>{formatPrice(line.price_at_purchase)}</td>
                        <td>{formatPrice(line.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="order-notice">
                No hay artículos registrados para este pedido.
              </p>
            )}
            <p className="order-grand-total">
              <span>Total del pedido</span>
              <strong>{formatPrice(order.total)} ARS</strong>
            </p>
          </section>
          <div className="order-address-grid">
            <section
              className="order-section"
              aria-labelledby="order-customer-title"
            >
              <h2 id="order-customer-title">Datos de la compra</h2>
              {'name' in customer ? (
                <dl className="order-data">
                  <div>
                    <dt>Nombre</dt>
                    <dd>
                      {`${customer.name} ${customer.last_name}`.trim() ||
                        'No registrado'}
                    </dd>
                  </div>
                  <div>
                    <dt>Documento</dt>
                    <dd>{customer.dni || 'No registrado'}</dd>
                  </div>
                  <div>
                    <dt>Correo</dt>
                    <dd>{customer.email || 'No registrado'}</dd>
                  </div>
                </dl>
              ) : (
                <p className="order-note">
                  No se registraron datos históricos del comprador.
                </p>
              )}
            </section>
            <section
              className="order-section"
              aria-labelledby="order-address-title"
            >
              <h2 id="order-address-title">Dirección de envío</h2>
              {'recipient' in address ? (
                <address className="order-shipping">
                  <p>{address.recipient}</p>
                  <p>{address.line1}</p>
                  {address.line2 && <p>{address.line2}</p>}
                  <p>
                    {address.city}, {address.province}
                  </p>
                  <p>
                    {address.postal_code} · {address.country}
                  </p>
                </address>
              ) : (
                <p className="order-note">
                  No se registró una dirección de envío.
                </p>
              )}
            </section>
          </div>
          <section
            className="order-section"
            aria-labelledby="order-history-title"
          >
            <h2 id="order-history-title">Historial del pedido</h2>
            {order.events.length ? (
              <ol className="order-events">
                {order.events.map((event, index) => (
                  <li key={`${event.created_at}-${index}`}>
                    <p>
                      <strong>
                        {event.from_status
                          ? `${ORDER_LABELS[event.from_status]} a `
                          : ''}
                        {ORDER_LABELS[event.to_status]}
                      </strong>
                    </p>
                    <time dateTime={event.created_at}>
                      {formatOrderDate(event.created_at)}
                    </time>
                    {event.reason && <p>{event.reason}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="order-note">
                No hay cambios de estado registrados.
              </p>
            )}
            {order.inventory_released_at && (
              <p className="order-note">
                Reserva de inventario liberada el{' '}
                {formatOrderDate(order.inventory_released_at)}.
              </p>
            )}
          </section>
        </div>
        <aside
          className="order-summary"
          aria-label="Pago y opciones del pedido"
        >
          <section
            className="order-section"
            aria-labelledby="order-payment-title"
          >
            <h2 id="order-payment-title">Pago</h2>
            {order.payment ? (
              <>
                <p className="order-payment-confirmed">Pago confirmado</p>
                <dl className="order-data">
                  <div>
                    <dt>Importe confirmado</dt>
                    <dd>
                      {formatPrice(order.payment.amount)}{' '}
                      {order.payment.currency}
                    </dd>
                  </div>
                  <div>
                    <dt>Proveedor</dt>
                    <dd>{order.payment.provider}</dd>
                  </div>
                  <div>
                    <dt>Referencia</dt>
                    <dd>{order.payment.reference}</dd>
                  </div>
                  <div>
                    <dt>Confirmación</dt>
                    <dd>{formatOrderDate(order.payment.confirmed_at)}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <>
                <p className="order-payment-unconfirmed">
                  Sin pago confirmado registrado
                </p>
                <p className="order-note">
                  {order.legacy_incomplete
                    ? 'La información histórica disponible no incluye una confirmación de pago.'
                    : 'Crear o reservar un pedido no confirma un pago. Esta pantalla no procesa cobros.'}
                </p>
              </>
            )}
          </section>
          <OrderActions
            key={`${generation}:${order.id}:${administrative}`}
            order={order}
            administrative={administrative}
            refreshing={refreshing}
          />
        </aside>
      </div>
    </>
  )
}

export function OrderDetailPage({
  administrative = false,
}: {
  administrative?: boolean
}) {
  const { id: rawId } = useParams<{ id: string }>()
  const id = rawId && /^\d+$/.test(rawId) ? Number(rawId) : NaN
  const validId = Number.isSafeInteger(id) && id > 0
  const token = useSession((state) => state.token)
  const query = useOrder(id)
  const base = administrative ? '/gestion/pedidos' : '/pedidos'
  return (
    <section className="container orders-page">
      <nav className="order-back" aria-label="Volver al listado">
        <Link className="text-link" to={base}>
          Volver a {administrative ? 'pedidos' : 'mis pedidos'}
        </Link>
      </nav>
      {!validId ? (
        <div className="order-notice" role="alert">
          <h1>Pedido no válido</h1>
          <p>Volvé al listado y elegí un pedido.</p>
        </div>
      ) : !token ? (
        <p className="order-notice" role="status">
          Iniciá sesión para consultar este pedido.
        </p>
      ) : query.isPending ? (
        <p className="order-notice" role="status">
          Cargando pedido…
        </p>
      ) : (
        <>
          {query.isError && (
            <div className="order-notice">
              <RequestError error={query.error} />
              <button
                className="button button-outline"
                type="button"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                Volver a cargar pedido
              </button>
            </div>
          )}
          {query.data && (
            <OrderContents
              order={query.data}
              administrative={administrative}
              refreshing={query.isFetching || query.isError}
            />
          )}
        </>
      )}
    </section>
  )
}
