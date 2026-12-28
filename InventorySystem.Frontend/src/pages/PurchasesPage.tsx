import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, type Product, type Purchase, type PurchaseDetail, type Warehouse } from '../api'
import { useAuth } from '../auth'
import Pagination from '../components/Pagination'
import ReturnOrderModal from '../components/ReturnOrderModal'

type PurchaseLine = {
  productId: string
  quantity: string
  unitCost: string
}

const emptyLine = (): PurchaseLine => ({ productId: '', quantity: '1', unitCost: '0' })

export default function PurchasesPage() {
  const { user } = useAuth()
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ reference: '', supplierName: '' })
  const [lines, setLines] = useState<PurchaseLine[]>([emptyLine()])
  const [receiveWarehouse, setReceiveWarehouse] = useState<Record<string, string>>({})
  const [detail, setDetail] = useState<PurchaseDetail | null>(null)
  const [editingPurchase, setEditingPurchase] = useState<PurchaseDetail | null>(null)
  const [returningPurchase, setReturningPurchase] = useState<PurchaseDetail | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const response = await api.purchases({
        search: search || undefined,
        status: status || undefined,
        fromUtc: fromDate ? `${fromDate}T00:00:00Z` : undefined,
        toUtc: toDate ? `${toDate}T23:59:59.999Z` : undefined,
        page,
        pageSize: 10,
      })
      setPurchases(response.purchases)
      setTotalCount(response.totalCount)
      setTotalPages(response.totalPages)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load purchases.')
    }
  }, [fromDate, page, search, status, toDate])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    void api.products({ isActive: 'true', pageSize: 100 }).then((response) => setProducts(response.products))
    void api.warehouses().then((response) => setWarehouses(response.filter((warehouse) => warehouse.isActive)))
  }, [])

  function updateLine(index: number, patch: Partial<PurchaseLine>) {
    setLines((current) =>
      current.map((line, i) => {
        if (i !== index) return line
        const updated = { ...line, ...patch }
        if (patch.productId && (!line.unitCost || line.unitCost === '0')) {
          const matched = products.find((p) => p.id === patch.productId)
          if (matched) updated.unitCost = String(matched.unitCost)
        }
        return updated
      }),
    )
  }

  function addLine() {
    setLines((current) => [...current, emptyLine()])
  }

  function removeLine(index: number) {
    setLines((current) => (current.length > 1 ? current.filter((_, i) => i !== index) : current))
  }

  function validateLines(): { productId: string; quantity: number; unitCost: number }[] | null {
    if (lines.length === 0 || lines.some((line) => !line.productId)) {
      setError('Select a product for every line item before saving.')
      return null
    }
    const seen = new Set<string>()
    for (const line of lines) {
      if (seen.has(line.productId)) {
        setError('Each product may appear only once in a purchase.')
        return null
      }
      seen.add(line.productId)
    }
    const parsed = lines.map((line) => ({
      productId: line.productId,
      quantity: Number(line.quantity),
      unitCost: Number(line.unitCost),
    }))
    if (parsed.some((item) => !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitCost) || item.unitCost < 0)) {
      setError('Each line item requires a positive quantity and non-negative unit cost.')
      return null
    }
    return parsed
  }

  const estimatedTotal = lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitCost) || 0),
    0,
  )

  async function createPurchase() {
    const items = validateLines()
    if (!items) return
    setSaving(true)
    try {
      await api.createPurchase({
        reference: form.reference,
        supplierName: form.supplierName,
        items,
      })
      setForm({ reference: '', supplierName: '' })
      setLines([emptyLine()])
      setShowForm(false)
      setPage(1)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create purchase.')
    } finally {
      setSaving(false)
    }
  }

  async function receive(purchase: Purchase) {
    const warehouseId = receiveWarehouse[purchase.id]
    if (!warehouseId) return setError('Select a warehouse before receiving the purchase.')
    try {
      await api.receivePurchase(purchase.id, warehouseId)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to receive purchase.')
    }
  }

  async function cancel(purchase: Purchase) {
    if (!window.confirm(`Cancel purchase ${purchase.reference}?`)) return
    try {
      await api.cancelPurchase(purchase.id)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to cancel purchase.')
    }
  }

  async function openDetails(purchase: Purchase) {
    try {
      setDetail(await api.purchase(purchase.id))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load purchase details.')
    }
  }

  async function openEdit(purchase: Purchase) {
    try {
      const purchaseDetail = await api.purchase(purchase.id)
      if (!purchaseDetail.items.length) {
        setError('This purchase has no editable items.')
        return
      }
      setForm({
        reference: purchaseDetail.reference,
        supplierName: purchaseDetail.supplierName,
      })
      setLines(
        purchaseDetail.items.map((item) => ({
          productId: item.productId,
          quantity: String(item.quantity),
          unitCost: String(item.unitCost),
        })),
      )
      setShowForm(false)
      setEditingPurchase(purchaseDetail)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load purchase for editing.')
    }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editingPurchase) return
    const items = validateLines()
    if (!items) return
    setSaving(true)
    try {
      await api.updatePurchase(editingPurchase.id, {
        reference: form.reference,
        supplierName: form.supplierName,
        items,
      })
      setEditingPurchase(null)
      setForm({ reference: '', supplierName: '' })
      setLines([emptyLine()])
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update purchase.')
    } finally {
      setSaving(false)
    }
  }

  function toggleCreateForm() {
    if (!showForm) {
      setForm({ reference: '', supplierName: '' })
      setLines([emptyLine()])
      setEditingPurchase(null)
    }
    setShowForm((visible) => !visible)
  }

  function renderLineItemsBuilder() {
    return (
      <div className="line-items-section">
        <div className="line-items-header">
          <span className="eyebrow">LINE ITEMS ({lines.length})</span>
          <button type="button" className="button secondary" onClick={addLine}>+ Add item</button>
        </div>
        <div className="line-items-list">
          {lines.map((line, index) => (
            <div className="line-item-row" key={index}>
              <label>
                Product
                <select
                  value={line.productId}
                  onChange={(event) => updateLine(index, { productId: event.target.value })}
                >
                  <option value="">Select product</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>
                  ))}
                </select>
              </label>
              <label>
                Quantity
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={line.quantity}
                  onChange={(event) => updateLine(index, { quantity: event.target.value })}
                />
              </label>
              <label>
                Unit cost
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.unitCost}
                  onChange={(event) => updateLine(index, { unitCost: event.target.value })}
                />
              </label>
              <div className="line-item-meta">
                <span className="line-item-subtotal">
                  {((Number(line.quantity) || 0) * (Number(line.unitCost) || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
                {lines.length > 1 && (
                  <button type="button" className="text-button danger-text" onClick={() => removeLine(index)}>
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="line-items-footer">
          <span>Estimated total</span>
          <strong>{estimatedTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
        </div>
      </div>
    )
  }

  return (
    <div className="resource-page">
      <div className="resource-toolbar">
        <div><p className="eyebrow">PROCUREMENT / {totalCount} RECORDS</p><h2>Purchases</h2></div>
        {user?.role === 'Admin' && (
          <button className="button primary" onClick={toggleCreateForm}>
            {showForm ? 'Close form' : '+ New purchase'}
          </button>
        )}
      </div>
      {showForm && (
        <section className="panel create-form">
          <div className="panel-heading"><div><p className="eyebrow">NEW TRANSACTION</p><h3>Create purchase draft</h3></div><span className="panel-icon">↓</span></div>
          <div className="form-grid">
            <label>Reference<input value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} placeholder="PO-2026-001" /></label>
            <label className="field-wide">Supplier name<input value={form.supplierName} onChange={(event) => setForm({ ...form, supplierName: event.target.value })} /></label>
          </div>
          {renderLineItemsBuilder()}
          <div className="form-actions"><button className="button primary" onClick={() => void createPurchase()} disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</button></div>
        </section>
      )}
      {error && <div className="alert error">{error}</div>}
      <section className="panel table-panel">
        <div className="table-toolbar">
          <label className="search-field">
            <span>⌕</span>
            <input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1) }}
              placeholder="Search reference or supplier"
            />
          </label>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">All statuses</option>
            <option value="Draft">Draft</option>
            <option value="Received">Received</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <span className="date-filter">
            From <input type="date" aria-label="From date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1) }} />
          </span>
          <span className="date-filter">
            To <input type="date" aria-label="To date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1) }} />
          </span>
        </div>
        <div className="table-wrap"><table><thead><tr><th>Reference</th><th>Supplier</th><th>Items</th><th>Total</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead><tbody>
          {purchases.map((purchase) => <tr key={purchase.id}><td className="mono">{purchase.reference}</td><td>{purchase.supplierName}</td><td>{purchase.itemCount}</td><td>{purchase.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td><td><span className={`status-badge ${purchase.status === 'Received' ? 'success' : purchase.status === 'Cancelled' ? 'muted' : 'warning'}`}>{purchase.status}</span></td><td>{new Date(purchase.createdAtUtc).toLocaleDateString()}</td><td><div className="action-group"><button className="text-button" onClick={() => void openDetails(purchase)}>Details</button>{user?.role === 'Admin' && purchase.status === 'Received' && <button className="text-button" onClick={() => void api.purchase(purchase.id).then(setReturningPurchase).catch((e) => setError(e instanceof Error ? e.message : 'Unable to load purchase.'))}>Return</button>}{user?.role === 'Admin' && purchase.status === 'Draft' && <><button className="text-button" onClick={() => void openEdit(purchase)}>Edit</button><select value={receiveWarehouse[purchase.id] ?? ''} onChange={(event) => setReceiveWarehouse({ ...receiveWarehouse, [purchase.id]: event.target.value })}><option value="">Warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code}</option>)}</select><button className="text-button" onClick={() => void receive(purchase)}>Receive</button><button className="text-button danger-text" onClick={() => void cancel(purchase)}>Cancel</button></>}</div></td></tr>)}
        </tbody></table>{purchases.length === 0 && <div className="empty-state"><span>↓</span><strong>No purchases found</strong><small>Create a draft purchase to begin.</small></div>}</div>
        <Pagination page={page} totalPages={totalPages} totalCount={totalCount} onPageChange={setPage} />
      </section>
      {detail && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null) }}><section className="modal printable-slip" role="dialog" aria-modal="true"><div className="modal-heading"><div><p className="eyebrow">{user?.businessName ? `${user.businessName.toUpperCase()} · ` : ''}PURCHASE ORDER SLIP</p><h3>{detail.reference}</h3></div><div className="action-group no-print"><button type="button" className="button secondary" onClick={() => window.print()}>Print</button><button type="button" className="icon-button" onClick={() => setDetail(null)} aria-label="Close details">×</button></div></div><p className="modal-subtitle">{detail.supplierName} · {new Date(detail.createdAtUtc).toLocaleDateString()} · <strong>{detail.status}</strong></p><div className="detail-list">{detail.items.map((item) => <div className="detail-row" key={item.id}><div><strong>{item.productName}</strong><small>{item.quantity} units · {item.unitCost.toLocaleString(undefined, { minimumFractionDigits: 2 })} each</small></div><b>{item.lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</b></div>)}</div><div className="detail-total"><span>Total</span><strong>{detail.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></div></section></div>}
      {editingPurchase && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingPurchase(null) }}>
          <form className="modal modal-wide" onSubmit={saveEdit}>
            <div className="modal-heading"><div><p className="eyebrow">DRAFT PURCHASE</p><h3>Edit purchase</h3></div><button type="button" className="icon-button" onClick={() => setEditingPurchase(null)} aria-label="Close edit form">×</button></div>
            <div className="form-grid modal-form-grid">
              <label>Reference<input value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} required /></label>
              <label className="field-wide">Supplier name<input value={form.supplierName} onChange={(event) => setForm({ ...form, supplierName: event.target.value })} required /></label>
            </div>
            {renderLineItemsBuilder()}
            <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setEditingPurchase(null)}>Cancel</button><button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </div>
      )}
      {returningPurchase && (
        <ReturnOrderModal
          title={`Return ${returningPurchase.reference}`}
          subtitle={`Supplier: ${returningPurchase.supplierName}`}
          warehouses={warehouses}
          items={returningPurchase.items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            maxQuantity: item.quantity,
          }))}
          onClose={() => setReturningPurchase(null)}
          onSubmit={async (payload) => {
            await api.returnPurchase(returningPurchase.id, payload)
            await load()
          }}
        />
      )}
    </div>
  )
}
