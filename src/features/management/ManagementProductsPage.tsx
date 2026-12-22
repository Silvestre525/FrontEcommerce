import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Link,
  useSearchParams,
  type SetURLSearchParams,
} from 'react-router-dom'
import { Package, Plus } from 'lucide-react'
import {
  getManagementCategories,
  listManagementProducts,
  PRODUCT_ORDERINGS,
  type ProductFilters,
  type VariantOption,
} from '../../lib/admin-api'
import { formatPrice } from '../../lib/money'
import { RequestError } from '../auth/FormParts'
import { useSession } from '../auth/session'
import { useProfile } from '../auth/useProfile'
import { useVariantOptions } from './useVariantOptions'

function positive(value: string | null, fallback: number) {
  return value &&
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0
    ? Math.min(Number(value), 2147483647)
    : fallback
}
function SearchFilter({
  search,
  setParams,
}: {
  search: string
  setParams: SetURLSearchParams
}) {
  const [draft, setDraft] = useState({ source: search, value: search })
  // Synchronize browser back/forward without overwriting an in-progress debounce.
  if (draft.source !== search) setDraft({ source: search, value: search })
  useEffect(() => {
    if (draft.value === search) return
    const timer = window.setTimeout(
      () =>
        setParams(
          (previous) => {
            const next = new URLSearchParams(previous)
            if (draft.value.trim()) next.set('search', draft.value.trim())
            else next.delete('search')
            next.delete('page')
            return next
          },
          { replace: true },
        ),
      350,
    )
    return () => window.clearTimeout(timer)
  }, [draft.value, search, setParams])
  return (
    <label className="management-search">
      Buscar productos
      <input
        type="search"
        value={draft.value}
        maxLength={200}
        placeholder="Nombre, color o talle"
        onChange={(event) =>
          setDraft({ source: search, value: event.target.value })
        }
      />
    </label>
  )
}

function VariantFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: VariantOption[] | undefined
  onChange: (value: string) => void
}) {
  return (
    <label>
      {label}
      <select
        value={value}
        disabled={!options?.length}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Sin filtro</option>
        {value && !options?.some(({ id }) => String(id) === value) && (
          <option value={value}>{label} del enlace</option>
        )}
        {options?.map(({ id, title }) => (
          <option key={id} value={id}>
            {title}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ManagementProductsPage() {
  const { token, generation } = useSession()
  const profile = useProfile()
  const allowed = !!token && !!profile.data?.groups.includes('Administrador')
  const [params, setParams] = useSearchParams()
  const active = params.get('is_active')
  const stock = params.get('stock')
  const ordering = params.get('ordering') ?? 'name'
  const filters: ProductFilters = {
    search: params.get('search') ?? '',
    categories: params.get('categories') ?? '',
    color: params.get('color') ?? '',
    size: params.get('size') ?? '',
    is_active: active === 'true' || active === 'false' ? active : undefined,
    stock: stock === 'low' || stock === 'empty' ? stock : 'all',
    ordering: PRODUCT_ORDERINGS.includes(
      ordering as (typeof PRODUCT_ORDERINGS)[number],
    )
      ? ordering
      : 'name',
    page: positive(params.get('page'), 1),
    page_size: Math.min(positive(params.get('page_size'), 12), 100),
  }
  const products = useQuery({
    queryKey: ['private', 'management', generation, 'products', filters],
    queryFn: ({ signal }) => listManagementProducts(token!, filters, signal),
    enabled: allowed,
    retry: false,
    gcTime: 0,
  })
  const categories = useQuery({
    queryKey: ['private', 'management', generation, 'categories'],
    queryFn: ({ signal }) => getManagementCategories(token!, signal),
    enabled: allowed,
    retry: false,
    staleTime: 60_000,
    gcTime: 0,
  })
  const variants = useVariantOptions(token, generation, allowed)
  const colors = variants.data?.colors
  const sizes = variants.data?.sizes
  const clearColor = !!filters.color && !colors?.length
  const clearSize = !!filters.size && !sizes?.length
  function change(key: string, value: string) {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      if (value) next.set(key, value)
      else next.delete(key)
      if (key !== 'page') next.delete('page')
      return next
    })
  }
  const pages = Math.max(
    1,
    Math.ceil((products.data?.count ?? 0) / filters.page_size!),
  )
  return (
    <div className="management-page">
      <div className="management-title-row">
        <div>
          <h2>Productos y stock</h2>
          <p>Consultá existencias y elegí un producto para gestionarlo.</p>
        </div>
        <Link
          to="/gestion/nuevo"
          className="management-button management-primary"
        >
          <Plus size={18} aria-hidden="true" />
          Nuevo producto
        </Link>
      </div>
      <div className="management-filters">
        <SearchFilter search={filters.search!} setParams={setParams} />
        <label>
          Estado
          <select
            value={filters.is_active ?? ''}
            onChange={(event) => change('is_active', event.target.value)}
          >
            <option value="">Todos</option>
            <option value="true">Activos</option>
            <option value="false">Inactivos</option>
          </select>
        </label>
        <label>
          Existencias
          <select
            value={filters.stock}
            onChange={(event) => change('stock', event.target.value)}
          >
            <option value="all">Todo el stock</option>
            <option value="low">Stock bajo (menos de 10)</option>
            <option value="empty">Sin stock</option>
          </select>
        </label>
        <label>
          Categoría
          <select
            disabled={!categories.data}
            value={filters.categories}
            onChange={(event) => change('categories', event.target.value)}
          >
            <option value="">Todas</option>
            {filters.categories &&
              !categories.data?.some(
                (item) => String(item.id) === filters.categories,
              ) && (
                <option value={filters.categories}>Categoría del enlace</option>
              )}
            {categories.data?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <VariantFilter
          label="Color"
          value={filters.color ?? ''}
          options={colors}
          onChange={(value) => change('color', value)}
        />
        <VariantFilter
          label="Talle"
          value={filters.size ?? ''}
          options={sizes}
          onChange={(value) => change('size', value)}
        />
        <label>
          Ordenar
          <select
            value={filters.ordering}
            onChange={(event) => change('ordering', event.target.value)}
          >
            <option value="name">Nombre: A a Z</option>
            <option value="-name">Nombre: Z a A</option>
            <option value="stock">Menor stock</option>
            <option value="-stock">Mayor stock</option>
            <option value="price">Menor precio</option>
            <option value="-price">Mayor precio</option>
            <option value="-creation_date">Más recientes</option>
            <option value="creation_date">Más antiguos</option>
            <option value="-update_date">Última actualización</option>
            <option value="update_date">Actualización más antigua</option>
          </select>
        </label>
        <label>
          Por página
          <select
            value={filters.page_size}
            onChange={(event) => change('page_size', event.target.value)}
          >
            {![12, 24, 48, 100].includes(filters.page_size!) && (
              <option value={filters.page_size}>{filters.page_size}</option>
            )}
            {[12, 24, 48, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>
      {allowed && variants.isPending && (
        <p className="management-note" role="status">
          Cargando opciones de color y talle…
        </p>
      )}
      {variants.isError && (
        <div className="management-notice">
          <p role="alert">
            No pudimos cargar colores y talles. Podés buscarlos por nombre.
          </p>
          <button
            className="management-button"
            disabled={variants.isFetching}
            onClick={() => void variants.refetch()}
          >
            Reintentar colores y talles
          </button>
        </div>
      )}
      {variants.data && (!colors?.length || !sizes?.length) && (
        <p className="management-note">
          Los catálogos vacíos se muestran con el selector deshabilitado.
        </p>
      )}
      {(clearColor || clearSize) && (
        <div
          className="management-actions"
          aria-label="Filtros de variante del enlace"
        >
          {clearColor && (
            <button
              className="management-button"
              onClick={() => change('color', '')}
            >
              Quitar filtro de color
            </button>
          )}
          {clearSize && (
            <button
              className="management-button"
              onClick={() => change('size', '')}
            >
              Quitar filtro de talle
            </button>
          )}
        </div>
      )}
      {categories.isError && (
        <div className="management-notice">
          <RequestError error={categories.error} />
          <button
            className="management-button"
            onClick={() => void categories.refetch()}
          >
            Reintentar categorías
          </button>
        </div>
      )}
      {products.isPending && allowed && (
        <p role="status">Cargando productos…</p>
      )}
      {!allowed && (
        <p role="status">
          Se necesita una sesión de administrador para gestionar productos.
        </p>
      )}
      {products.isError && (
        <div className="management-notice">
          <RequestError error={products.error} />
          <button
            className="management-button"
            onClick={() => void products.refetch()}
          >
            Reintentar listado
          </button>
        </div>
      )}
      {products.data && !products.isError && (
        <>
          <div className="management-results" role="status">
            {products.data.count}{' '}
            {products.data.count === 1 ? 'producto' : 'productos'} con estos
            filtros
          </div>
          {!products.data.results.length ? (
            <div className="management-empty">
              <Package size={32} aria-hidden="true" />
              <h3>No hay productos para mostrar</h3>
              <p>Probá otra búsqueda o limpiá los filtros.</p>
              <button
                className="management-button"
                onClick={() => setParams({})}
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <ul className="management-products">
              {products.data.results.map((product) => (
                <li key={product.id} className="management-product">
                  <div className="management-product-image">
                    {product.img ? (
                      <img src={product.img} alt="" loading="lazy" />
                    ) : (
                      <Package size={32} aria-label="Sin imagen" />
                    )}
                  </div>
                  <div className="management-product-info">
                    <div className="management-title-row">
                      <h3>
                        <Link to={`/gestion/productos/${product.id}`}>
                          {product.name}
                        </Link>
                      </h3>
                      <span
                        className={`management-badge ${product.is_active ? '' : 'management-badge-muted'}`}
                      >
                        {product.is_active ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>
                    <p>
                      {product.color_name} / {product.size_name}
                    </p>
                    <dl className="management-product-facts">
                      <div>
                        <dt>Precio</dt>
                        <dd>{formatPrice(product.price)}</dd>
                      </div>
                      <div>
                        <dt>Stock</dt>
                        <dd>{product.stock} unidades</dd>
                      </div>
                      <div>
                        <dt>Categorías</dt>
                        <dd>{product.total_categories}</dd>
                      </div>
                    </dl>
                    <div className="management-title-row">
                      <span
                        className={`management-stock ${product.stock === 0 || product.is_low_stock ? 'management-stock-warning' : ''}`}
                      >
                        {product.stock === 0
                          ? 'Sin stock'
                          : product.is_low_stock
                            ? 'Stock bajo'
                            : 'Con stock'}
                        {!product.is_available && product.stock > 0
                          ? ' · No disponible para venta'
                          : ''}
                      </span>
                      <Link
                        className="management-edit-link"
                        to={`/gestion/productos/${product.id}`}
                      >
                        Editar y ajustar stock
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <nav
            className="management-pagination"
            aria-label="Páginas de productos"
          >
            <button
              className="management-button"
              disabled={filters.page === 1 || products.isFetching}
              onClick={() => change('page', String(filters.page! - 1))}
            >
              Anterior
            </button>
            <span>
              Página {filters.page} de {pages}
            </span>
            <button
              className="management-button"
              disabled={!products.data.next || products.isFetching}
              onClick={() => change('page', String(filters.page! + 1))}
            >
              Siguiente
            </button>
          </nav>
        </>
      )}
    </div>
  )
}
