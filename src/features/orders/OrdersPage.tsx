import { Link, useSearchParams } from 'react-router-dom'
import {
  ORDER_LABELS,
  formatOrderDate,
  type OrderStatus,
} from '../../lib/order-api'
import { formatPrice } from '../../lib/money'
import { useSession } from '../auth/session'
import { RequestError } from '../auth/FormParts'
import { OrderStatusBadge, ReservationNote } from './OrderParts'
import { useOrders } from './queries'
import '../../styles/orders.css'

export function OrdersPage({
  administrative = false,
}: {
  administrative?: boolean
}) {
  const [params, setParams] = useSearchParams()
  const token = useSession((state) => state.token)
  const rawPage = params.get('page') ?? '1'
  const parsedPage = /^\d+$/.test(rawPage) ? Number(rawPage) : 1
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1
  const rawStatus = params.get('status') ?? ''
  const status = Object.hasOwn(ORDER_LABELS, rawStatus) ? rawStatus : ''
  const query = useOrders(administrative, page, status)
  const base = administrative ? '/gestion/pedidos' : '/pedidos'
  function change(nextPage: number, nextStatus = status) {
    const next = new URLSearchParams(params)
    next.set('page', String(nextPage))
    if (nextStatus) next.set('status', nextStatus)
    else next.delete('status')
    setParams(next)
  }

  return (
    <section className="container orders-page" aria-labelledby="orders-title">
      <header className="orders-heading">
        <div>
          <h1 id="orders-title">
            {administrative ? 'Pedidos' : 'Mis pedidos'}
          </h1>
          <p>
            {administrative
              ? 'Revisá cada compra y registrá sus próximos pasos.'
              : 'Tus compras, desde la reserva hasta la entrega.'}
          </p>
        </div>
        <Link
          className="text-link"
          to={administrative ? '/gestion' : '/catalogo'}
        >
          {administrative ? 'Volver a gestión' : 'Seguir explorando'}
        </Link>
      </header>
      {!token ? (
        <p className="order-notice" role="status">
          Iniciá sesión para consultar pedidos.
        </p>
      ) : (
        <>
          <div className="orders-toolbar">
            <label htmlFor="order-status-filter">Estado del pedido</label>
            <select
              id="order-status-filter"
              value={status}
              onChange={(event) => change(1, event.target.value)}
            >
              <option value="">Todos los estados</option>
              {(Object.keys(ORDER_LABELS) as OrderStatus[]).map((value) => (
                <option key={value} value={value}>
                  {ORDER_LABELS[value]}
                </option>
              ))}
            </select>
            {query.data && (
              <p>
                {query.data.count}{' '}
                {query.data.count === 1 ? 'pedido' : 'pedidos'}
              </p>
            )}
          </div>
          {query.isPending ? (
            <p role="status" className="order-notice">
              Cargando pedidos…
            </p>
          ) : query.isError ? (
            <div className="order-notice">
              <RequestError error={query.error} />
              <button
                className="button button-outline"
                type="button"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                Volver a cargar pedidos
              </button>
            </div>
          ) : (
            query.data && (
              <>
                {query.data.results.length === 0 ? (
                  <div className="order-notice">
                    <h2>
                      {status
                        ? 'No hay pedidos con este estado.'
                        : 'Todavía no hay pedidos.'}
                    </h2>
                    <p>
                      {status
                        ? 'Elegí otro estado para ver más resultados.'
                        : 'Cuando se registre una compra, aparecerá acá.'}
                    </p>
                    {status && (
                      <button
                        type="button"
                        className="button button-outline"
                        onClick={() => change(1, '')}
                      >
                        Ver todos los pedidos
                      </button>
                    )}
                  </div>
                ) : (
                  <ul className="orders-list">
                    {query.data.results.map((order) => (
                      <li key={order.id} className="orders-list-item">
                        <div>
                          <Link
                            className="order-number"
                            to={`${base}/${order.id}`}
                          >
                            Pedido #{order.id}
                          </Link>
                          <p className="order-note">
                            <time dateTime={order.creation_date}>
                              {formatOrderDate(order.creation_date)}
                            </time>
                          </p>
                          {administrative && (
                            <p className="order-note">
                              Cliente #{order.person}
                            </p>
                          )}
                          <ReservationNote order={order} />
                          {order.legacy_incomplete && (
                            <p className="order-note">
                              Pedido histórico · Solo lectura
                            </p>
                          )}
                        </div>
                        <OrderStatusBadge status={order.status} />
                        <strong className="order-total">
                          {formatPrice(order.total)} <span>ARS</span>
                        </strong>
                        <Link
                          className="text-link"
                          to={`${base}/${order.id}`}
                          aria-label={`Ver detalle del pedido ${order.id}`}
                        >
                          Ver detalle
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <nav
                  className="orders-pagination"
                  aria-label="Paginación de pedidos"
                >
                  <button
                    className="button button-outline"
                    type="button"
                    disabled={
                      page <= 1 || !query.data.previous || query.isFetching
                    }
                    onClick={() => change(page - 1)}
                  >
                    Anterior
                  </button>
                  <span aria-current="page">Página {page}</span>
                  <button
                    className="button button-outline"
                    type="button"
                    disabled={!query.data.next || query.isFetching}
                    onClick={() => change(page + 1)}
                  >
                    Siguiente
                  </button>
                </nav>
              </>
            )
          )}
        </>
      )}
    </section>
  )
}
