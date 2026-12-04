import { useMemo, useState } from 'react'
import { categoryLabel, partyByRfc } from '../catalog'
import { pendingBalance } from '../domain'
import { money } from '../format'
import { useStore } from '../store'
import type { Invoice, Movement } from '../types'

type Period = '6m' | 'anio' | 'todo'

const PERIODS: { id: Period; label: string }[] = [
  { id: '6m', label: 'Últimos 6 meses' },
  { id: 'anio', label: 'Este año' },
  { id: 'todo', label: 'Todo' },
]

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const BLUE = '#3B8BE6'
const GREEN = '#3ead69'

function monthKey(iso: string): string {
  return iso.slice(0, 7)
}

function shiftMonth(key: string, delta: number): string {
  const [yearText, monthText] = key.split('-')
  const date = new Date(Number(yearText), Number(monthText) - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(key: string): string {
  const month = Number(key.slice(5, 7))
  return MONTHS[month - 1] ?? key
}

function shortMoney(cents: number): string {
  const pesos = Math.abs(cents) / 100
  if (pesos >= 1_000_000) {
    const millions = pesos / 1_000_000
    const digits = millions >= 10 ? 0 : 1
    return `$${millions.toFixed(digits)} mill.`
  }
  if (pesos >= 1000) return `$${Math.round(pesos / 1000)} mil`
  return money(cents)
}

function partyName(invoice: Invoice): string {
  return partyByRfc(invoice.rfc)?.name || invoice.name
}

function countsFlow(movement: Movement): boolean {
  return movement.reconciliation !== 'no_requiere' && movement.category !== 'traspasos entre cuentas propias'
}

export function Graficas() {
  const { state } = useStore()
  const [period, setPeriod] = useState<Period>('6m')
  const end = useMemo(() => {
    const dates = [...state.movements.map((item) => item.date), ...state.invoices.map((item) => item.issueDate)].sort()
    return dates.at(-1) ?? '2026-12-01'
  }, [state.movements, state.invoices])

  const range = useMemo(() => {
    const endKey = monthKey(end)
    if (period === '6m') return { from: `${shiftMonth(endKey, -5)}-01`, to: end }
    if (period === 'anio') return { from: `${end.slice(0, 4)}-01-01`, to: `${end.slice(0, 4)}-12-31` }
    return { from: '0000-01-01', to: '9999-12-31' }
  }, [end, period])

  const inRange = (iso: string) => iso >= range.from && iso <= range.to

  const months = useMemo(() => {
    const endKey = period === 'anio' ? `${end.slice(0, 4)}-12` : monthKey(end)
    const startKey = period === '6m' ? shiftMonth(endKey, -5) : period === 'anio' ? `${end.slice(0, 4)}-01` : monthKey(range.from === '0000-01-01' ? state.movements.map((item) => item.date).sort()[0] ?? end : range.from)
    const keys: string[] = []
    let cursor = startKey
    while (cursor <= endKey) {
      keys.push(cursor)
      cursor = shiftMonth(cursor, 1)
    }
    const rows = keys.map((key) => ({ key, ingresos: 0, egresos: 0 }))
    const index = new Map(rows.map((row, position) => [row.key, position]))
    for (const movement of state.movements) {
      if (!countsFlow(movement) || !inRange(movement.date)) continue
      const row = rows[index.get(monthKey(movement.date)) ?? -1]
      if (!row) continue
      row.ingresos += movement.abono
      row.egresos += movement.cargo
    }
    return rows
  }, [end, inRange, period, range.from, state.movements])

  const flowMax = Math.max(1, ...months.flatMap((row) => [row.ingresos, row.egresos]))

  const conciliado = useMemo(() => {
    let done = 0
    let open = 0
    for (const invoice of state.invoices) {
      if (invoice.vigencia === 'cancelado' || !inRange(invoice.issueDate)) continue
      const left = pendingBalance(invoice, state.applications)
      open += left
      done += invoice.total - left
    }
    const total = done + open
    return { done, open, total, ratio: total > 0 ? done / total : 0 }
  }, [inRange, state.applications, state.invoices])

  const categories = useMemo(() => {
    const totals = new Map<string, number>()
    for (const movement of state.movements) {
      if (!countsFlow(movement) || movement.cargo <= 0 || !inRange(movement.date)) continue
      totals.set(movement.category, (totals.get(movement.category) ?? 0) + movement.cargo)
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es-MX'))
  }, [inRange, state.movements])
  const categoryMax = categories[0]?.[1] ?? 1

  const leaders = useMemo(() => {
    const clients = new Map<string, number>()
    const suppliers = new Map<string, number>()
    for (const invoice of state.invoices) {
      if (invoice.vigencia === 'cancelado' || !inRange(invoice.issueDate)) continue
      const map = invoice.direction === 'emitida' ? clients : suppliers
      const name = partyName(invoice)
      map.set(name, (map.get(name) ?? 0) + invoice.total)
    }
    const top = (map: Map<string, number>) => [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es-MX')).slice(0, 5)
    return { clients: top(clients), suppliers: top(suppliers) }
  }, [inRange, state.invoices])
  const leaderMax = Math.max(1, ...leaders.clients.map((item) => item[1]), ...leaders.suppliers.map((item) => item[1]))

  const ring = 2 * Math.PI * 42
  const dash = ring * conciliado.ratio

  return (
    <div className="page charts">
      <header className="page-head">
        <div>
          <h1>Gráficas</h1>
          <p className="muted">Los números salen de las facturas y los movimientos de la demostración.</p>
        </div>
      </header>
      <div className="tabs chart-periods" role="tablist" aria-label="Periodo">
        {PERIODS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={period === item.id} className={period === item.id ? 'on' : ''} onClick={() => setPeriod(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="chart-grid">
        <section className="chart-block">
          <h2>Ingresos y egresos</h2>
          <p className="chart-note">Depósitos contra cargos del periodo, sin traspasos entre cuentas propias.</p>
          <svg className="chart-svg bars" viewBox="0 0 640 188" role="img" aria-label="Barras de ingresos y egresos por mes">
            {[0, 0.5, 1].map((step) => {
              const y = 12 + (1 - step) * 132
              return (
                <g key={step}>
                  <line x1="48" x2="632" y1={y} y2={y} />
                  <text x="44" y={y + 4} textAnchor="end">
                    {shortMoney(flowMax * step)}
                  </text>
                </g>
              )
            })}
            {months.map((row, index) => {
              const slot = 584 / months.length
              const x = 56 + index * slot
              const ingresos = (row.ingresos / flowMax) * 132
              const egresos = (row.egresos / flowMax) * 132
              return (
                <g key={row.key}>
                  <rect className="bar in" x={x} y={144 - ingresos} width="12" height={ingresos} fill={BLUE}>
                    <title>{`${monthLabel(row.key)} ingresos ${money(row.ingresos)}`}</title>
                  </rect>
                  <rect className="bar out" x={x + 16} y={144 - egresos} width="12" height={egresos} fill={GREEN}>
                    <title>{`${monthLabel(row.key)} egresos ${money(row.egresos)}`}</title>
                  </rect>
                  <text x={x + 14} y="166" textAnchor="middle">
                    {monthLabel(row.key)}
                  </text>
                </g>
              )
            })}
          </svg>
          <div className="chart-legend">
            <span><i style={{ background: BLUE }} />Ingresos</span>
            <span><i style={{ background: GREEN }} />Egresos</span>
          </div>
        </section>
        <section className="chart-block">
          <h2>Conciliado</h2>
          <p className="chart-note">De lo facturado en el periodo, vigente. Las canceladas no entran.</p>
          <div className="donut-row">
            <div className="donut">
              <svg className="chart-svg" viewBox="0 0 120 120" role="img" aria-label={`${Math.round(conciliado.ratio * 100)} por ciento conciliado`}>
                <circle className="donut-track" cx="60" cy="60" r="42" />
                <circle className="donut-value" cx="60" cy="60" r="42" strokeDasharray={`${dash} ${ring - dash}`} />
              </svg>
              <strong>{Math.round(conciliado.ratio * 100)}%</strong>
            </div>
            <div className="donut-copy">
              <p><i style={{ background: GREEN }} />Conciliado <b>{money(conciliado.done)}</b></p>
              <p><i style={{ background: '#e4dfd8' }} />Por conciliar <b>{money(conciliado.open)}</b></p>
            </div>
          </div>
        </section>
        <section className="chart-block">
          <h2>Gasto por categoría</h2>
          <Bars rows={categories.map(([name, amount]) => [categoryLabel(name), amount])} max={categoryMax} color={BLUE} />
        </section>
        <section className="chart-block">
          <h2>Principales por monto facturado</h2>
          <div className="leader-grid">
            <div>
              <h3>Clientes</h3>
              <Bars rows={leaders.clients} max={leaderMax} color={BLUE} />
            </div>
            <div>
              <h3>Proveedores</h3>
              <Bars rows={leaders.suppliers} max={leaderMax} color={GREEN} />
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

function Bars({ rows, max, color }: { rows: [string, number][]; max: number; color: string }) {
  if (rows.length === 0) return <p className="chart-note">Nada en este periodo.</p>
  return (
    <ul className="hbar">
      {rows.map(([label, amount]) => (
        <li key={label}>
          <span title={label}>{label}</span>
          <i aria-hidden="true">
            <b style={{ width: `${Math.max(2, (amount / max) * 100)}%`, background: color }} />
          </i>
          <em>{shortMoney(amount)}</em>
        </li>
      ))}
    </ul>
  )
}
