import { useReservationExpired } from './useReservationExpired'
import {
  formatOrderDate,
  ORDER_LABELS,
  type OrderSummary,
  type OrderStatus,
} from '../../lib/order-api'

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`order-status order-status-${status.toLowerCase()}`}>
      {ORDER_LABELS[status]}
    </span>
  )
}

export function ReservationNote({ order }: { order: OrderSummary }) {
  const expired = useReservationExpired(order.expires_at)
  if (!order.expires_at || order.status !== 'PENDING') return null
  return (
    <p className={expired ? 'order-note order-warning' : 'order-note'}>
      {expired ? 'El plazo de reserva venció el ' : 'Reserva hasta el '}
      <time dateTime={order.expires_at}>
        {formatOrderDate(order.expires_at)}
      </time>
      .
      {expired &&
        ' El vencimiento no confirma la cancelación; consultá el estado actualizado del pedido.'}
    </p>
  )
}
