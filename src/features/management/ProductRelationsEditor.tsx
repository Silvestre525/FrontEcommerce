import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../lib/catalog'
import {
  getManagementProduct,
  getManagementCategories,
  getManagementSuppliers,
  updateProductRelations,
  type ProductDetail,
  type ProductRelationsFields,
  type RelationOption,
} from '../../lib/admin-api'
import { normalizeFieldErrors } from '../../lib/account-api'
import { RequestError } from '../auth/FormParts'
import { useRequest } from '../auth/useRequest'
import { useSession } from '../auth/session'
import '../../styles/relations.css'

function RelationChoices({
  title,
  singular,
  options,
  selected,
  disabled,
  onChange,
}: {
  title: string
  singular: string
  options: RelationOption[]
  selected: number[]
  disabled: boolean
  onChange: (ids: number[]) => void
}) {
  const known = new Set(options.map((item) => item.id))
  const choices: RelationOption[] = [
    ...options,
    ...selected
      .filter((id) => !known.has(id))
      .map((id) => ({ id, name: 'Referencia no disponible en el listado' })),
  ]
  return (
    <fieldset className="relation-choices" disabled={disabled}>
      <legend>{title}</legend>
      {!choices.length ? (
        <p className="management-note">No hay opciones disponibles.</p>
      ) : (
        <div className="relation-options">
          {choices.map((option) => (
            <label className="relation-choice" key={option.id}>
              <input
                type="checkbox"
                checked={selected.includes(option.id)}
                aria-label={`${singular}: ${option.name} (#${option.id})`}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...selected, option.id]
                      : selected.filter((id) => id !== option.id),
                  )
                }
              />
              <span>
                {option.name}
                <small>
                  #{option.id}
                  {option.is_active === false ? ' · Inactiva' : ''}
                </small>
              </span>
            </label>
          ))}
        </div>
      )}
      <button
        className="management-button"
        type="button"
        disabled={!selected.length || disabled}
        onClick={() => onChange([])}
      >
        {title === 'Proveedores'
          ? 'Quitar todos los proveedores'
          : 'Quitar todas las categorías'}
      </button>
    </fieldset>
  )
}

export function ProductRelationsEditor({
  product,
  token,
  generation,
  onSaved,
}: {
  product: ProductDetail
  token: string
  generation: number
  onSaved: (product: ProductDetail) => Promise<void>
}) {
  const [draft, setDraft] = useState<ProductRelationsFields>({})
  const [notice, setNotice] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const request = useRequest()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const current = () =>
    mounted.current &&
    useSession.getState().generation === generation &&
    useSession.getState().token === token
  const categories = useQuery({
    queryKey: ['private', 'management', generation, 'relation-categories'],
    queryFn: ({ signal }) => getManagementCategories(token, signal),
    staleTime: 60000,
    retry: false,
    gcTime: 0,
  })
  const suppliers = useQuery({
    queryKey: ['private', 'management', generation, 'relation-suppliers'],
    queryFn: ({ signal }) => getManagementSuppliers(token, signal),
    staleTime: 60000,
    retry: false,
    gcTime: 0,
  })
  const categoryIds = draft.categories ?? product.category_ids ?? []
  const supplierIds = draft.suppliers ?? product.supplier_ids ?? []
  const hasCategoryIds = product.category_ids !== undefined
  const hasSupplierIds = product.supplier_ids !== undefined
  const dirty = draft.categories !== undefined || draft.suppliers !== undefined
  const clearing =
    (draft.categories?.length === 0 && !!product.category_ids?.length) ||
    (draft.suppliers?.length === 0 && !!product.supplier_ids?.length)
  const fieldErrors =
    request.error instanceof ApiError
      ? normalizeFieldErrors(request.error.details)
      : {}
  const blocked = request.blocked || uncertain
  function change(key: keyof ProductRelationsFields, ids: number[]) {
    setDraft((previous) => ({ ...previous, [key]: ids }))
    setConfirmClear(false)
    setNotice('')
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!current() || !dirty || blocked || (clearing && !confirmClear)) return
    if (
      draft.categories !== undefined &&
      (!hasCategoryIds || !categories.isSuccess || categories.isFetching)
    )
      return
    if (
      draft.suppliers !== undefined &&
      (!hasSupplierIds || !suppliers.isSuccess || suppliers.isFetching)
    )
      return
    const payload = { ...draft }
    setNotice('')
    const result = await request.run((signal) =>
      updateProductRelations(token, product.id, payload, signal),
    )
    if (!current()) return
    if (result.ok) {
      await onSaved(result.data)
      if (!current()) return
      setDraft({})
      setConfirmClear(false)
      setNotice(
        'Categorías y proveedores guardados. Las relaciones no modificadas se conservaron.',
      )
    } else if (
      result.error instanceof ApiError &&
      (result.error.status === 0 ||
        result.error.status === 408 ||
        result.error.status >= 500 ||
        (result.error.status >= 200 && result.error.status < 300))
    ) {
      setUncertain(true)
    }
  }
  return (
    <section
      className="management-panel relations-panel"
      aria-labelledby="product-relations-title"
    >
      <h3 id="product-relations-title">Categorías y proveedores</h3>
      <p className="management-note">
        Seleccioná por ID real, incluso si hay nombres repetidos. Se guardan por
        separado de la imagen, los datos de venta y el stock.
      </p>
      {(!hasCategoryIds || !hasSupplierIds) && (
        <p className="management-notice" role="status">
          El detalle de la API no incluye todos los IDs de relaciones. No se
          deducen a partir de las etiquetas; actualizá el backend para editar
          las relaciones faltantes.
        </p>
      )}
      {notice && (
        <p className="management-success" role="status">
          {notice}
        </p>
      )}
      <RequestError error={request.error} />
      {uncertain && (
        <div className="management-notice" role="alert">
          <p>
            No pudimos confirmar el resultado. Recargá el producto antes de
            preparar otra selección; no repetiremos la escritura
            automáticamente.
          </p>
          <button
            className="management-button"
            type="button"
            disabled={
              request.busy || categories.isFetching || suppliers.isFetching
            }
            onClick={async () => {
              if (!current()) return
              const result = await request.run((signal) =>
                getManagementProduct(token, product.id, signal),
              )
              if (result.ok && current()) {
                await onSaved(result.data)
                if (current()) {
                  setDraft({})
                  setUncertain(false)
                  setConfirmClear(false)
                }
              }
            }}
          >
            Recargar y descartar la selección local
          </button>
        </div>
      )}
      <form
        className="management-form"
        aria-label="Editar relaciones del producto"
        onSubmit={(event) => void save(event)}
      >
        <RelationChoices
          title="Categorías"
          singular="Categoría"
          options={categories.data || []}
          selected={categoryIds}
          disabled={
            blocked ||
            !hasCategoryIds ||
            !categories.isSuccess ||
            categories.isFetching
          }
          onChange={(ids) => change('categories', ids)}
        />
        {categories.isPending && <p role="status">Cargando categorías…</p>}
        {categories.isError && (
          <div className="management-notice">
            <RequestError error={categories.error} />
            <p>
              Las categorías actuales se conservan mientras no las modifiques.
            </p>
            <button
              className="management-button"
              type="button"
              onClick={() => void categories.refetch()}
              disabled={request.busy}
            >
              Reintentar categorías
            </button>
          </div>
        )}
        {fieldErrors.categories && (
          <p className="field-error" role="alert">
            {fieldErrors.categories}
          </p>
        )}
        <RelationChoices
          title="Proveedores"
          singular="Proveedor"
          options={suppliers.data || []}
          selected={supplierIds}
          disabled={
            blocked ||
            !hasSupplierIds ||
            !suppliers.isSuccess ||
            suppliers.isFetching
          }
          onChange={(ids) => change('suppliers', ids)}
        />
        {suppliers.isPending && <p role="status">Cargando proveedores…</p>}
        {suppliers.isError && (
          <div className="management-notice">
            <RequestError error={suppliers.error} />
            <p>
              Los proveedores actuales se conservan mientras no los modifiques.
            </p>
            <button
              className="management-button"
              type="button"
              onClick={() => void suppliers.refetch()}
              disabled={request.busy}
            >
              Reintentar proveedores
            </button>
          </div>
        )}
        {fieldErrors.suppliers && (
          <p className="field-error" role="alert">
            {fieldErrors.suppliers}
          </p>
        )}
        {clearing && (
          <label className="relation-choice relation-clear-confirm">
            <input
              type="checkbox"
              checked={confirmClear}
              disabled={blocked}
              onChange={(event) => setConfirmClear(event.target.checked)}
            />
            <span>
              Confirmo que quiero vaciar las relaciones que dejé sin selección.
            </span>
          </label>
        )}
        <div className="management-actions">
          <button
            className="management-button management-primary"
            type="submit"
            disabled={
              !dirty ||
              blocked ||
              (!!clearing && !confirmClear) ||
              (draft.categories !== undefined &&
                (categories.isFetching || !categories.isSuccess)) ||
              (draft.suppliers !== undefined &&
                (suppliers.isFetching || !suppliers.isSuccess))
            }
          >
            {request.busy ? 'Guardando relaciones…' : 'Guardar relaciones'}
          </button>
          <button
            className="management-button"
            type="button"
            disabled={!dirty || blocked}
            onClick={() => {
              setDraft({})
              setConfirmClear(false)
              setNotice('')
            }}
          >
            Descartar selección
          </button>
        </div>
      </form>
    </section>
  )
}
