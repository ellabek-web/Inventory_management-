import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, type Product, type Sale, type SaleDetail, type Warehouse } from '../api'
import { useAuth } from '../auth'
import Pagination from '../components/Pagination'
import ReturnOrderModal from '../components/ReturnOrderModal'

type SaleLine = {
  productId: string
  quantity: string
  unitPrice: string
}

const emptyLine = (): SaleLine => ({ productId: '', quantity: '1', unitPrice: '0' })

export default function SalesPage() {
  const { user } = useAuth()
  const [sales, setSales] = useState<Sale[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ reference: '', customerName: '', customerPhone: '', warehouseId: '' })
  const [lines, setLines] = useState<SaleLine[]>([emptyLine()])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [paymentSale, setPaymentSale] = useState<Sale | null>(null)
  const [paymentForm, setPaymentForm] = useState({ amount: '', paymentMethod: 'Cash', reference: '' })
  const [paymentSaving, setPaymentSaving] = useState(false)
  const [paymentError, setPaymentError] = useState('')
  const [detail, setDetail] = useState<SaleDetail | null>(null)
  const [editingSale, setEditingSale] = useState<SaleDetail | null>(null)
  const [returningSale, setReturningSale] = useState<SaleDetail | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await api.sales({
        search: search || undefined,
        status: status || undefined,
        paymentStatus: paymentStatus || undefined,
        fromUtc: fromDate ? `${fromDate}T00:00:00Z` : undefined,
        toUtc: toDate ? `${toDate}T23:59:59.999Z` : undefined,
        page,
        pageSize: 10,
      })
      setSales(response.items)
      setTotalCount(response.totalCount)
      setTotalPages(response.totalPages)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load sales.')
    }
  }, [fromDate, page, paymentStatus, search, status, toDate])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    void api.products({ isActive: 'true', pageSize: 100 }).then((response) => setProducts(response.products))
    void api.warehouses().then((response) => setWarehouses(response.filter((warehouse) => warehouse.isActive)))
  }, [])

  function updateLine(index: number, patch: Partial<SaleLine>) {
    setLines((current) =>
      current.map((line, i) => {
        if (i !== index) return line
        const updated = { ...line, ...patch }
        if (patch.productId && (!line.unitPrice || line.unitPrice === '0')) {
          const matched = products.find((p) => p.id === patch.productId)
          if (matched) updated.unitPrice = String(matched.sellingPrice)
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

  function validateLines(): { productId: string; quantity: number; unitPrice: number }[] | null {
    if (!form.warehouseId) {
      setError('Select a warehouse before saving.')
      return null
    }
    if (lines.length === 0 || lines.some((line) => !line.productId)) {
      setError('Select a product for every line item before saving.')
      return null
    }
    const seen = new Set<string>()
    for (const line of lines) {
      if (seen.has(line.productId)) {
        setError('Each product may appear only once in a sale.')
        return null
      }
      seen.add(line.productId)
    }
    const parsed = lines.map((line) => ({
      productId: line.productId,
      quantity: Number(line.quantity),
      unitPrice: Number(line.unitPrice),
    }))
    if (parsed.some((item) => !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
      setError('Each line item requires a positive quantity and non-negative unit price.')
      return null
    }
    return parsed
  }

  const estimatedTotal = lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
    0,
  )

  async function createSale() {
    const items = validateLines()
    if (!items) return
    setSaving(true)
    try {
      await api.createSale({
        reference: form.reference,
        customerName: form.customerName || undefined,
        customerPhone: form.customerPhone || undefined,
        warehouseId: form.warehouseId,
        items,
      })
      setForm({ reference: '', customerName: '', customerPhone: '', warehouseId: '' })
      setLines([emptyLine()])
      setShowForm(false)
      setPage(1)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create sale.')
    } finally {
      setSaving(false)
    }
  }

  async function action(operation: () => Promise<unknown>) {
    try {
      await operation()
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update sale.')
    }
  }

  async function recordPayment(sale: Sale) {
    setError('')
    setPaymentError('')
    setPaymentSale(sale)
    setPaymentForm({
      amount: sale.outstandingAmount.toFixed(2),
      paymentMethod: 'Cash',
      reference: '',
    })
  }

  async function submitPayment() {
    if (!paymentSale) return
    const amount = Number(paymentForm.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError('Payment amount must be greater than zero.')
      return
    }
    if (amount > paymentSale.outstandingAmount) {
      setPaymentError('Payment cannot exceed the outstanding balance.')
      return
    }

    setPaymentError('')
    setPaymentSaving(true)
    try {
      await api.recordPayment(paymentSale.id, {
        amount,
        paymentMethod: paymentForm.paymentMethod,
        reference: paymentForm.reference || undefined,
      })
      setPaymentSale(null)
      await load()
    } catch (requestError) {
      setPaymentError(requestError instanceof Error ? requestError.message : 'Unable to record payment.')
    } finally {
      setPaymentSaving(false)
    }
  }

  async function openDetails(sale: Sale) {
    try {
      setDetail(await api.sale(sale.id))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load sale details.')
    }
  }

  async function openEdit(sale: Sale) {
    try {
      const saleDetail = await api.sale(sale.id)
      if (!saleDetail.items.length) {
        setError('This sale has no editable items.')
        return
      }
      setForm({
        reference: saleDetail.reference,
        customerName: saleDetail.customerName ?? '',
        customerPhone: saleDetail.customerPhone ?? '',
        warehouseId: saleDetail.warehouseId,
      })
      setLines(
        saleDetail.items.map((item) => ({
          productId: item.productId,
          quantity: String(item.quantity),
          unitPrice: String(item.unitPrice),
        })),
      )
      setShowForm(false)
      setEditingSale(saleDetail)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load sale for editing.')
    }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editingSale) return
    const items = validateLines()
    if (!items) return
    setSaving(true)
    try {
      await api.updateSale(editingSale.id, {
        reference: form.reference,
        customerName: form.customerName || undefined,
        customerPhone: form.customerPhone || undefined,
        warehouseId: form.warehouseId,
        items,
      })
      setEditingSale(null)
      setForm({ reference: '', customerName: '', customerPhone: '', warehouseId: '' })
      setLines([emptyLine()])
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update sale.')
    } finally {
      setSaving(false)
    }
  }

  function toggleCreateForm() {
    if (!showForm) {
      setForm({ reference: '', customerName: '', customerPhone: '', warehouseId: '' })
      setLines([emptyLine()])
      setEditingSale(null)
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
                Unit price
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.unitPrice}
                  onChange={(event) => updateLine(index, { unitPrice: event.target.value })}
                />
              </label>
              <div className="line-item-meta">
                <span className="line-item-subtotal">
                  {((Number(line.quantity) || 0) * (Number(line.unitPrice) || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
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
        <div><p className="eyebrow">SALES / {totalCount} RECORDS</p><h2>Sales</h2></div>
        {user && (
          <button className="button primary" onClick={toggleCreateForm}>
            {showForm ? 'Close form' : '+ New sale'}
          </button>
        )}
      </div>
      {showForm && (
        <section className="panel create-form">
          <div className="panel-heading"><div><p className="eyebrow">NEW TRANSACTION</p><h3>Create sale draft</h3></div><span className="panel-icon">↑</span></div>
          <div className="form-grid">
            <label>Reference<input value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} placeholder="SO-2026-001" /></label>
            <label>Customer name<input value={form.customerName} onChange={(event) => setForm({ ...form, customerName: event.target.value })} /></label>
            <label>Customer phone<input type="tel" value={form.customerPhone} onChange={(event) => setForm({ ...form, customerPhone: event.target.value })} placeholder="0911000000" /></label>
            <label className="field-wide">Warehouse<select value={form.warehouseId} onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}><option value="">Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} · {warehouse.code}</option>)}</select></label>
          </div>
          {renderLineItemsBuilder()}
          <div className="form-actions"><button className="button primary" onClick={() => void createSale()} disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</button></div>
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
              placeholder="Search reference or customer"
            />
          </label>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">All statuses</option>
            <option value="Draft">Draft</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <select value={paymentStatus} onChange={(event) => { setPaymentStatus(event.target.value); setPage(1) }}>
            <option value="">All payments</option>
            <option value="Unpaid">Unpaid</option>
            <option value="PartiallyPaid">Partially paid</option>
            <option value="Paid">Paid</option>
          </select>
          <span className="date-filter">
            From <input type="date" aria-label="From date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1) }} />
          </span>
          <span className="date-filter">
            To <input type="date" aria-label="To date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1) }} />
          </span>
        </div>
        <div className="table-wrap"><table><thead><tr><th>Reference</th><th>Customer</th><th>Warehouse</th><th>Total</th><th>Payment</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead><tbody>
          {sales.map((sale) => (
            <tr key={sale.id}>
              <td className="mono">{sale.reference}</td>
              <td>
                <div className="entity-cell">
                  <div>
                    <strong>{sale.customerName || 'Walk-in customer'}</strong>
                    {sale.customerPhone && <small>{sale.customerPhone}</small>}
                  </div>
                </div>
              </td>
              <td>{sale.warehouseName}</td>
              <td>{sale.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
              <td><span className={`status-badge ${sale.paymentStatus === 'Paid' ? 'success' : 'warning'}`}>{sale.paymentStatus}</span></td>
              <td><span className={`status-badge ${sale.status === 'Completed' ? 'success' : sale.status === 'Cancelled' ? 'muted' : 'warning'}`}>{sale.status}</span></td>
              <td>{new Date(sale.createdAtUtc).toLocaleDateString()}</td>
              <td><div className="action-group"><button className="text-button" onClick={() => void openDetails(sale)}>Details</button>{sale.status === 'Draft' && <><button className="text-button" onClick={() => void openEdit(sale)}>Edit</button><button className="text-button" onClick={() => void action(() => api.completeSale(sale.id))}>Complete</button><button className="text-button danger-text" onClick={() => void action(() => api.cancelSale(sale.id))}>Cancel</button></>}{sale.status === 'Completed' && <><button className="text-button" onClick={() => void api.sale(sale.id).then(setReturningSale).catch((e) => setError(e instanceof Error ? e.message : 'Unable to load sale.'))}>Return</button>{sale.outstandingAmount > 0 && <button className="text-button" onClick={() => void recordPayment(sale)}>Payment</button>}</>}</div></td>
            </tr>
          ))}
        </tbody></table>{sales.length === 0 && <div className="empty-state"><span>↑</span><strong>No sales found</strong><small>Create a draft sale to begin.</small></div>}</div>
        <Pagination page={page} totalPages={totalPages} totalCount={totalCount} onPageChange={setPage} />
      </section>
      {paymentSale && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPaymentSale(null)
        }}>
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="payment-title">
            <div className="modal-heading">
              <div><p className="eyebrow">SALE PAYMENT</p><h3 id="payment-title">Record payment</h3></div>
              <button className="icon-button" onClick={() => setPaymentSale(null)} aria-label="Close payment form">×</button>
            </div>
            <p className="modal-subtitle">{paymentSale.reference} · Outstanding balance <strong>{paymentSale.outstandingAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></p>
            <div className="modal-form">
              <label>Amount<input type="number" min="0.01" max={paymentSale.outstandingAmount} step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })} autoFocus /></label>
              <label>Payment method<select value={paymentForm.paymentMethod} onChange={(event) => setPaymentForm({ ...paymentForm, paymentMethod: event.target.value })}><option>Cash</option><option>BankTransfer</option><option>MobileMoney</option><option>Card</option></select></label>
              <label>Reference <span className="optional-label">Optional</span><input value={paymentForm.reference} onChange={(event) => setPaymentForm({ ...paymentForm, reference: event.target.value })} placeholder="Receipt or transaction number" /></label>
            </div>
            {paymentError && <div className="alert error">{paymentError}</div>}
            <div className="modal-actions"><button className="button secondary" onClick={() => setPaymentSale(null)}>Cancel</button><button className="button primary" onClick={() => void submitPayment()} disabled={paymentSaving}>{paymentSaving ? 'Recording…' : 'Record payment'}</button></div>
          </section>
        </div>
      )}
      {detail && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null) }}>
          <section className="modal modal-wide printable-slip" role="dialog" aria-modal="true">
            <div className="modal-heading">
              <div>
                <p className="eyebrow">{user?.businessName ? `${user.businessName.toUpperCase()} · ` : ''}SALES ORDER SLIP</p>
                <h3>{detail.reference}</h3>
              </div>
              <div className="action-group no-print">
                <button type="button" className="button secondary" onClick={() => window.print()}>Print</button>
                <button type="button" className="icon-button" onClick={() => setDetail(null)} aria-label="Close details">×</button>
              </div>
            </div>
            <p className="modal-subtitle">
              {detail.customerName || 'Walk-in customer'}
              {detail.customerPhone ? ` · ${detail.customerPhone}` : ''}
              {' · '}
              {detail.warehouseName}
              {' · '}
              {new Date(detail.createdAtUtc).toLocaleDateString()}
              {' · '}
              <strong>{detail.status}</strong>
            </p>
            <div className="detail-list">{detail.items.map((item) => <div className="detail-row" key={item.id}><div><strong>{item.productName}</strong><small>{item.quantity} units · {item.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })} each</small></div><b>{item.lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</b></div>)}</div>
            <div className="detail-total"><span>Total</span><strong>{detail.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></div>
            <div className="detail-total"><span>Paid / Outstanding</span><strong>{detail.paidAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })} / {detail.outstandingAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></div>
            {detail.payments.length > 0 && <div className="payment-history"><p className="eyebrow">RECORDED PAYMENTS</p>{detail.payments.map((payment) => <div className="detail-row" key={payment.id}><div><strong>{payment.paymentMethod}</strong><small>{payment.reference || 'No reference'} · {new Date(payment.receivedAtUtc).toLocaleDateString()}</small></div><b>{payment.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</b></div>)}</div>}
          </section>
        </div>
      )}
      {editingSale && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingSale(null) }}>
          <form className="modal modal-wide" onSubmit={saveEdit}>
            <div className="modal-heading"><div><p className="eyebrow">DRAFT SALE</p><h3>Edit sale</h3></div><button type="button" className="icon-button" onClick={() => setEditingSale(null)} aria-label="Close edit form">×</button></div>
            <div className="form-grid modal-form-grid">
              <label>Reference<input value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} required /></label>
              <label>Customer name<input value={form.customerName} onChange={(event) => setForm({ ...form, customerName: event.target.value })} /></label>
              <label>Customer phone<input type="tel" value={form.customerPhone} onChange={(event) => setForm({ ...form, customerPhone: event.target.value })} /></label>
              <label className="field-wide">Warehouse<select value={form.warehouseId} onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} · {warehouse.code}</option>)}</select></label>
            </div>
            {renderLineItemsBuilder()}
            <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setEditingSale(null)}>Cancel</button><button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </div>
      )}
      {returningSale && (
        <ReturnOrderModal
          title={`Return ${returningSale.reference}`}
          subtitle={`Customer: ${returningSale.customerName || 'Walk-in customer'}`}
          warehouses={warehouses}
          defaultWarehouseId={returningSale.warehouseId}
          items={returningSale.items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            maxQuantity: item.quantity,
          }))}
          onClose={() => setReturningSale(null)}
          onSubmit={async (payload) => {
            await api.returnSale(returningSale.id, payload)
            await load()
          }}
        />
      )}
    </div>
  )
}
