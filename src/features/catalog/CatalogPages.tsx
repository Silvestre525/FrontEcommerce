import { useCallback, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { DEMO_MODE, getCatalog, getCategories } from '../../lib/catalog'
import { ProductImage } from '../../components/ProductImage'
import { ErrorState, LoadingProducts } from '../../components/Feedback'
import { ProductCard } from './ProductCard'

const fashionImage =
  'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1400&q=85'
const shoeImage =
  'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=600&q=85'

export function HomePage() {
  const query = useQuery({
    queryKey: ['catalog', { ordering: '-creation_date', page: 1 }],
    queryFn: ({ signal }) =>
      getCatalog({ ordering: '-creation_date', page: 1 }, signal),
  })
  return (
    <>
      <section className="hero container" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="hero-intro">
            <span className="small-cross" aria-hidden="true">
              ✳
            </span>{' '}
            Tu estilo no sigue un guion.
          </div>
          <h1 id="hero-title">
            Salí.
            <br />
            Combiná.
            <br />
            Sé vos.
          </h1>
          <p>
            Prendas que van con vos.
            <br />
            Zapatillas que te llevan a donde querés.
          </p>
          <Link className="button button-blue" to="/catalogo">
            Encontrá tu próxima combinación{' '}
            <ArrowUpRight size={20} aria-hidden="true" />
          </Link>
          <a className="hero-scroll" href="#seleccion">
            <ArrowDown size={17} aria-hidden="true" /> Explorá a tu ritmo
          </a>
        </div>
        <div className="hero-art">
          <div className="hero-fashion">
            <ProductImage
              src={fashionImage}
              alt="Fotografía editorial de referencia: moda y estilo urbano"
              eager
            />
            <span className="editorial-credit">
              Vestir es una forma de ser.
            </span>
          </div>
          <div className="hero-shoe">
            <ProductImage
              src={shoeImage}
              alt="Fotografía editorial de referencia: zapatillas urbanas"
              eager
            />
            <Link to="/catalogo?search=zapatillas">
              Un buen punto de partida{' '}
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <span className="hero-art-label">Ropa & zapatillas</span>
        </div>
      </section>
      <div className="statement-strip">
        <span>Tu día. Tu ritmo. Tu estilo.</span>
        <span className="strip-symbol" aria-hidden="true">
          ✳
        </span>
        <span>Combinaciones sin manual.</span>
        <span className="strip-symbol" aria-hidden="true">
          ✳
        </span>
        <span>Tu día. Tu ritmo. Tu estilo.</span>
      </div>
      <section
        className="container selection-section"
        id="seleccion"
        aria-labelledby="selection-title"
      >
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              El próximo favorito está por acá
            </span>
            <h2 id="selection-title">Para salir de lo de siempre.</h2>
          </div>
          <Link className="text-link" to="/catalogo">
            Ver catálogo completo <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
        {query.isPending ? (
          <LoadingProducts />
        ) : query.isError ? (
          <ErrorState
            key={query.errorUpdatedAt}
            error={query.error}
            retry={() => void query.refetch()}
          />
        ) : query.data.results.length ? (
          <div className="product-grid">
            {query.data.results.slice(0, 4).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="feedback">
            <h3>Estamos preparando el catálogo.</h3>
            <p>Los productos aparecerán acá cuando estén disponibles.</p>
          </div>
        )}
      </section>
      <section
        className="container style-section"
        aria-labelledby="style-title"
      >
        <div className="style-copy">
          <span className="style-mark" aria-hidden="true">
            a.
          </span>
          <h2 id="style-title">
            No hay una sola
            <br />
            forma de llevarlo.
          </h2>
          <p>
            Un básico con tus zapatillas favoritas. Una prenda que cambia todo.
            Encontrá lo que va con vos y hacelo tuyo.
          </p>
          <Link className="button button-dark" to="/catalogo">
            Explorá tu estilo <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className="style-photo">
          <ProductImage
            src="https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1000&q=85"
            alt="Fotografía editorial de referencia: combinación de prendas y accesorios"
          />
          <span>Una prenda. Mil maneras.</span>
        </div>
      </section>
    </>
  )
}

function SearchBox({
  search,
  onSearch,
}: {
  search: string
  onSearch: (value: string) => void
}) {
  const [draft, setDraft] = useState({ source: search, value: search })
  if (draft.source !== search) setDraft({ source: search, value: search })
  const value = draft.value
  const setValue = (value: string) => setDraft({ source: search, value })
  useEffect(() => {
    if (value === search) return
    const timer = window.setTimeout(() => onSearch(value.trim()), 450)
    return () => window.clearTimeout(timer)
  }, [value, search, onSearch])
  return (
    <form
      className="search-box"
      onSubmit={(event) => {
        event.preventDefault()
        onSearch(value.trim())
      }}
      role="search"
    >
      <Search size={19} aria-hidden="true" />
      <label className="sr-only" htmlFor="buscar">
        Buscar prendas, colores o talles
      </label>
      <input
        id="buscar"
        type="search"
        placeholder="Buscá tu próximo favorito"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        autoComplete="off"
      />
      {value && (
        <button
          type="button"
          className="icon-button"
          aria-label="Limpiar búsqueda"
          onClick={() => {
            setValue('')
            onSearch('')
          }}
        >
          <X size={16} />
        </button>
      )}
    </form>
  )
}

export function CatalogPage() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const search = params.get('search') || ''
  const category = params.get('categories') || ''
  const ordering = ['name', 'price', '-price', '-creation_date'].includes(
    params.get('ordering') || '',
  )
    ? params.get('ordering')!
    : 'name'
  const rawPage = Number(params.get('page') || 1)
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const filters = { search, category, ordering, page }
  const query = useQuery({
    queryKey: ['catalog', filters],
    queryFn: ({ signal }) => getCatalog(filters, signal),
  })
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: ({ signal }) => getCategories(signal),
    staleTime: 600_000,
  })
  const changeFilter = useCallback(
    (key: string, value: string) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          if (value) next.set(key, value)
          else next.delete(key)
          if (key !== 'page') next.delete('page')
          return next
        },
        { replace: key === 'search' },
      )
    },
    [setParams],
  )
  const onSearch = useCallback(
    (value: string) => changeFilter('search', value),
    [changeFilter],
  )
  useEffect(() => {
    if (location.hash === '#buscar') document.getElementById('buscar')?.focus()
  }, [location.hash])
  return (
    <section className="container catalog-page" aria-labelledby="catalog-title">
      <div className="breadcrumb">
        <Link to="/">Inicio</Link>
        <span>/</span>
        <span>Catálogo</span>
      </div>
      <div className="catalog-heading">
        <div>
          <h1 id="catalog-title">Encontrá lo que va con vos.</h1>
          <p>Ropa, zapatillas y accesorios. El resto lo ponés vos.</p>
        </div>
        <span className="catalog-mode">
          {DEMO_MODE ? 'Selección de ejemplo' : 'Catálogo disponible'}
        </span>
      </div>
      <div className="catalog-controls">
        <SearchBox search={search} onSearch={onSearch} />
        <div className="sort-control">
          <SlidersHorizontal size={17} aria-hidden="true" />
          <label htmlFor="ordering">Ordenar</label>
          <select
            id="ordering"
            value={ordering}
            onChange={(event) => changeFilter('ordering', event.target.value)}
          >
            <option value="name">Nombre</option>
            <option value="-creation_date">Más recientes</option>
            <option value="price">Menor precio</option>
            <option value="-price">Mayor precio</option>
          </select>
        </div>
      </div>
      <div className="category-filter" aria-label="Filtrar por categoría">
        <button
          className={!category ? 'filter-chip selected' : 'filter-chip'}
          aria-pressed={!category}
          onClick={() => changeFilter('categories', '')}
        >
          Todo
        </button>
        {categories.data?.map((item) => (
          <button
            key={item.id}
            className={
              category === String(item.id)
                ? 'filter-chip selected'
                : 'filter-chip'
            }
            aria-pressed={category === String(item.id)}
            onClick={() => changeFilter('categories', String(item.id))}
          >
            {item.name}
          </button>
        ))}
        {category &&
          !categories.data?.some((item) => String(item.id) === category) && (
            <button
              className="filter-chip selected"
              onClick={() => changeFilter('categories', '')}
            >
              Quitar categoría <X size={14} />
            </button>
          )}
      </div>
      {categories.isError && (
        <p className="inline-notice" role="status">
          No pudimos cargar las categorías. La búsqueda sigue disponible.{' '}
          <button
            className="text-link"
            onClick={() => void categories.refetch()}
          >
            Reintentar categorías
          </button>
        </p>
      )}
      <div className="catalog-results" aria-live="polite">
        {query.data && (
          <span>
            {query.data.count}{' '}
            {query.data.count === 1 ? 'artículo' : 'artículos'}
            {search && <> para «{search}»</>}
          </span>
        )}
        {(search || category) && (
          <Link className="text-link" to="/catalogo">
            Limpiar filtros <X size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      {query.isPending ? (
        <LoadingProducts />
      ) : query.isError ? (
        <ErrorState
          key={query.errorUpdatedAt}
          error={query.error}
          retry={() => void query.refetch()}
        />
      ) : query.data.results.length ? (
        <>
          <div className="product-grid">
            {query.data.results.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          <nav className="pagination" aria-label="Páginas del catálogo">
            <button
              className="button button-outline"
              disabled={!query.data.previous}
              onClick={() => changeFilter('page', String(page - 1))}
            >
              Anterior
            </button>
            <span aria-current="page">
              Página {page} de {Math.max(1, Math.ceil(query.data.count / 12))}
            </span>
            <button
              className="button button-outline"
              disabled={!query.data.next}
              onClick={() => changeFilter('page', String(page + 1))}
            >
              Siguiente <ArrowRight size={16} aria-hidden="true" />
            </button>
          </nav>
        </>
      ) : (
        <div className="feedback">
          <Search size={30} aria-hidden="true" />
          <h2>No encontramos esa combinación.</h2>
          <p>Probá con otro nombre, color o talle, o quitá los filtros.</p>
          <Link className="button button-dark" to="/catalogo">
            Ver todos los artículos
          </Link>
        </div>
      )}
    </section>
  )
}
