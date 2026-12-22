import { useEffect, useState } from 'react'
import { AlertCircle, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiError, DEMO_MODE } from '../lib/catalog'

export function ErrorState({
  error,
  retry,
}: {
  error: Error
  retry: () => void
}) {
  const status = error instanceof ApiError ? error.status : undefined
  const delay =
    error instanceof ApiError && error.retryAfterMs ? error.retryAfterMs : 0
  const [ready, setReady] = useState(delay === 0)
  useEffect(() => {
    if (!delay) return
    const timer = window.setTimeout(() => setReady(true), delay)
    return () => window.clearTimeout(timer)
  }, [delay])
  const missing = status === 404 || status === 400
  const restricted = status === 401 || status === 403
  const messages = {
    0: 'No pudimos conectarnos al catálogo. Revisá la conexión y volvé a intentar.',
    401: 'El servidor pidió autenticación para esta consulta del catálogo.',
    403: 'El servidor no permite consultar estos productos.',
    409: 'El catálogo cambió durante la consulta. Volvé a cargarlo.',
    429: ready
      ? 'Se alcanzó el límite de consultas. Ya podés volver a intentar.'
      : 'Se alcanzó el límite de consultas. Esperá el plazo indicado por el servidor.',
    503: 'El servicio de catálogo está temporalmente indisponible. Volvé a intentar más tarde.',
  } as Partial<Record<number, string>>
  return (
    <div className="feedback" role="alert">
      <AlertCircle size={32} aria-hidden="true" />
      <h2>
        {missing
          ? 'No encontramos lo que buscás'
          : 'El catálogo no está disponible'}
      </h2>
      <p>
        {missing
          ? 'Probá con otra búsqueda o volvé al catálogo.'
          : ((status === undefined ? undefined : messages[status]) ??
            'No pudimos cargar los productos. Volvé a intentar.')}
      </p>
      <div className="feedback-actions">
        {!missing && !restricted && (
          <button
            className="button button-outline"
            onClick={retry}
            disabled={!ready}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Volver a intentar
          </button>
        )}
        <Link className="text-link" to="/catalogo">
          Ver todo el catálogo
        </Link>
      </div>
      {import.meta.env.DEV && !DEMO_MODE && status === 0 && (
        <p className="technical-note">
          Entorno local: comprobá que Django esté disponible en el destino del
          proxy. Para explorar sin API, iniciá el frontend con{' '}
          <code>npm run dev:demo</code>.
        </p>
      )}
    </div>
  )
}

export function LoadingProducts() {
  return (
    <div role="status" aria-label="Cargando productos">
      <span className="sr-only">Cargando productos…</span>
      <div className="product-grid" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div className="product-skeleton" key={i}>
            <div />
            <span />
            <span />
          </div>
        ))}
      </div>
    </div>
  )
}
