import { useEffect, useState } from 'react'
import { api, type AuditEntry, type Purchase, type Sale } from '../api'

type ReportTab = 'sales' | 'purchases' | 'audit'

export default function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>('sales')
  const [sales, setSales] = useState<Sale[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.reports.sales(), api.reports.purchases(), api.reports.auditTrail()])
      .then(([salesResponse, purchaseResponse, auditResponse]) => {
        setSales(salesResponse.items)
        setPurchases(purchaseResponse.items)
        setAudit(auditResponse.items)
      })
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Unable to load reports.'))
  }, [])

  return (
    <div className="resource-page">
      <div className="resource-toolbar"><div><p className="eyebrow">INSIGHTS / TRACEABILITY</p><h2>Reports</h2></div></div>
      {error && <div className="alert error">{error}</div>}
      <div className="report-tabs">
        <button className={tab === 'sales' ? 'report-tab active' : 'report-tab'} onClick={() => setTab('sales')}>Sales report</button>
        <button className={tab === 'purchases' ? 'report-tab active' : 'report-tab'} onClick={() => setTab('purchases')}>Purchase report</button>
        <button className={tab === 'audit' ? 'report-tab active' : 'report-tab'} onClick={() => setTab('audit')}>Audit trail</button>
      </div>
      <section className="panel table-panel">
        {tab === 'sales' && <ReportTable title="Sales activity" headers={['Reference', 'Customer', 'Status', 'Total', 'Paid', 'Outstanding']} rows={sales.map((sale) => [sale.reference, sale.customerName || 'Walk-in', sale.status, sale.totalAmount.toLocaleString(), sale.paidAmount.toLocaleString(), sale.outstandingAmount.toLocaleString()])} />}
        {tab === 'purchases' && <ReportTable title="Purchase activity" headers={['Reference', 'Supplier', 'Status', 'Items', 'Total']} rows={purchases.map((purchase) => [purchase.reference, purchase.supplierName, purchase.status, String(purchase.itemCount), purchase.totalAmount.toLocaleString()])} />}
        {tab === 'audit' && <ReportTable title="Recent state changes" headers={['Action', 'Entity', 'Actor', 'Details', 'Time']} rows={audit.map((entry) => [entry.action, entry.entityName, entry.actorEmail, entry.details || '—', new Date(entry.createdAtUtc).toLocaleString()])} />}
      </section>
    </div>
  )
}

function ReportTable({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  return <><div className="panel-heading section-heading"><div><p className="eyebrow">REPORT VIEW</p><h3>{title}</h3></div><span className="panel-icon">⌁</span></div><div className="table-wrap"><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex} className={cellIndex === 0 ? 'mono' : ''}>{cell}</td>)}</tr>)}</tbody></table>{rows.length === 0 && <div className="empty-state"><strong>No report records</strong><small>Activity will appear here as your team works.</small></div>}</div></>
}

