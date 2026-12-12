import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatPrice, type Product } from '../../lib/catalog'
import { ProductImage } from '../../components/ProductImage'

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="product-card">
      <Link
        className="product-photo"
        to={`/producto/${product.id}`}
        aria-label={`Ver ${product.name}, ${product.color_name}, talle ${product.size_name}`}
      >
        <ProductImage
          key={product.img}
          src={product.img}
          alt={`${product.name}, ${product.color_name}`}
        />
        <span className="product-photo-action" aria-hidden="true">
          <ArrowUpRight size={21} />
        </span>
      </Link>
      <div className="product-meta">
        <span>{product.categories.join(', ') || 'Indumentaria'}</span>
        <span>Talle {product.size_name || 'sin especificar'}</span>
      </div>
      <div className="product-title">
        <h3>
          <Link to={`/producto/${product.id}`}>{product.name}</Link>
        </h3>
        <span className="price">{formatPrice(product.price)}</span>
      </div>
      <p className="product-color">
        {product.color_name || 'Color sin especificar'}
      </p>
    </article>
  )
}
