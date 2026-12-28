import { useEffect, useState } from 'react'
import { api, type DashboardSummary } from '../api'

const money = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'ETB',
  maximumFractionDigits: 0,
})

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.dashboard().then(setSummary).catch((requestError) => {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load dashboard.')
    })
  }, [])

  if (error) return <div className="alert error">{error}</div>
  if (!summary) return <div className="loading-state"><span className="spinner" /> Loading workspace data…</div>

  const cards = [
    {
      label: 'Inventory value',
      value: money.format(summary.totalInventoryCostValue),
      detail: `${number.format(summary.totalQuantityOnHand)} units on hand`,
      accent: 'teal',
    },
    {
      label: 'Completed sales',
      value: money.format(summary.completedSalesAmount),
      detail: `${summary.completedSalesCount} completed orders`,
      accent: 'amber',
    },
    {
      label: 'Payments received',
      value: money.format(summary.totalPaymentsReceived),
      detail: `${money.format(summary.totalOutstandingAmount)} outstanding`,
      accent: 'purple',
    },
    {
      label: 'Active catalog',
      value: number.format(summary.activeProductCount),
      detail: `${summary.activeWarehouseCount} active warehouses`,
      accent: 'blue',
    },
  ]

  return (
    <div className="dashboard-page">
      <section className="welcome-banner">
        <div>
          <p className="eyebrow">MONDAY OPERATIONS BRIEF</p>
          <h2>Good morning, Elias.</h2>
          <p>Here is the pulse of your inventory today.</p>
        </div>
        <div className="banner-mark">↗</div>
      </section>

      <div className="stats-grid">
        {cards.map((card) => (
          <article className={`stat-card ${card.accent}`} key={card.label}>
            <div className="stat-card-top">
              <span>{card.label}</span>
              <span className="stat-arrow">↗</span>
            </div>
            <strong>{card.value}</strong>
            <small>{card.detail}</small>
          </article>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">WORKFLOW SNAPSHOT</p>
              <h3>What needs attention</h3>
            </div>
            <span className="panel-icon">◒</span>
          </div>
          <div className="workflow-list">
            <WorkflowItem
              label="Draft purchases"
              value={summary.draftPurchaseCount}
              detail="Awaiting receipt"
              tone="amber"
            />
            <WorkflowItem
              label="Draft sales"
              value={summary.draftSalesCount}
              detail="Awaiting completion"
              tone="purple"
            />
            <WorkflowItem
              label="Low-stock products"
              value={summary.lowStockCount}
              detail="At or below reorder level"
              tone={summary.lowStockCount > 0 ? 'amber' : 'teal'}
            />
            <WorkflowItem
              label="Active warehouses"
              value={summary.activeWarehouseCount}
              detail="Ready for movement"
              tone="teal"
            />
          </div>
        </section>

        <section className="panel insight-panel">
          <div className="insight-glow" />
          <p className="eyebrow">LEDGER PRINCIPLE</p>
          <h3>Every movement tells the story.</h3>
          <p>Inventory balances are calculated from purchase, sale, adjustment, and transfer movements—so your numbers stay traceable.</p>
          <div className="ledger-line"><span /> <span /> <span /> <span /> <b>→</b></div>
        </section>
      </div>

      {summary.lowStockProducts.length > 0 && (
        <section className="panel table-panel">
          <div className="panel-heading section-heading">
            <div>
              <p className="eyebrow">REORDER ALERTS</p>
              <h3>Low-stock products</h3>
            </div>
            <span className="status-badge warning">{summary.lowStockCount} alert{summary.lowStockCount === 1 ? '' : 's'}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>On hand</th>
                  <th>Reorder level</th>
                </tr>
              </thead>
              <tbody>
                {summary.lowStockProducts.map((item) => (
                  <tr key={item.productId}>
                    <td><strong>{item.productName}</strong> <small>({item.unitOfMeasure})</small></td>
                    <td className="mono">{item.sku}</td>
                    <td><span className="status-badge warning">{number.format(item.quantityOnHand)}</span></td>
                    <td>{number.format(item.reorderLevel)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}

function WorkflowItem({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: number
  detail: string
  tone: string
}) {
  return (
    <div className="workflow-item">
      <span className={`workflow-dot ${tone}`} />
      <div><strong>{label}</strong><small>{detail}</small></div>
      <b>{value}</b>
    </div>
  )
}

