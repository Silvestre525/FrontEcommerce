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
  const delay =
    error instanceof ApiError && error.retryAfterMs ? error.retryAfterMs : 0
  const [ready, setReady] = useState(delay === 0)
  useEffect(() => {
    if (!delay) return
    const timer = window.setTimeout(() => setReady(true), delay)
    return () => window.clearTimeout(timer)
  }, [delay])
  const unavailable =
    error instanceof ApiError && (error.status === 404 || error.status === 400)
  return (
    <div className="feedback" role="alert">
      <AlertCircle size={32} aria-hidden="true" />
      <h2>
        {unavailable
          ? 'No encontramos lo que buscás'
          : 'El catálogo no está disponible'}
      </h2>
      <p>
        {unavailable
          ? 'Probá con otra búsqueda o volvé al catálogo.'
          : 'No pudimos cargar los productos. Verificá tu conexión e intentá nuevamente.'}
      </p>
      {error instanceof ApiError && error.status === 429 && (
        <p>
          Se alcanzó el límite de consultas.{' '}
          {ready
            ? 'Ya podés volver a intentar.'
            : 'Esperá el plazo indicado por el servidor antes de reintentar.'}
        </p>
      )}
      <div className="feedback-actions">
        {!unavailable && (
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
      {!DEMO_MODE && !unavailable && (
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
