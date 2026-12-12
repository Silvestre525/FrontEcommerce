import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Check, Minus, Plus, ShoppingBag } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { DEMO_MODE, formatPrice, getProduct } from '../../lib/catalog'
import { useCart } from '../cart/store'
import { ProductImage } from '../../components/ProductImage'
import { ErrorState } from '../../components/Feedback'

function ProductDetail({ id }: { id: number }) {
  const query = useQuery({
    queryKey: ['product', id],
    queryFn: ({ signal }) => getProduct(id, signal),
  })
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const add = useCart((state) => state.add)
  if (query.isPending)
    return (
      <div className="detail-loading" role="status">
        Cargando artículo…
      </div>
    )
  if (query.isError)
    return (
      <ErrorState
        key={query.errorUpdatedAt}
        error={query.error}
        retry={() => void query.refetch()}
      />
    )
  const product = query.data
  return (
    <div className="product-detail">
      <div className="detail-photo">
        <ProductImage
          key={product.img}
          src={product.img}
          alt={`${product.name}, ${product.color_name}`}
          eager
        />
      </div>
      <div className="detail-info">
        <p className="detail-category">{product.categories.join(', ')}</p>
        <h1>{product.name}</h1>
        <p className="detail-price">
          {formatPrice(product.price)} <span>ARS</span>
        </p>
        <p className="detail-availability">
          <span
            className={
              product.stock_available
                ? 'availability-dot'
                : 'availability-dot unavailable'
            }
          />
          {product.stock_available
            ? 'Disponible para agregar a tu bolsa'
            : 'No disponible'}
        </p>
        <dl className="variant-info">
          <div>
            <dt>Color</dt>
            <dd>{product.color_name || 'Sin especificar'}</dd>
          </div>
          <div>
            <dt>Talle</dt>
            <dd>{product.size_name || 'Sin especificar'}</dd>
          </div>
        </dl>
        <p className="variant-note">
          Este artículo corresponde al talle y color indicados.
        </p>
        <div className="purchase-controls">
          <label htmlFor="quantity">Cantidad</label>
          <div className="quantity-control">
            <button
              type="button"
              aria-label="Reducir cantidad"
              disabled={quantity <= 1}
              onClick={() => {
                setQuantity(quantity - 1)
                setAdded(false)
              }}
            >
              <Minus size={16} />
            </button>
            <input
              id="quantity"
              aria-label="Cantidad"
              type="number"
              min={1}
              max={10000}
              step={1}
              value={quantity}
              onChange={(event) => {
                const n = Number(event.target.value)
                if (Number.isSafeInteger(n) && n >= 1 && n <= 10000) {
                  setQuantity(n)
                  setAdded(false)
                }
              }}
            />
            <button
              type="button"
              aria-label="Aumentar cantidad"
              disabled={quantity >= 10000}
              onClick={() => {
                setQuantity(quantity + 1)
                setAdded(false)
              }}
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
        <button
          className="button button-blue add-to-cart"
          disabled={!product.stock_available}
          onClick={() => {
            add(product, quantity)
            setAdded(true)
          }}
        >
          {added ? (
            <Check size={19} aria-hidden="true" />
          ) : (
            <ShoppingBag size={19} aria-hidden="true" />
          )}
          {added ? 'Agregado a tu bolsa' : 'Agregar a mi bolsa'}
        </button>
        <div aria-live="polite">
          {added && (
            <p className="added-message">
              Listo, ya está en tu bolsa.{' '}
              <Link className="text-link" to="/bolsa">
                Ver mi bolsa <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </p>
          )}
        </div>
        <div className="detail-disclosure">
          <p>
            Agregar a la bolsa no reserva stock. El precio y la disponibilidad
            se validarán al confirmar el pedido.
          </p>
          {DEMO_MODE && (
            <p>
              Artículo e imagen de ejemplo. No es una oferta comercial real.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export function ProductPage() {
  const { id = '' } = useParams()
  return (
    <section className="container detail-page">
      <div className="breadcrumb">
        <Link to="/">Inicio</Link>
        <span>/</span>
        <Link to="/catalogo">Catálogo</Link>
        <span>/</span>
        <span>Detalle</span>
      </div>
      <ProductDetail key={id} id={Number(id)} />
    </section>
  )
}
