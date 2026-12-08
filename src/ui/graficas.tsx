import { useEffect, useMemo, useState } from 'react'
import { categoryNode } from '../categories'
import { partyByRfc } from '../catalog'
import { pendingBalance } from '../domain'
import { money } from '../format'
import { useStore } from '../store'
import type { CategoryIcon, CategoryNode, Invoice, Movement, PartyNickname } from '../types'
import { Glyph } from './categorias'
import { ChartSwitch, Estados, PeriodBar } from './statements'
import { periodWindows, type Span } from '../statements'

type Period = '6m' | 'anio' | 'todo' | 'mes'
type Flow = 'abono' | 'cargo'

const PERIODS: { id: Exclude<Period, 'mes'>; label: string }[] = [
  { id: '6m', label: 'Últimos 6 meses' },
  { id: 'anio', label: 'Este año' },
  { id: 'todo', label: 'Todo' },
]

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const BLUE = '#3B8BE6'
const GREEN = '#3ead69'
const CLAY = '#c4786a'
const SLICES = ['#3B8BE6', '#5BA0EC', '#7BB4F1', '#A4CDF6', '#C9E2FA']

function monthKey(iso: string): string {
  return iso.slice(0, 7)
}

function shiftMonth(key: string, delta: number): string {
  const [yearText, monthText] = key.split('-')
  const date = new Date(Number(yearText), Number(monthText) - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthName(key: string): string {
  const month = Number(key.slice(5, 7))
  const word = MONTHS[month - 1] ?? key
  return word.charAt(0).toUpperCase() + word.slice(1)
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

function countsFlow(movement: Movement): boolean {
  return movement.reconciliation !== 'no_requiere' && movement.category !== 'traspasos entre cuentas propias'
}

function monthSum(movements: Movement[], pick: Flow, key: string): number {
  return movements.reduce((sum, movement) => {
    if (!countsFlow(movement) || monthKey(movement.date) !== key) return sum
    return sum + movement[pick]
  }, 0)
}

function deltaText(current: number, previous: number): string {
  if (previous <= 0 && current <= 0) return '0% vs. mes anterior'
  if (previous <= 0) return 'Sin mes anterior'
  const pct = Math.round(((current - previous) / previous) * 100)
  const sign = pct > 0 ? '+' : ''
  return `${sign}${pct}% vs. mes anterior`
}

function comparedMonths(movements: Movement[], pick: Flow, last: string): [string, string] {
  let current = last
  const earlier = shiftMonth(current, -1)
  const now = monthSum(movements, pick, current)
  const before = monthSum(movements, pick, earlier)
  if (before > 0 && now < before * 0.25) current = earlier
  return [current, shiftMonth(current, -1)]
}

function tint(hex: string): string {
  const value = hex.replace('#', '')
  const red = Number.parseInt(value.slice(0, 2), 16)
  const green = Number.parseInt(value.slice(2, 4), 16)
  const blue = Number.parseInt(value.slice(4, 6), 16)
  return `rgba(${red}, ${green}, ${blue}, 0.14)`
}

function daysOf(key: string, from: string, to: string): string[] {
  const [year, month] = key.split('-').map(Number)
  const last = new Date(year, month, 0).getDate()
  const days: string[] = []
  for (let day = 1; day <= last; day += 1) {
    const iso = `${key}-${String(day).padStart(2, '0')}`
    if (iso >= from && iso <= to) days.push(iso)
  }
  return days
}

function who(invoice: Invoice, nicknames: PartyNickname[]): string {
  const nick = nicknames.find((item) => item.rfc === invoice.rfc)
  if (nick && !nick.skipped && nick.apodo.trim()) return nick.apodo.trim()
  return partyByRfc(invoice.rfc)?.name || invoice.name
}

export function Graficas() {
  const { state } = useStore()
  const [period, setPeriod] = useState<Period>('6m')
  const [month, setMonth] = useState<string | null>(null)
  const [rangeOpen, setRangeOpen] = useState(false)
  const [cardMenu, setCardMenu] = useState<string | null>(null)
  const [side, setSide] = useState<'clientes' | 'proveedores'>('clientes')
  const [view, setView] = useState<'resumen' | 'resultados' | 'balance'>('resultados')
  const [bookSpan, setBookSpan] = useState<Span>('trimestre')
  const [periodIndex, setPeriodIndex] = useState<number | null>(null)

  const end = useMemo(() => {
    const dates = [...state.movements.map((item) => item.date), ...state.invoices.map((item) => item.issueDate)].sort()
    return dates.at(-1) ?? '2026-12-01'
  }, [state.invoices, state.movements])
  const start = useMemo(() => {
    const dates = [...state.movements.map((item) => item.date), ...state.invoices.map((item) => item.issueDate)].sort()
    return dates[0] ?? end
  }, [end, state.invoices, state.movements])

  const months = useMemo(() => {
    const keys: string[] = []
    let cursor = monthKey(start)
    const last = monthKey(end)
    while (cursor <= last) {
      keys.push(cursor)
      cursor = shiftMonth(cursor, 1)
    }
    return keys
  }, [end, start])

  const windows = useMemo(() => periodWindows(bookSpan, months), [bookSpan, months])
  const windowIndex = Math.min(periodIndex ?? windows.length - 1, windows.length - 1)
  const statementWindow = windows[windowIndex]

  const range = useMemo(() => {
    const endKey = monthKey(end)
    if (period === 'mes' && month) return { from: `${month}-01`, to: `${month}-31`, last: month }
    if (period === '6m') return { from: `${shiftMonth(endKey, -5)}-01`, to: end, last: endKey }
    if (period === 'anio') return { from: `${end.slice(0, 4)}-01-01`, to: `${end.slice(0, 4)}-12-31`, last: endKey }
    return { from: '0000-01-01', to: '9999-12-31', last: endKey }
  }, [end, month, period])

  const inRange = (iso: string) => iso >= range.from && iso <= range.to

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Element)) return
      if (!target.closest('.chart-pop, .chart-dots, .chart-range')) {
        setRangeOpen(false)
        setCardMenu(null)
      }
    }
    window.addEventListener('pointerdown', onPointer)
    return () => window.removeEventListener('pointerdown', onPointer)
  }, [])

  const span = useMemo(() => {
    const fromKey = range.from.startsWith('0000') ? monthKey(start) : monthKey(range.from)
    const toKey = range.to.startsWith('9999') ? monthKey(end) : monthKey(range.to)
    if (fromKey === toKey) return `${monthName(fromKey)} ${fromKey.slice(0, 4)}`
    if (fromKey.slice(0, 4) === toKey.slice(0, 4)) return `${monthName(fromKey)} – ${monthName(toKey)} ${fromKey.slice(0, 4)}`
    return `${monthName(fromKey)} ${fromKey.slice(0, 4)} – ${monthName(toKey)} ${toKey.slice(0, 4)}`
  }, [end, range.from, range.to, start])

  const income = useSeries(state.movements, 'abono', range)
  const expense = useSeries(state.movements, 'cargo', range)
  const incomeMonths = comparedMonths(state.movements, 'abono', range.last)
  const expenseMonths = comparedMonths(state.movements, 'cargo', range.last)
  const incomeDelta = deltaText(monthSum(state.movements, 'abono', incomeMonths[0]), monthSum(state.movements, 'abono', incomeMonths[1]))
  const expenseDelta = deltaText(monthSum(state.movements, 'cargo', expenseMonths[0]), monthSum(state.movements, 'cargo', expenseMonths[1]))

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
    const totals = new Map<string, { name: string; icon: CategoryIcon; amount: number }>()
    for (const invoice of state.invoices) {
      if (invoice.vigencia === 'cancelado' || invoice.direction !== 'recibida' || !inRange(invoice.issueDate)) continue
      const bucket = expenseBucket(invoice, state.categoryNodes)
      const id = bucket.id
      const current = totals.get(id) ?? { name: bucket.name, icon: bucket.icon, amount: 0 }
      current.amount += invoice.total
      totals.set(id, current)
    }
    const sorted = [...totals.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es-MX'))
    const head = sorted.slice(0, 5)
    const rest = sorted.slice(5).reduce((sum, item) => sum + item.amount, 0)
    if (rest > 0) head.push({ name: 'Otros', icon: 'tag', amount: rest })
    const total = head.reduce((sum, item) => sum + item.amount, 0)
    return { rows: head, total }
  }, [inRange, state.categoryNodes, state.invoices])

  const leaders = useMemo(() => {
    const clients = new Map<string, { name: string; amount: number }>()
    const suppliers = new Map<string, { name: string; amount: number }>()
    for (const invoice of state.invoices) {
      if (invoice.vigencia === 'cancelado' || !inRange(invoice.issueDate)) continue
      const map = invoice.direction === 'emitida' ? clients : suppliers
      const name = who(invoice, state.nicknames)
      const current = map.get(invoice.rfc) ?? { name, amount: 0 }
      current.amount += invoice.total
      map.set(invoice.rfc, current)
    }
    const top = (map: Map<string, { name: string; amount: number }>) =>
      [...map.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es-MX')).slice(0, 5)
    return { clientes: top(clients), proveedores: top(suppliers) }
  }, [inRange, state.invoices, state.nicknames])
  const shown = leaders[side]
  const leaderMax = shown[0]?.amount ?? 1

  function pickPeriod(next: Exclude<Period, 'mes'>) {
    setPeriod(next)
    setMonth(null)
    setRangeOpen(false)
  }

  function pickMonth(key: string) {
    setPeriod('mes')
    setMonth(key)
    setRangeOpen(false)
  }

  return (
    <div className="page charts">
      <header className="chart-top">
        <div>
          <h1>Gráficas</h1>
          <p className="muted">Los números salen de las facturas y los movimientos de la demostración.</p>
        </div>
      </header>
      <div className="fin-toolbar">
        <ChartSwitch view={view} onChange={setView} />
        {view === 'resumen' ? (
          <div className="fin-toolbar-end">
            <div className="chart-pills" role="tablist" aria-label="Periodo">
              {PERIODS.map((item) => (
                <button key={item.id} type="button" role="tab" aria-selected={period === item.id} className={period === item.id ? 'on' : ''} onClick={() => pickPeriod(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="chart-pop">
              <button type="button" className="chart-range" aria-expanded={rangeOpen} onClick={() => { setRangeOpen((open) => !open); setCardMenu(null) }}>
                <Calendar />
                {span}
                <Chevron />
              </button>
              {rangeOpen && (
                <div className="chart-range-menu" role="menu">
                  {months.map((key) => {
                    const inside = key >= monthKey(range.from) && key <= monthKey(range.to)
                    return (
                      <button key={key} type="button" className={period === 'mes' && month === key ? 'on' : inside ? 'in' : ''} onClick={() => pickMonth(key)}>
                        {monthName(key)} {key.slice(0, 4)}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          statementWindow && <PeriodBar span={bookSpan} windows={windows} index={windowIndex} onSpan={(next) => { setBookSpan(next); setPeriodIndex(null) }} onIndex={setPeriodIndex} />
        )}
      </div>
      {view !== 'resumen' && statementWindow && <Estados mode={view} span={bookSpan} window={statementWindow} />}
      {view === 'resumen' && <>
      <div className="chart-row three">
        <FlowCard title="Ingresos" tone="in" total={income.total} delta={incomeDelta} points={income.points} hint={flowHint(state.movements, 'abono', incomeMonths)} open={cardMenu === 'in'} onToggle={() => setCardMenu(cardMenu === 'in' ? null : 'in')} />
        <FlowCard title="Gastos" tone="out" total={expense.total} delta={expenseDelta} points={expense.points} hint={flowHint(state.movements, 'cargo', expenseMonths)} open={cardMenu === 'out'} onToggle={() => setCardMenu(cardMenu === 'out' ? null : 'out')} />
        <section className="chart-card">
          <CardHead title="Conciliado" tone="mix" open={cardMenu === 'mix'} onToggle={() => setCardMenu(cardMenu === 'mix' ? null : 'mix')} menu="Facturas vigentes del periodo. Las canceladas no entran." />
          <div className="donut-row">
              <div className="donut percent">
              <svg className="chart-svg" viewBox="0 0 120 120" role="img" aria-label={`${Math.round(conciliado.ratio * 100)} por ciento conciliado`}>
                <circle className="donut-track" cx="60" cy="60" r="40" />
                <circle className="donut-value blue" cx="60" cy="60" r="40" strokeDasharray={`${2 * Math.PI * 40 * conciliado.ratio} ${2 * Math.PI * 40}`} />
              </svg>
              <div className="donut-label">
                <strong>{Math.round(conciliado.ratio * 100)}%</strong>
                <span>Conciliado</span>
              </div>
            </div>
            <div className="donut-copy">
              <p><i style={{ background: BLUE }} />Conciliado <b>{money(conciliado.done)}</b></p>
              <p><i style={{ background: '#e4dfd8' }} />Por conciliar <b>{money(conciliado.open)}</b></p>
              <p className="total">Total <b>{money(conciliado.total)}</b></p>
            </div>
          </div>
        </section>
      </div>
      <div className="chart-row two">
        <section className="chart-card">
          <CardHead title="Gasto por categoría" tone="box" open={cardMenu === 'cat'} onToggle={() => setCardMenu(cardMenu === 'cat' ? null : 'cat')} menu="Facturas recibidas del periodo, con las categorías del árbol." />
          <p className="chart-note">Distribución de lo facturado por proveedores.</p>
          {categories.total === 0 ? (
            <p className="chart-note">Nada en este periodo.</p>
          ) : (
            <div className="split-row">
              <div className="donut sum">
                <svg className="chart-svg" viewBox="0 0 120 120" role="img" aria-label="Dona de gasto por categoría">
                  <Slices rows={categories.rows} total={categories.total} />
                </svg>
                <div className="donut-label">
                  <strong>{shortMoney(categories.total)}</strong>
                  <span>Total</span>
                </div>
              </div>
              <ul className="slice-list">
                {categories.rows.map((row, index) => (
                  <li key={row.name}>
                    <span className="slice-ico" style={{ color: SLICES[index % SLICES.length], background: tint(SLICES[index % SLICES.length]) }}><Glyph icon={row.icon} /></span>
                    <span className="slice-name" title={row.name}>{row.name}</span>
                    <span className="slice-pct">{Math.round((row.amount / categories.total) * 100)}%</span>
                    <i aria-hidden="true"><b style={{ width: `${Math.max(4, (row.amount / categories.total) * 100)}%`, background: SLICES[index % SLICES.length] }} /></i>
                    <em>{money(row.amount)}</em>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className="chart-card">
          <CardHead title="Principales por monto facturado" tone="cup" open={cardMenu === 'top'} onToggle={() => setCardMenu(cardMenu === 'top' ? null : 'top')} menu="Facturas vigentes del periodo. Si hay apodo, se muestra el apodo." />
          <div className="chart-switch" role="tablist" aria-label="Clientes o proveedores">
            <button type="button" className={side === 'clientes' ? 'on' : ''} onClick={() => setSide('clientes')}>Clientes</button>
            <button type="button" className={side === 'proveedores' ? 'on' : ''} onClick={() => setSide('proveedores')}>Proveedores</button>
          </div>
          {shown.length === 0 ? (
            <p className="chart-note">Nada en este periodo.</p>
          ) : (
            <ol className="rank-list">
              {shown.map((row, index) => (
                <li key={row.name}>
                  <span className="rank">{index + 1}</span>
                  <strong title={row.name}>{row.name}</strong>
                  <i aria-hidden="true"><b style={{ width: `${Math.max(8, (row.amount / leaderMax) * 100)}%` }} /></i>
                  <em>{money(row.amount)}</em>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      </>}
    </div>
  )
}

function useSeries(movements: Movement[], pick: Flow, range: { from: string; to: string; last: string }) {
  return useMemo(() => {
    const events = movements.filter((movement) => countsFlow(movement) && movement.date >= range.from && movement.date <= range.to && movement[pick] > 0)
    const span = monthKey(range.from) === monthKey(range.to) && !range.from.startsWith('0000')
    const buckets = new Map<string, number>()
    for (const movement of events) {
      const key = span ? movement.date : monthKey(movement.date)
      buckets.set(key, (buckets.get(key) ?? 0) + movement[pick])
    }
    let keys: string[] = []
    if (span) keys = daysOf(range.last, range.from, range.to)
    else {
      let cursor = range.from.startsWith('0000') ? [...buckets.keys()].sort()[0] : monthKey(range.from)
      const last = range.to.startsWith('9999') ? [...buckets.keys()].sort().at(-1) : monthKey(range.to)
      while (cursor && last && cursor <= last) {
        keys.push(cursor)
        cursor = shiftMonth(cursor, 1)
      }
    }
    let total = 0
    const points = keys.map((key) => {
      total += buckets.get(key) ?? 0
      const label = span ? `${Number(key.slice(8, 10))} ${MONTHS[Number(key.slice(5, 7)) - 1]}` : monthName(key).slice(0, 3).toLowerCase()
      return { key, label, value: total }
    })
    return { total: points.at(-1)?.value ?? 0, points }
  }, [movements, pick, range])
}

function expenseBucket(invoice: Invoice, nodes: CategoryNode[]): { id: string; name: string; icon: CategoryIcon } {
  const direct = categoryNode(nodes, invoice.categoryId)
  if (direct) return direct
  const party = partyByRfc(invoice.rfc)
  const name = party?.category === 'fletes' ? 'Foráneos' : party?.category === 'combustible' ? 'Diésel' : party?.category === 'comisiones' ? 'Comisiones bancarias' : party?.category === 'empaques' ? 'Empaque' : party?.category === 'mercancía' ? 'Abarrotes' : null
  const node = name ? nodes.find((item) => item.side === 'gasto' && item.name === name) : undefined
  return node ?? { id: 'sin', name: 'Sin categoría', icon: 'tag' }
}

function flowHint(movements: Movement[], pick: Flow, months: [string, string]): string {
  return `${monthName(months[0])} ${money(monthSum(movements, pick, months[0]))} · ${monthName(months[1])} ${money(monthSum(movements, pick, months[1]))}`
}

function FlowCard({ title, tone, total, delta, points, hint, open, onToggle }: { title: string; tone: 'in' | 'out'; total: number; delta: string; points: { key: string; label: string; value: number }[]; hint: string; open: boolean; onToggle: () => void }) {
  return (
    <section className="chart-card">
      <CardHead title={title} tone={tone} open={open} onToggle={onToggle} menu={hint} />
      <p className="chart-amount">{money(total)} <span>MXN</span></p>
      <p className={`chart-delta ${tone}`}>{delta}</p>
      <Area points={points} tone={tone} />
    </section>
  )
}

function CardHead({ title, tone, open, onToggle, menu }: { title: string; tone: string; open: boolean; onToggle: () => void; menu: string }) {
  return (
    <header className="chart-head">
      <span className={`chart-mark ${tone}`} aria-hidden="true">{tone === 'in' ? <Trend /> : tone === 'out' ? <CardIcon /> : tone === 'mix' ? <Layers /> : tone === 'cup' ? <Cup /> : <BoxIcon />}</span>
      <h2>{title}</h2>
      <div className="chart-pop">
        <button type="button" className="chart-dots" aria-label={`Detalle de ${title}`} aria-expanded={open} onClick={onToggle}>⋯</button>
        {open && <p className="chart-menu">{menu}</p>}
      </div>
    </header>
  )
}

function Area({ points, tone }: { points: { key: string; label: string; value: number }[]; tone: 'in' | 'out' }) {
  const width = 320
  const height = 128
  const left = 42
  const right = 8
  const top = 8
  const bottom = 20
  const max = Math.max(1, ...points.map((point) => point.value))
  const innerW = width - left - right
  const innerH = height - top - bottom
  const coords = points.map((point, index) => {
    const x = left + (points.length <= 1 ? innerW : (index / (points.length - 1)) * innerW)
    const y = top + (1 - point.value / max) * innerH
    return { ...point, x, y }
  })
  const last = coords.at(-1)
  const curve = smoothCurve(coords)
  const floor = (top + innerH).toFixed(1)
  const area = coords.length ? `${curve} L ${last?.x.toFixed(1)} ${floor} L ${coords[0].x.toFixed(1)} ${floor} Z` : ''
  const color = tone === 'in' ? GREEN : CLAY
  const labelAt = new Set<number>([0, coords.length - 1])
  if (coords.length > 4) labelAt.add(Math.round((coords.length - 1) / 2))
  if (coords.length > 16) {
    labelAt.add(Math.round((coords.length - 1) / 4))
    labelAt.add(Math.round(((coords.length - 1) * 3) / 4))
  }
  return (
    <svg className="chart-svg area" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Área acumulada de ${tone === 'in' ? 'ingresos' : 'gastos'}`}>
      <defs>
        <linearGradient id={`wash-${tone}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.5].map((step) => {
        const y = top + (1 - step) * innerH
        return (
          <g key={step}>
            <line x1={left} x2={width - right} y1={y} y2={y} />
            <text x={left - 6} y={y + 3} textAnchor="end">{shortMoney(max * step)}</text>
          </g>
        )
      })}
      {area && <path d={area} fill={`url(#wash-${tone})`} stroke="none" />}
      {curve && <path d={curve} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
      {last && (
        <>
          <circle cx={last.x} cy={last.y} r="8" fill={color} opacity="0.2" stroke="none" />
          <circle cx={last.x} cy={last.y} r="3.4" fill={color} stroke="#fff" strokeWidth="2" />
        </>
      )}
      {coords.map((point, index) => labelAt.has(index) ? (
        <text key={point.key} x={point.x} y={height - 4} textAnchor={index === 0 ? 'start' : index === coords.length - 1 ? 'end' : 'middle'}>{point.label}</text>
      ) : null)}
    </svg>
  )
}

function smoothCurve(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return ''
  const first = coords[0]
  let path = `M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`
  for (let index = 0; index < coords.length - 1; index += 1) {
    const from = coords[index]
    const to = coords[index + 1]
    const mid = (from.x + to.x) / 2
    path += ` C ${mid.toFixed(1)} ${from.y.toFixed(1)}, ${mid.toFixed(1)} ${to.y.toFixed(1)}, ${to.x.toFixed(1)} ${to.y.toFixed(1)}`
  }
  return path
}

function Slices({ rows, total }: { rows: { name: string; amount: number }[]; total: number }) {
  const radius = 40
  const ring = 2 * Math.PI * radius
  let angle = -90
  return (
    <>
      <circle className="donut-track" cx="60" cy="60" r={radius} />
      {rows.map((row, index) => {
        const sweep = (row.amount / total) * 360
        const length = ring * (row.amount / total)
        const node = (
          <circle key={row.name} cx="60" cy="60" r={radius} fill="none" stroke={SLICES[index % SLICES.length]} strokeWidth="18" strokeLinecap="butt" strokeDasharray={`${Math.max(length - 3, length * 0.86)} ${ring}`} transform={`rotate(${angle} 60 60)`} />
        )
        angle += sweep
        return node
      })}
    </>
  )
}

function Calendar() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 6h14v14H5zM5 10h14M8 4v4M16 4v4" />
    </svg>
  )
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 10l5 5 5-5" />
    </svg>
  )
}

function Trend() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 16l5-5 3 3 7-7M14 7h5v5" />
    </svg>
  )
}

function CardIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16v10H4zM4 11h16" />
    </svg>
  )
}

function Layers() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4l8 4-8 4-8-4 8-4zM4 12l8 4 8-4M4 16l8 4 8-4" />
    </svg>
  )
}

function BoxIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 8l9-4 9 4-9 4-9-4zM3 8v8l9 4 9-4V8" />
    </svg>
  )
}

function Cup() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 4h8v3a4 4 0 0 1-8 0zM9 20h6M12 13v7M7 7H5a3 3 0 0 0 3 3M17 7h2a3 3 0 0 1-3 3" />
    </svg>
  )
}
