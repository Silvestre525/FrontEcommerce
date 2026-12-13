import {
  ArrowLeft,
  ArrowUpRight,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { DEMO_MODE, formatPrice, priceToCents } from '../../lib/catalog'
import { ProductImage } from '../../components/ProductImage'
import { subtotalCents, useCart } from './store'
import { useSession } from '../auth/session'

export function CartPage() {
  const { items, remove, setQuantity } = useCart()
  const token = useSession((state) => state.token)
  const count = items.reduce((sum, item) => sum + item.quantity, 0)
  const cents = subtotalCents(items)
  const amount = `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
  return (
    <section className="container cart-page">
      <div className="breadcrumb">
        <Link to="/">Inicio</Link>
        <span>/</span>
        <span>Mi bolsa</span>
      </div>
      <div className="cart-heading">
        <h1>Tu próxima combinación.</h1>
        <p>
          {count
            ? `${count} ${count === 1 ? 'artículo en tu bolsa' : 'artículos en tu bolsa'}`
            : 'Un buen estilo empieza por algo que te gusta.'}
        </p>
      </div>
      {!items.length ? (
        <div className="empty-cart">
          <ShoppingBag size={48} strokeWidth={1.2} aria-hidden="true" />
          <h2>Tu bolsa tiene lugar para algo nuevo.</h2>
          <p>Explorá la selección y agregá tus favoritos.</p>
          <Link className="button button-blue" to="/catalogo">
            Encontrá tu próximo favorito{' '}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-items">
            {items.map(({ product, quantity }) => (
              <article className="cart-item" key={product.id}>
                <Link className="cart-image" to={`/producto/${product.id}`}>
                  <ProductImage
                    key={product.img}
                    src={product.img}
                    alt={product.name}
                  />
                </Link>
                <div className="cart-item-info">
                  <div className="cart-item-title">
                    <h2>
                      <Link to={`/producto/${product.id}`}>{product.name}</Link>
                    </h2>
                    <button
                      className="icon-button"
                      aria-label={`Quitar ${product.name}`}
                      onClick={() => remove(product.id)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                  <p>
                    {product.color_name} · Talle {product.size_name}
                  </p>
                  <span className="price">{formatPrice(product.price)}</span>
                  <div className="cart-item-bottom">
                    <div className="quantity-control">
                      <button
                        aria-label={`Reducir cantidad de ${product.name}`}
                        disabled={quantity <= 1}
                        onClick={() => setQuantity(product.id, quantity - 1)}
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        aria-label={`Cantidad de ${product.name}`}
                        type="number"
                        min={1}
                        max={10000}
                        value={quantity}
                        onChange={(event) => {
                          const n = Number(event.target.value)
                          if (Number.isSafeInteger(n) && n >= 1 && n <= 10000)
                            setQuantity(product.id, n)
                        }}
                      />
                      <button
                        aria-label={`Aumentar cantidad de ${product.name}`}
                        disabled={quantity >= 10000}
                        onClick={() => setQuantity(product.id, quantity + 1)}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <span>
                      {formatPrice(
                        `${Math.floor((priceToCents(product.price) * quantity) / 100)}.${String((priceToCents(product.price) * quantity) % 100).padStart(2, '0')}`,
                      )}
                    </span>
                  </div>
                </div>
              </article>
            ))}
            <Link className="text-link continue-shopping" to="/catalogo">
              <ArrowLeft size={17} aria-hidden="true" />
              Seguir explorando
            </Link>
          </div>
          <aside className="cart-summary" aria-labelledby="summary-title">
            <h2 id="summary-title">Tu selección</h2>
            <div className="summary-line">
              <span>Subtotal ({count})</span>
              <strong>{formatPrice(amount)}</strong>
            </div>
            <p className="summary-currency">
              Precios expresados en pesos argentinos.
            </p>
            <div className="summary-total">
              <span>Subtotal estimado</span>
              <strong>{formatPrice(amount)}</strong>
            </div>
            <div className="checkout-pending">
              <span className="pending-dot" />
              <h3>
                {DEMO_MODE
                  ? 'Estás explorando una demostración'
                  : 'Tu selección está lista para revisar'}
              </h3>
              <p>
                {DEMO_MODE
                  ? 'Tu bolsa de ejemplo se guarda por separado. No se generan pedidos ni cobros.'
                  : 'Revisá disponibilidad, precios y dirección opcional antes de confirmar. El pedido no inicia un cobro.'}
              </p>
            </div>
            {!DEMO_MODE && (
              <Link className="button button-blue form-submit" to="/checkout">
                Continuar con mi pedido{' '}
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            )}
            {!DEMO_MODE && !token && (
              <Link
                className="text-link cart-login-link"
                to="/ingresar?next=%2Fbolsa"
              >
                Ingresar sin perder mi bolsa{' '}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            )}
            <p className="summary-footnote">
              La bolsa no reserva inventario. Precios y disponibilidad sujetos a
              validación al confirmar. No se ha calculado envío.
            </p>
          </aside>
        </div>
      )}
    </section>
  )
}
