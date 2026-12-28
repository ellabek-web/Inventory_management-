import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, type Product } from '../api'
import { useAuth } from '../auth'
import Pagination from '../components/Pagination'

const initialForm = {
  name: '',
  sku: '',
  barcode: '',
  unitOfMeasure: 'piece',
  unitCost: '',
  sellingPrice: '',
  reorderLevel: '0',
}

export default function ProductsPage() {
  const { user } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState('true')
  const [form, setForm] = useState(initialForm)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [editForm, setEditForm] = useState(initialForm)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try {
      const response = await api.products({ search, isActive: activeFilter, page, pageSize: 10 })
      setProducts(response.products)
      setTotalCount(response.totalCount)
      setTotalPages(response.totalPages)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load products.')
    } finally {
      setLoading(false)
    }
  }, [activeFilter, page, search])

  useEffect(() => {
    void loadProducts()
  }, [loadProducts])

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.createProduct({
        ...form,
        unitCost: Number(form.unitCost),
        sellingPrice: Number(form.sellingPrice),
        reorderLevel: Number(form.reorderLevel || 0),
      })
      setForm(initialForm)
      setShowForm(false)
      await loadProducts()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create product.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleProduct(product: Product) {
    try {
      await api.setProductActive(product.id, !product.isActive)
      await loadProducts()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update product.')
    }
  }

  function openEdit(product: Product) {
    setError('')
    setEditingProduct(product)
    setEditForm({
      name: product.name,
      sku: product.sku,
      barcode: product.barcode ?? '',
      unitOfMeasure: product.unitOfMeasure,
      unitCost: String(product.unitCost),
      sellingPrice: String(product.sellingPrice),
      reorderLevel: String(product.reorderLevel ?? 0),
    })
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editingProduct) return
    setSaving(true)
    setError('')
    try {
      await api.updateProduct(editingProduct.id, {
        ...editForm,
        unitCost: Number(editForm.unitCost),
        sellingPrice: Number(editForm.sellingPrice),
        reorderLevel: Number(editForm.reorderLevel || 0),
      })
      setEditingProduct(null)
      await loadProducts()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update product.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="resource-page">
      <div className="resource-toolbar">
        <div>
          <p className="eyebrow">CATALOG / {totalCount} RECORDS</p>
          <h2>Products</h2>
        </div>
        {user?.role === 'Admin' && (
          <button className="button primary" onClick={() => setShowForm((visible) => !visible)}>
            {showForm ? 'Close form' : '+ Add product'}
          </button>
        )}
      </div>

      {showForm && (
        <form className="panel create-form" onSubmit={handleCreate}>
          <div className="panel-heading">
            <div><p className="eyebrow">NEW RECORD</p><h3>Add a product</h3></div>
            <span className="panel-icon">◈</span>
          </div>
          <div className="form-grid">
            <Field label="Product name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} required />
            <Field label="SKU" value={form.sku} onChange={(value) => setForm({ ...form, sku: value })} required />
            <Field label="Barcode" value={form.barcode} onChange={(value) => setForm({ ...form, barcode: value })} />
            <Field label="Unit" value={form.unitOfMeasure} onChange={(value) => setForm({ ...form, unitOfMeasure: value })} required />
            <Field label="Unit cost" type="number" step="0.01" value={form.unitCost} onChange={(value) => setForm({ ...form, unitCost: value })} required />
            <Field label="Selling price" type="number" step="0.01" value={form.sellingPrice} onChange={(value) => setForm({ ...form, sellingPrice: value })} required />
            <Field label="Reorder level" type="number" step="0.001" value={form.reorderLevel} onChange={(value) => setForm({ ...form, reorderLevel: value })} />
          </div>
          <div className="form-actions">
            <button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save product'}</button>
          </div>
        </form>
      )}

      {error && <div className="alert error">{error}</div>}

      <section className="panel table-panel">
        <div className="table-toolbar">
          <label className="search-field">
            <span>⌕</span>
            <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search name, SKU, or barcode" />
          </label>
          <select value={activeFilter} onChange={(event) => { setActiveFilter(event.target.value); setPage(1) }}>
            <option value="true">Active products</option>
            <option value="false">Inactive products</option>
          </select>
        </div>
        {loading ? (
          <div className="loading-state"><span className="spinner" /> Loading products…</div>
        ) : products.length === 0 ? (
          <div className="empty-state"><span>◈</span><strong>No products found</strong><small>Try another search or add your first product.</small></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>SKU</th><th>Unit</th><th>Cost</th><th>Sell price</th><th>Reorder</th><th>Status</th><th /></tr></thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td><div className="entity-cell"><span className="entity-icon">◈</span><div><strong>{product.name}</strong><small>{product.barcode || 'No barcode'}</small></div></div></td>
                    <td className="mono">{product.sku}</td>
                    <td>{product.unitOfMeasure}</td>
                    <td>{product.unitCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td>{product.sellingPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td>{product.reorderLevel > 0 ? product.reorderLevel.toLocaleString() : '—'}</td>
                    <td><span className={`status-badge ${product.isActive ? 'success' : 'muted'}`}>{product.isActive ? 'Active' : 'Inactive'}</span></td>
                    <td><div className="action-group"><button className="text-button" onClick={() => openEdit(product)}>Edit</button><button className="text-button" onClick={() => void toggleProduct(product)}>{product.isActive ? 'Deactivate' : 'Activate'}</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} totalCount={totalCount} onPageChange={setPage} />
      </section>
      {editingProduct && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setEditingProduct(null)
        }}>
          <form className="modal modal-wide" onSubmit={saveEdit}>
            <div className="modal-heading"><div><p className="eyebrow">CATALOG UPDATE</p><h3>Edit product</h3></div><button type="button" className="icon-button" onClick={() => setEditingProduct(null)} aria-label="Close edit form">×</button></div>
            <p className="modal-subtitle">Update the master data for <strong>{editingProduct.sku}</strong>.</p>
            <div className="form-grid modal-form-grid">
              <Field label="Product name" value={editForm.name} onChange={(value) => setEditForm({ ...editForm, name: value })} required />
              <Field label="SKU" value={editForm.sku} onChange={(value) => setEditForm({ ...editForm, sku: value })} required />
              <Field label="Barcode" value={editForm.barcode} onChange={(value) => setEditForm({ ...editForm, barcode: value })} />
              <Field label="Unit" value={editForm.unitOfMeasure} onChange={(value) => setEditForm({ ...editForm, unitOfMeasure: value })} required />
              <Field label="Unit cost" type="number" step="0.01" value={editForm.unitCost} onChange={(value) => setEditForm({ ...editForm, unitCost: value })} required />
              <Field label="Selling price" type="number" step="0.01" value={editForm.sellingPrice} onChange={(value) => setEditForm({ ...editForm, sellingPrice: value })} required />
              <Field label="Reorder level" type="number" step="0.001" value={editForm.reorderLevel} onChange={(value) => setEditForm({ ...editForm, reorderLevel: value })} />
            </div>
            <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setEditingProduct(null)}>Cancel</button><button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </div>
      )}
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  step,
  required = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  step?: string
  required?: boolean
}) {
  return <label>{label}<input type={type} step={step} value={value} onChange={(event) => onChange(event.target.value)} required={required} /></label>
}

