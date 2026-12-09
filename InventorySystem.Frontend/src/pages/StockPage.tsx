import { useCallback, useEffect, useState } from 'react'
import { api, type Product, type StockBalance, type StockMovement, type Warehouse } from '../api'
import { useAuth } from '../auth'
import Pagination from '../components/Pagination'

export default function StockPage() {
  const { user } = useAuth()
  const [balances, setBalances] = useState<StockBalance[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [filterProductId, setFilterProductId] = useState('')
  const [filterWarehouseId, setFilterWarehouseId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [form, setForm] = useState({ productId: '', sourceWarehouseId: '', destinationWarehouseId: '', quantity: '1', reference: '' })
  const [adjustment, setAdjustment] = useState({ productId: '', warehouseId: '', direction: 'Increase' as 'Increase' | 'Decrease', quantity: '1', reference: '', note: '' })
  const [error, setError] = useState('')

  const loadBalances = useCallback(async () => {
    const balanceResponse = await api.stockBalances()
    setBalances(balanceResponse)
  }, [])

  const loadMovements = useCallback(async () => {
    const movementResponse = await api.stockMovements({
      productId: filterProductId || undefined,
      warehouseId: filterWarehouseId || undefined,
      fromUtc: fromDate ? `${fromDate}T00:00:00Z` : undefined,
      toUtc: toDate ? `${toDate}T23:59:59.999Z` : undefined,
      page,
      pageSize: 15,
    })
    setMovements(movementResponse.movements)
    setTotalCount(movementResponse.totalCount)
    setTotalPages(movementResponse.totalPages)
  }, [filterProductId, filterWarehouseId, fromDate, page, toDate])

  const loadAll = useCallback(async () => {
    try {
      await Promise.all([loadBalances(), loadMovements()])
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load stock.')
    }
  }, [loadBalances, loadMovements])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  useEffect(() => {
    void api.products({ isActive: 'true', pageSize: 100 }).then((response) => setProducts(response.products))
    void api.warehouses().then((response) => setWarehouses(response.filter((warehouse) => warehouse.isActive)))
  }, [])

  async function transfer() {
    if (!form.productId || !form.sourceWarehouseId || !form.destinationWarehouseId) return setError('Select a product and both warehouse locations.')
    try {
      await api.createTransfer({ ...form, quantity: Number(form.quantity) })
      setForm({ productId: '', sourceWarehouseId: '', destinationWarehouseId: '', quantity: '1', reference: '' })
      setPage(1)
      await loadAll()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to transfer stock.')
    }
  }

  async function adjust() {
    if (!adjustment.productId || !adjustment.warehouseId) return setError('Select a product and warehouse for the adjustment.')
    try {
      await api.createAdjustment({
        ...adjustment,
        quantity: Number(adjustment.quantity),
        reference: adjustment.reference || undefined,
        note: adjustment.note || undefined,
      })
      setAdjustment({ productId: '', warehouseId: '', direction: 'Increase', quantity: '1', reference: '', note: '' })
      setPage(1)
      await loadAll()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to adjust stock.')
    }
  }

  return (
    <div className="resource-page">
      <div className="resource-toolbar"><div><p className="eyebrow">LEDGER / {balances.length} BALANCES</p><h2>Stock control</h2></div></div>
      {error && <div className="alert error">{error}</div>}
      {user?.role === 'Admin' && <div className="operation-grid">
        <section className="panel create-form"><div className="panel-heading"><div><p className="eyebrow">MOVE STOCK</p><h3>Transfer between warehouses</h3></div><span className="panel-icon">⇄</span></div><div className="form-grid one-column"><label>Product<select value={form.productId} onChange={(event) => setForm({ ...form, productId: event.target.value })}><option value="">Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label><label>From<select value={form.sourceWarehouseId} onChange={(event) => setForm({ ...form, sourceWarehouseId: event.target.value })}><option value="">Source warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label><label>To<select value={form.destinationWarehouseId} onChange={(event) => setForm({ ...form, destinationWarehouseId: event.target.value })}><option value="">Destination warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label><label>Quantity<input type="number" min="0.001" step="0.001" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></label><label>Reference<input value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} /></label></div><div className="form-actions"><button className="button primary" onClick={() => void transfer()}>Record transfer</button></div></section>
        <section className="panel create-form"><div className="panel-heading"><div><p className="eyebrow">CORRECT BALANCE</p><h3>Adjust stock</h3></div><span className="panel-icon">±</span></div><div className="form-grid one-column"><label>Product<select value={adjustment.productId} onChange={(event) => setAdjustment({ ...adjustment, productId: event.target.value })}><option value="">Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label><label>Warehouse<select value={adjustment.warehouseId} onChange={(event) => setAdjustment({ ...adjustment, warehouseId: event.target.value })}><option value="">Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label><label>Direction<select value={adjustment.direction} onChange={(event) => setAdjustment({ ...adjustment, direction: event.target.value as 'Increase' | 'Decrease' })}><option value="Increase">Increase</option><option value="Decrease">Decrease</option></select></label><label>Quantity<input type="number" min="0.001" step="0.001" value={adjustment.quantity} onChange={(event) => setAdjustment({ ...adjustment, quantity: event.target.value })} /></label><label>Reference<input value={adjustment.reference} onChange={(event) => setAdjustment({ ...adjustment, reference: event.target.value })} /></label><label>Note<textarea value={adjustment.note} onChange={(event) => setAdjustment({ ...adjustment, note: event.target.value })} placeholder="Why is this stock being adjusted?" rows={3} /></label></div><div className="form-actions"><button className="button primary" onClick={() => void adjust()}>Record adjustment</button></div></section>
      </div>}
      <section className="panel table-panel"><div className="panel-heading section-heading"><div><p className="eyebrow">CURRENT POSITION</p><h3>On-hand balances</h3></div></div><div className="table-wrap"><table><thead><tr><th>Product</th><th>Warehouse</th><th>Quantity on hand</th></tr></thead><tbody>{balances.map((balance) => <tr key={`${balance.productId}-${balance.warehouseId}`}><td>{balance.productName}</td><td>{balance.warehouseName}</td><td><strong className={balance.quantityOnHand < 0 ? 'negative-number' : ''}>{balance.quantityOnHand.toLocaleString()}</strong></td></tr>)}</tbody></table>{balances.length === 0 && <div className="empty-state"><span>◌</span><strong>No stock balances</strong><small>Receive a purchase to create inventory.</small></div>}</div></section>
      <section className="panel table-panel movement-panel">
        <div className="panel-heading section-heading"><div><p className="eyebrow">RECENT ACTIVITY / {totalCount} RECORDS</p><h3>Movement ledger</h3></div></div>
        <div className="table-toolbar">
          <select aria-label="Filter by product" value={filterProductId} onChange={(event) => { setFilterProductId(event.target.value); setPage(1) }}>
            <option value="">All products</option>
            {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
          </select>
          <select aria-label="Filter by warehouse" value={filterWarehouseId} onChange={(event) => { setFilterWarehouseId(event.target.value); setPage(1) }}>
            <option value="">All warehouses</option>
            {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
          </select>
          <span className="date-filter">
            From <input type="date" aria-label="Movement from date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1) }} />
          </span>
          <span className="date-filter">
            To <input type="date" aria-label="Movement to date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1) }} />
          </span>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Product</th><th>Warehouse</th><th>Type</th><th>Change</th><th>Reference</th><th>Note</th><th>Date</th></tr></thead>
            <tbody>
              {movements.map((movement) => (
                <tr key={movement.id}>
                  <td>{movement.productName}</td>
                  <td>{movement.warehouseName}</td>
                  <td><span className="status-badge muted">{movement.type}</span></td>
                  <td className={movement.quantityChange >= 0 ? 'positive-number' : 'negative-number'}>{movement.quantityChange > 0 ? '+' : ''}{movement.quantityChange}</td>
                  <td className="mono">{movement.reference || '—'}</td>
                  <td className="note-cell">{movement.note || '—'}</td>
                  <td>{new Date(movement.createdAtUtc).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {movements.length === 0 && <div className="empty-state"><strong>No movements recorded</strong></div>}
        </div>
        <Pagination page={page} totalPages={totalPages} totalCount={totalCount} onPageChange={setPage} />
      </section>
    </div>
  )
}
