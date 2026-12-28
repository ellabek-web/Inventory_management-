import { useCallback, useEffect, useState } from 'react'
import {
  api,
  type AuditEntry,
  type Purchase,
  type Sale,
  type StockBalanceReportItem,
  type StockMovementReportItem,
  type Warehouse,
} from '../api'
import Pagination from '../components/Pagination'

type ReportTab = 'sales' | 'purchases' | 'stock-balance' | 'stock-movements' | 'audit'

export default function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>('sales')
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])

  const [search, setSearch] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [movementType, setMovementType] = useState('')
  const [status, setStatus] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  const [sales, setSales] = useState<Sale[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [stockBalances, setStockBalances] = useState<StockBalanceReportItem[]>([])
  const [stockMovements, setStockMovements] = useState<StockMovementReportItem[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    api.warehouses()
      .then((list) => setWarehouses(list.filter((w) => w.isActive)))
      .catch(() => {})
  }, [])

  const loadReport = useCallback(async () => {
    const fromUtc = fromDate ? new Date(`${fromDate}T00:00:00.000Z`).toISOString() : undefined
    const toUtc = toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined

    try {
      setError('')
      if (tab === 'sales') {
        const res = await api.reports.sales({ search, status, fromUtc, toUtc, page, pageSize: 20 })
        setSales(res.items)
        setTotalCount(res.totalCount)
        setTotalPages(res.totalPages)
      } else if (tab === 'purchases') {
        const res = await api.reports.purchases({ search, status, fromUtc, toUtc, page, pageSize: 20 })
        setPurchases(res.items)
        setTotalCount(res.totalCount)
        setTotalPages(res.totalPages)
      } else if (tab === 'stock-balance') {
        const res = await api.reports.stockBalance({ search, warehouseId, lowStockOnly, page, pageSize: 20 })
        setStockBalances(res.items)
        setTotalCount(res.totalCount)
        setTotalPages(res.totalPages)
      } else if (tab === 'stock-movements') {
        const res = await api.reports.stockMovements({
          search,
          warehouseId,
          type: movementType,
          fromUtc,
          toUtc,
          page,
          pageSize: 20,
        })
        setStockMovements(res.items)
        setTotalCount(res.totalCount)
        setTotalPages(res.totalPages)
      } else {
        const res = await api.reports.auditTrail({ search, fromUtc, toUtc, page, pageSize: 20 })
        setAudit(res.items)
        setTotalCount(res.totalCount)
        setTotalPages(res.totalPages)
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load reports.')
    }
  }, [tab, search, warehouseId, lowStockOnly, movementType, status, fromDate, toDate, page])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  function switchTab(nextTab: ReportTab) {
    setTab(nextTab)
    setPage(1)
    setStatus('')
    setMovementType('')
  }

  function getActiveReportData(): { filename: string; headers: string[]; rows: string[][] } {
    const dateStamp = new Date().toISOString().slice(0, 10)
    if (tab === 'sales') {
      return {
        filename: `sales-report-${dateStamp}.csv`,
        headers: ['Reference', 'Customer', 'Status', 'Total', 'Paid', 'Outstanding'],
        rows: sales.map((sale) => [
          sale.reference,
          sale.customerName || 'Walk-in',
          sale.status,
          String(sale.totalAmount),
          String(sale.paidAmount),
          String(sale.outstandingAmount),
        ]),
      }
    }
    if (tab === 'purchases') {
      return {
        filename: `purchases-report-${dateStamp}.csv`,
        headers: ['Reference', 'Supplier', 'Status', 'Items', 'Total'],
        rows: purchases.map((purchase) => [
          purchase.reference,
          purchase.supplierName,
          purchase.status,
          String(purchase.itemCount),
          String(purchase.totalAmount),
        ]),
      }
    }
    if (tab === 'stock-balance') {
      return {
        filename: `stock-balance-report-${dateStamp}.csv`,
        headers: ['SKU', 'Product', 'Warehouse', 'Unit', 'On Hand', 'Reorder Level', 'Alert'],
        rows: stockBalances.map((item) => [
          item.sku,
          item.productName,
          `${item.warehouseName} (${item.warehouseCode})`,
          item.unitOfMeasure,
          String(item.quantityOnHand),
          String(item.reorderLevel),
          item.isLowStock ? 'Low stock' : 'OK',
        ]),
      }
    }
    if (tab === 'stock-movements') {
      return {
        filename: `stock-movements-report-${dateStamp}.csv`,
        headers: ['Reference', 'Product', 'Warehouse', 'Type', 'Quantity Change', 'Note', 'Time'],
        rows: stockMovements.map((m) => [
          m.reference || '',
          `${m.productName} (${m.sku})`,
          `${m.warehouseName} (${m.warehouseCode})`,
          m.type,
          String(m.quantityChange),
          m.note || '',
          m.createdAtUtc,
        ]),
      }
    }
    return {
      filename: `audit-trail-report-${dateStamp}.csv`,
      headers: ['Action', 'Entity', 'Actor', 'Details', 'Time'],
      rows: audit.map((entry) => [
        entry.action,
        entry.entityName,
        entry.actorEmail,
        entry.details || '',
        entry.createdAtUtc,
      ]),
    }
  }

  function exportCsv() {
    const { filename, headers, rows } = getActiveReportData()
    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`
    const csvLines = [
      headers.map(escapeCell).join(','),
      ...rows.map((row) => row.map(escapeCell).join(',')),
    ]
    const blob = new Blob([csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
  }

  const activeRowCount = getActiveReportData().rows.length

  return (
    <div className="resource-page">
      <div className="resource-toolbar">
        <div>
          <p className="eyebrow">INSIGHTS / TRACEABILITY</p>
          <h2>Reports</h2>
        </div>
        <button
          type="button"
          className="button secondary"
          disabled={activeRowCount === 0}
          onClick={exportCsv}
        >
          Export CSV
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="report-tabs">
        <button className={tab === 'sales' ? 'report-tab active' : 'report-tab'} onClick={() => switchTab('sales')}>
          Sales report
        </button>
        <button className={tab === 'purchases' ? 'report-tab active' : 'report-tab'} onClick={() => switchTab('purchases')}>
          Purchase report
        </button>
        <button className={tab === 'stock-balance' ? 'report-tab active' : 'report-tab'} onClick={() => switchTab('stock-balance')}>
          Stock balance
        </button>
        <button className={tab === 'stock-movements' ? 'report-tab active' : 'report-tab'} onClick={() => switchTab('stock-movements')}>
          Stock movements
        </button>
        <button className={tab === 'audit' ? 'report-tab active' : 'report-tab'} onClick={() => switchTab('audit')}>
          Audit trail
        </button>
      </div>

      <section className="panel table-panel">
        <div className="table-controls">
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Search reference, product, or actor"
          />

          {(tab === 'stock-balance' || tab === 'stock-movements') && (
            <select
              aria-label="Warehouse filter"
              value={warehouseId}
              onChange={(event) => {
                setWarehouseId(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          )}

          {tab === 'stock-balance' && (
            <label className="checkbox-filter">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(event) => {
                  setLowStockOnly(event.target.checked)
                  setPage(1)
                }}
              />{' '}
              Low stock only
            </label>
          )}

          {tab === 'stock-movements' && (
            <select
              aria-label="Movement type filter"
              value={movementType}
              onChange={(event) => {
                setMovementType(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All types</option>
              <option value="Purchase">Purchase</option>
              <option value="PurchaseReturn">Purchase return</option>
              <option value="Sale">Sale</option>
              <option value="SaleReturn">Sale return</option>
              <option value="Adjustment">Adjustment</option>
              <option value="Transfer">Transfer</option>
            </select>
          )}

          {(tab === 'sales' || tab === 'purchases') && (
            <select
              aria-label="Status filter"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All statuses</option>
              <option value="Draft">Draft</option>
              {tab === 'sales' ? (
                <option value="Completed">Completed</option>
              ) : (
                <option value="Received">Received</option>
              )}
              <option value="Cancelled">Cancelled</option>
            </select>
          )}

          {tab !== 'stock-balance' && (
            <span className="date-range">
              From{' '}
              <input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value)
                  setPage(1)
                }}
              />
              To{' '}
              <input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(event) => {
                  setToDate(event.target.value)
                  setPage(1)
                }}
              />
            </span>
          )}
        </div>

        {tab === 'sales' && (
          <ReportTable
            title="Sales activity"
            headers={['Reference', 'Customer', 'Status', 'Total', 'Paid', 'Outstanding']}
            rows={sales.map((sale) => [
              sale.reference,
              sale.customerName || 'Walk-in',
              sale.status,
              sale.totalAmount.toLocaleString(),
              sale.paidAmount.toLocaleString(),
              sale.outstandingAmount.toLocaleString(),
            ])}
          />
        )}

        {tab === 'purchases' && (
          <ReportTable
            title="Purchase activity"
            headers={['Reference', 'Supplier', 'Status', 'Items', 'Total']}
            rows={purchases.map((purchase) => [
              purchase.reference,
              purchase.supplierName,
              purchase.status,
              String(purchase.itemCount),
              purchase.totalAmount.toLocaleString(),
            ])}
          />
        )}

        {tab === 'stock-balance' && (
          <ReportTable
            title="Stock balance by warehouse"
            headers={['SKU', 'Product', 'Warehouse', 'Unit', 'On Hand', 'Reorder Level', 'Alert']}
            rows={stockBalances.map((item) => [
              item.sku,
              item.productName,
              `${item.warehouseName} (${item.warehouseCode})`,
              item.unitOfMeasure,
              item.quantityOnHand.toLocaleString(),
              item.reorderLevel > 0 ? item.reorderLevel.toLocaleString() : '—',
              item.isLowStock ? 'Low stock' : 'OK',
            ])}
          />
        )}

        {tab === 'stock-movements' && (
          <ReportTable
            title="Stock movement history"
            headers={['Reference', 'Product', 'Warehouse', 'Type', 'Change', 'Note', 'Time']}
            rows={stockMovements.map((m) => [
              m.reference || '—',
              `${m.productName} (${m.sku})`,
              `${m.warehouseName} (${m.warehouseCode})`,
              m.type,
              `${m.quantityChange > 0 ? '+' : ''}${m.quantityChange}`,
              m.note || '—',
              new Date(m.createdAtUtc).toLocaleString(),
            ])}
          />
        )}

        {tab === 'audit' && (
          <ReportTable
            title="Recent state changes"
            headers={['Action', 'Entity', 'Actor', 'Details', 'Time']}
            rows={audit.map((entry) => [
              entry.action,
              entry.entityName,
              entry.actorEmail,
              entry.details || '—',
              new Date(entry.createdAtUtc).toLocaleString(),
            ])}
          />
        )}

        <Pagination page={page} totalPages={totalPages} totalCount={totalCount} onPageChange={setPage} />
      </section>
    </div>
  )
}

function ReportTable({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  return (
    <>
      <div className="panel-heading section-heading">
        <div>
          <p className="eyebrow">REPORT VIEW</p>
          <h3>{title}</h3>
        </div>
        <span className="panel-icon">⌁</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {headers.map((header) => (
                <th key={header}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className={cellIndex === 0 ? 'mono' : ''}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="empty-state">
            <strong>No report records</strong>
            <small>Activity will appear here as your team works.</small>
          </div>
        )}
      </div>
    </>
  )
}
