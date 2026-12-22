import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ApiError } from '../../lib/catalog'
import {
  cancelOrder,
  recordPayment,
  transitionOrder,
  type OrderDetail,
} from '../../lib/order-api'
import { formatPrice } from '../../lib/money'
import { Field, RequestError } from '../auth/FormParts'
import { useSession } from '../auth/session'
import {
  applyFieldErrors,
  useRequest,
  useServerErrorFocus,
} from '../auth/useRequest'
import { useReservationExpired } from './useReservationExpired'
import { isCurrentSession, useOrderRefresh } from './queries'

type Action = 'cancel' | 'payment' | 'transition'
interface ActionFields {
  reason: string
  reference: string
  verified: boolean
}

export function OrderActions({
  order,
  administrative,
  refreshing,
}: {
  order: OrderDetail
  administrative: boolean
  refreshing: boolean
}) {
  const { token, generation } = useSession()
  const request = useRequest()
  const refresh = useOrderRefresh()
  const expired = useReservationExpired(order.expires_at)
  const [action, setAction] = useState<Action | null>(null)
  const [success, setSuccess] = useState('')
  const actionsTitle = useRef<HTMLHeadingElement>(null)
  const confirmationTitle = useRef<HTMLLegendElement>(null)
  const confirmationTrigger = useRef<HTMLButtonElement | null>(null)
  const schema = z
    .object({
      reason: z.string().max(500, 'Usá hasta 500 caracteres.'),
      reference: z.string(),
      verified: z.boolean(),
    })
    .superRefine((values, ctx) => {
      if (action !== 'payment') return
      if (!/^[A-Za-z0-9_.:/-]{1,128}$/.test(values.reference))
        ctx.addIssue({
          code: 'custom',
          path: ['reference'],
          message: 'Usá entre 1 y 128 letras, números o los símbolos _ . : / -',
        })
      if (!values.verified)
        ctx.addIssue({
          code: 'custom',
          path: ['verified'],
          message:
            'Confirmá la verificación manual del pago antes de registrarlo.',
        })
    })
  const form = useForm<ActionFields>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '', reference: '', verified: false },
  })
  useServerErrorFocus(
    form.formState.errors,
    form.formState.isSubmitting,
    form.setFocus,
  )
  const writable = !!token && !order.legacy_incomplete
  const canCancel = writable && order.status === 'PENDING'
  const canOfferPayment = canCancel && administrative && !order.payment
  const canPay = canOfferPayment && !expired && !order.inventory_released_at
  const nextStatus =
    order.status === 'PAID'
      ? 'SHIPPED'
      : order.status === 'SHIPPED'
        ? 'DELIVERED'
        : null
  const canTransition = writable && administrative && nextStatus !== null
  const active =
    action === 'cancel'
      ? canCancel
      : action === 'payment'
        ? canPay
        : action === 'transition'
          ? canTransition
          : false
  const blocked = request.blocked || refreshing || form.formState.isSubmitting
  const conflict =
    request.error instanceof ApiError && request.error.status === 409

  useEffect(() => {
    if (active) confirmationTitle.current?.focus()
  }, [action, active])

  function select(value: Action, trigger: HTMLButtonElement) {
    confirmationTrigger.current = trigger
    setAction(value)
    setSuccess('')
    form.reset()
  }
  function dismiss() {
    confirmationTrigger.current?.focus()
    setAction(null)
    form.reset()
  }
  async function submit(values: ActionFields) {
    if (
      !token ||
      !active ||
      request.blocked ||
      refreshing ||
      !isCurrentSession(token, generation)
    )
      return
    const currentToken = token
    const currentGeneration = generation
    const selected = action
    let requestSignal: AbortSignal | undefined
    const result = await request.run((signal) => {
      requestSignal = signal
      if (selected === 'payment') {
        // Check again at submission time: the reservation may expire while the form is open.
        if (order.expires_at && Date.parse(order.expires_at) <= Date.now())
          throw new ApiError(
            'La reserva venció. Actualizá el pedido antes de continuar.',
            409,
          )
        return recordPayment(
          currentToken,
          order.id,
          {
            reference: values.reference,
            amount: order.total,
            currency: 'ARS',
          },
          signal,
        )
      }
      if (selected === 'transition' && nextStatus)
        return transitionOrder(
          currentToken,
          order.id,
          { status: nextStatus, reason: values.reason },
          signal,
        )
      return cancelOrder(currentToken, order.id, values.reason, signal)
    })
    if (
      !requestSignal ||
      requestSignal.aborted ||
      !isCurrentSession(currentToken, currentGeneration)
    )
      return
    if (result.ok) {
      actionsTitle.current?.focus()
      setAction(null)
      form.reset()
      setSuccess(
        selected === 'payment'
          ? 'Pago registrado. Consultá la confirmación del servidor en el resumen.'
          : selected === 'cancel'
            ? 'Solicitud de cancelación procesada. El resumen muestra el estado recibido.'
            : 'Estado actualizado.',
      )
      refresh(currentToken, currentGeneration, result.data)
    } else {
      applyFieldErrors(result.error, form.setError, {
        reason: 'reason',
        reference: 'reference',
      })
      if (result.error instanceof ApiError && result.error.status === 409)
        refresh(currentToken, currentGeneration)
    }
  }

  return (
    <section
      className="order-actions order-section"
      aria-labelledby="order-actions-title"
    >
      <h2 id="order-actions-title" ref={actionsTitle} tabIndex={-1}>
        {administrative ? 'Gestionar pedido' : 'Opciones del pedido'}
      </h2>
      {success && (
        <p className="order-notice" role="status">
          {success}
        </p>
      )}
      {conflict ? (
        <div className="order-notice order-warning" role="alert">
          El pedido cambió o la reserva ya no admite esta acción. Estamos
          consultando su estado. Revisá el resumen actualizado antes de volver a
          confirmar.
        </div>
      ) : (
        <RequestError error={request.error} />
      )}
      {order.legacy_incomplete ? (
        <p>Este pedido histórico es de solo lectura.</p>
      ) : (
        <>
          <div className="order-action-buttons">
            {canOfferPayment && (
              <button
                type="button"
                className="button button-blue"
                disabled={blocked || !canPay}
                onClick={(event) => select('payment', event.currentTarget)}
              >
                Registrar pago manual
              </button>
            )}
            {canTransition && (
              <button
                type="button"
                className="button button-blue"
                disabled={blocked}
                onClick={(event) => select('transition', event.currentTarget)}
              >
                {nextStatus === 'SHIPPED'
                  ? 'Registrar envío'
                  : 'Registrar entrega'}
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                className="button button-outline"
                disabled={blocked}
                onClick={(event) => select('cancel', event.currentTarget)}
              >
                Cancelar pedido
              </button>
            )}
          </div>
          {administrative && order.status === 'PENDING' && expired && (
            <p className="order-note">
              No se puede registrar un pago: el plazo de reserva venció.
              Actualizá el estado del pedido.
            </p>
          )}
          {!canCancel && !canTransition && (
            <p className="order-note">
              No hay acciones disponibles para este estado.
            </p>
          )}
          {action && active && (
            <form
              className="order-action-form"
              onSubmit={(event) => void form.handleSubmit(submit)(event)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && !blocked) {
                  event.preventDefault()
                  dismiss()
                }
              }}
              noValidate
            >
              <fieldset disabled={blocked}>
                <legend ref={confirmationTitle} tabIndex={-1}>
                  {action === 'payment'
                    ? 'Confirmar pago verificado'
                    : action === 'cancel'
                      ? 'Confirmar cancelación'
                      : nextStatus === 'SHIPPED'
                        ? 'Confirmar envío'
                        : 'Confirmar entrega'}
                </legend>
                {action === 'payment' ? (
                  <>
                    <p>
                      Registrá únicamente un pago ya verificado por fuera de
                      esta tienda. Este formulario no cobra dinero ni solicita
                      datos bancarios o tarjetas.
                    </p>
                    <Field
                      id="order-payment-amount"
                      label="Importe total (ARS)"
                      value={order.total}
                      readOnly
                      hint={`Se registrará exactamente ${formatPrice(order.total)} ARS.`}
                    />
                    <Field
                      id="order-payment-reference"
                      label="Referencia del pago"
                      maxLength={128}
                      autoComplete="off"
                      {...form.register('reference')}
                      error={form.formState.errors.reference?.message}
                    />
                    <div className="order-check">
                      <input
                        id="order-payment-verified"
                        type="checkbox"
                        {...form.register('verified')}
                        aria-invalid={!!form.formState.errors.verified}
                        aria-describedby={
                          form.formState.errors.verified
                            ? 'order-payment-verified-error'
                            : undefined
                        }
                      />
                      <label htmlFor="order-payment-verified">
                        Verifiqué manualmente la recepción del importe total y
                        la referencia.
                      </label>
                    </div>
                    {form.formState.errors.verified && (
                      <p
                        className="field-error"
                        id="order-payment-verified-error"
                      >
                        {form.formState.errors.verified.message}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p>
                      {action === 'cancel'
                        ? 'Esta acción solicita cancelar el pedido y liberar su reserva. No se puede deshacer desde esta pantalla.'
                        : 'Confirmá este paso solo cuando efectivamente se haya realizado.'}
                    </p>
                    <Field
                      id="order-action-reason"
                      label="Motivo (opcional)"
                      maxLength={500}
                      {...form.register('reason')}
                      error={form.formState.errors.reason?.message}
                      hint="Hasta 500 caracteres. No incluyas datos sensibles."
                    />
                  </>
                )}
                <div className="order-action-buttons">
                  <button className="button button-blue" type="submit">
                    {request.busy
                      ? 'Procesando…'
                      : action === 'payment'
                        ? 'Confirmar registro de pago'
                        : action === 'cancel'
                          ? 'Confirmar cancelación'
                          : nextStatus === 'SHIPPED'
                            ? 'Confirmar envío'
                            : 'Confirmar entrega'}
                  </button>
                  <button
                    className="button button-outline"
                    type="button"
                    onClick={dismiss}
                  >
                    Volver sin cambios
                  </button>
                </div>
              </fieldset>
            </form>
          )}
        </>
      )}
    </section>
  )
}
