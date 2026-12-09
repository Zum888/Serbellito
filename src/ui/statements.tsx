import { useEffect, useMemo, useRef, useState } from 'react'
import { money, parseMxDate } from '../format'
import { buildBalance, isrOf, monthColumns, statementFor, versus, type MoneyLine, type MonthColumn, type PeriodWindow, type Span } from '../statements'
import { useStore } from '../store'

export function ChartSwitch({ view, onChange }: { view: 'resumen' | 'resultados' | 'balance'; onChange: (view: 'resumen' | 'resultados' | 'balance') => void }) {
  const items = [
    { id: 'resumen' as const, label: 'Resumen' },
    { id: 'resultados' as const, label: 'Estado de resultados' },
    { id: 'balance' as const, label: 'Balance' },
  ]
  return (
    <div className="fin-views" role="tablist" aria-label="Sección de gráficas">
      {items.map((item) => (
        <button key={item.id} type="button" role="tab" data-testid={`chart-tab-${item.id}`} aria-selected={view === item.id} className={view === item.id ? 'on' : ''} onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  )
}

const PERIOD_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const PERIOD_WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

function mxText(iso: string): string {
  if (!iso) return ''
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

export function PeriodBar({ span, label, canPrev, canNext, range, onSpan, onStep, onRange }: { span: Span; label: string; canPrev: boolean; canNext: boolean; range: { from: string; to: string }; onSpan: (span: Span) => void; onStep: (delta: -1 | 1) => void; onRange: (range: { from: string; to: string }) => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [fromText, setFromText] = useState(mxText(range.from))
  const [toText, setToText] = useState(mxText(range.to))
  const [anchor, setAnchor] = useState<string | null>(null)
  const [cursor, setCursor] = useState(() => {
    const [year, month] = range.from.split('-').map(Number)
    return { year, month: month - 1 }
  })
  const spans: { id: Span; label: string }[] = [
    { id: 'mes', label: 'Mes' },
    { id: 'trimestre', label: 'Trimestre' },
    { id: 'anio', label: 'Año' },
    { id: 'periodo', label: 'Periodo' },
  ]
  useEffect(() => {
    setFromText(mxText(range.from))
    setToText(mxText(range.to))
  }, [range.from, range.to])
  useEffect(() => {
    if (!open) return
    function onPointer(event: PointerEvent) {
      if (!(event.target instanceof Node) || rootRef.current?.contains(event.target)) return
      setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function commitText(which: 'from' | 'to', value: string) {
    const parsed = parseMxDate(value)
    if (!parsed) return
    const next = which === 'from' ? { from: parsed, to: range.to < parsed ? parsed : range.to } : { from: range.from > parsed ? parsed : range.from, to: parsed }
    onRange(next)
  }

  function pickDay(iso: string) {
    if (!anchor) {
      setAnchor(iso)
      onRange({ from: iso, to: iso })
      return
    }
    const from = anchor <= iso ? anchor : iso
    const to = anchor <= iso ? iso : anchor
    setAnchor(null)
    onRange({ from, to })
    setOpen(false)
  }

  const first = new Date(cursor.year, cursor.month, 1)
  const pad = (first.getDay() + 6) % 7
  const count = new Date(cursor.year, cursor.month + 1, 0).getDate()
  const cells = [...Array(pad).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]
  const today = new Date()
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  return (
    <div className="fin-period" ref={rootRef}>
      <div className="fin-spans" role="tablist" aria-label="Tipo de periodo">
        {spans.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-testid={`period-${item.id}`}
            aria-selected={span === item.id}
            className={span === item.id ? 'on' : ''}
            onClick={() => {
              onSpan(item.id)
              setOpen(item.id === 'periodo')
              setAnchor(null)
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="fin-step">
        <button type="button" aria-label="Periodo anterior" disabled={!canPrev} onClick={() => onStep(-1)}>
          ‹
        </button>
        {span === 'periodo' ? (
          <button type="button" className="fin-step-label" data-testid="period-label" aria-expanded={open} onClick={() => { setOpen((value) => !value); setAnchor(null) }}>
            {label}
          </button>
        ) : (
          <span data-testid="period-label">{label}</span>
        )}
        <button type="button" aria-label="Periodo siguiente" disabled={!canNext} onClick={() => onStep(1)}>
          ›
        </button>
      </div>
      {open && (
        <div className="fin-period-pop" role="dialog" aria-label="Elegir periodo" data-testid="period-menu">
          <div className="fin-period-fields">
            <label>
              <span>Desde</span>
              <input aria-label="Desde" value={fromText} placeholder="dd/mm/aaaa" onChange={(event) => setFromText(event.target.value)} onBlur={() => commitText('from', fromText)} />
            </label>
            <label>
              <span>Hasta</span>
              <input aria-label="Hasta" value={toText} placeholder="dd/mm/aaaa" onChange={(event) => setToText(event.target.value)} onBlur={() => commitText('to', toText)} />
            </label>
          </div>
          <div className="date-pop-head">
            <button type="button" aria-label="Mes anterior" onClick={() => setCursor((value) => { const next = new Date(value.year, value.month - 1, 1); return { year: next.getFullYear(), month: next.getMonth() } })}>
              ‹
            </button>
            <strong>{PERIOD_MONTHS[cursor.month]} {cursor.year}</strong>
            <button type="button" aria-label="Mes siguiente" onClick={() => setCursor((value) => { const next = new Date(value.year, value.month + 1, 1); return { year: next.getFullYear(), month: next.getMonth() } })}>
              ›
            </button>
          </div>
          <div className="date-week">
            {PERIOD_WEEK.map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}
          </div>
          <div className="date-grid">
            {cells.map((day, index) => {
              if (!day) return <span key={`pad-${index}`} />
              const iso = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              const inside = iso >= range.from && iso <= range.to
              const edge = iso === range.from || iso === range.to
              return (
                <button key={iso} type="button" className={`${edge ? 'on' : ''}${inside && !edge ? ' in' : ''}${iso === todayIso ? ' today' : ''}`} onClick={() => pickDay(iso)}>
                  {day}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export function Estados({ mode, span, window }: { mode: 'resultados' | 'balance'; span: Span; window: PeriodWindow }) {
  const { state } = useStore()
  const statement = useMemo(() => statementFor(state.categoryNodes, state.invoices, window), [state.categoryNodes, state.invoices, window])
  const byMonth = span === 'anio' || span === 'trimestre'
  const months = useMemo(
    () => (byMonth ? monthColumns(state.categoryNodes, state.invoices, window, statement.lines) : []),
    [byMonth, state.categoryNodes, state.invoices, statement.lines, window],
  )
  const balance = useMemo(
    () => buildBalance(state.invoices, state.applications, state.movements, window, statement.net, isrOf(statement.lines)),
    [state.applications, state.invoices, state.movements, statement, window],
  )
  const [open, setOpen] = useState<Set<string>>(() => new Set(['ingresos', 'ing-ventas', 'gas-admin', 'bancos']))

  function toggle(id: string) {
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (mode === 'balance') {
    return (
      <div data-testid="estado-balance">
        <section className="fin-card">
          <header className="fin-card-head">
            <div>
              <h2>Balance general</h2>
              <p>Al cierre {span === 'anio' ? `de ${window.label}` : `del ${window.label.toLowerCase()}`}, comparado con {span === 'anio' ? window.previous.label : window.previous.label.toLowerCase()}.</p>
            </div>
            {balance.squares && <span className="fin-ok" data-testid="fin-cuadra">Cuadra ✓</span>}
          </header>
          <div className="fin-ratios">
            <Ratio label="Liquidez" hint="Activo circulante / pasivo" value={balance.ratios.liquidity.current} prior={balance.ratios.liquidity.prior} />
            <Ratio label="Prueba ácida" hint="Sin inventario" value={balance.ratios.acid.current} prior={balance.ratios.acid.prior} />
            <Ratio label="Endeudamiento" hint="Pasivo / activo" value={balance.ratios.debt.current} prior={balance.ratios.debt.prior} percent />
          </div>
        </section>
        <div className="fin-split">
          <Sheet title="Activo" lines={balance.activo} window={window} open={open} onToggle={toggle} testId="fin-activo" />
          <Sheet title="Pasivo + capital" lines={balance.pasivo} window={window} open={open} onToggle={toggle} testId="fin-pasivo" />
        </div>
        <p className="fin-foot">Bancos, clientes y proveedores salen de la demostración. Inventario, activo fijo, créditos y capital son estimados. El resultado del ejercicio es la utilidad neta del periodo.</p>
      </div>
    )
  }

  return (
    <div data-testid="estado-resultados">
      <div className="fin-kpis">
        {statement.kpis.map((kpi) => (
          <KpiCard key={kpi.id} label={kpi.label} kind={kpi.kind} current={kpi.current} prior={kpi.prior} versus={versus(span)} />
        ))}
      </div>
      <section className="fin-card fin-sheet fin-pl">
        <header className="fin-card-head">
          <div>
            <h2>Estado de resultados</h2>
            <p>{span === 'periodo' ? 'Parte del trimestre que toca a estos días. El costo y los gastos van en la misma proporción que el trimestre; de un periodo al anterior solo cambia el ritmo.' : 'Por fecha de emisión, sin canceladas. El ISR es el 30% de la utilidad antes de impuestos. El margen y el % son sobre los ingresos del periodo.'}</p>
          </div>
        </header>
        <div className={byMonth ? `fin-pl-scroll${span === 'anio' ? ' is-year' : ''}` : undefined}>
        <table className={`fin-table${byMonth ? ' fin-months' : ''}`} data-testid={byMonth ? 'pyl-months' : undefined}>
          <caption className="sr-only">Estado de resultados de {window.label} comparado con {window.previous.label}</caption>
          {!byMonth && (
            <colgroup>
              <col className="fin-col-name" />
              <col className="fin-col-now" />
              <col className="fin-col-prior" />
              <col className="fin-col-share" />
              <col className="fin-col-margin" />
              <col className="fin-col-var" />
            </colgroup>
          )}
          <thead>
            <tr>
              <th scope="col">Concepto</th>
              {byMonth ? months.map((column) => <th key={column.key} scope="col">{column.label}</th>) : (
                <>
                  <th scope="col">{window.short}</th>
                  <th scope="col">{window.previous.short}</th>
                </>
              )}
              {byMonth && <th scope="col" className="fin-total">Total</th>}
              <th scope="col" title="Porcentaje sobre ingresos">% ing.</th>
              {!byMonth && <th scope="col">Margen</th>}
              <th scope="col">Var.</th>
            </tr>
          </thead>
          <tbody>
            {statement.lines.map((item) => (
              <Rows key={item.id} line={item} open={open} onToggle={toggle} income={statement.kpis.find((kpi) => kpi.id === 'ingresos')?.current ?? 0} months={byMonth ? months : undefined} />
            ))}
          </tbody>
        </table>
        </div>
      </section>
    </div>
  )
}

function KpiCard({ label, kind, current, prior, versus: against }: { label: string; kind: 'money' | 'margin'; current: number | null; prior: number | null; versus: string }) {
  const delta = kind === 'margin' ? marginDelta(current, prior, against) : moneyDelta(current ?? 0, prior ?? 0, against)
  return (
    <section className={`fin-kpi${(current ?? 0) < 0 ? ' down' : ' in'}`}>
      <h2>{label}</h2>
      <p className="fin-kpi-value">
        {kind === 'margin' ? (current == null ? '—' : pct(current)) : statementMoney(current ?? 0)}
        {kind === 'money' && <span>MXN</span>}
      </p>
      <p className={`fin-kpi-delta${delta.good == null ? '' : delta.good ? ' good' : ' bad'}`}>{delta.text}</p>
    </section>
  )
}

function Sheet({ title, lines, window, open, onToggle, testId }: { title: string; lines: MoneyLine[]; window: PeriodWindow; open: Set<string>; onToggle: (id: string) => void; testId: string }) {
  return (
    <section className="fin-card fin-sheet" data-testid={testId}>
      <header className="fin-card-head">
        <h2>{title}</h2>
      </header>
      <table className="fin-table">
        <thead>
          <tr>
            <th scope="col">Concepto</th>
            <th scope="col">{window.short}</th>
            <th scope="col">{window.previous.short}</th>
            <th scope="col">Var.</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((item) => (
            <Rows key={item.id} line={item} open={open} onToggle={onToggle} />
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Rows({ line, open, onToggle, income, months }: { line: MoneyLine; open: Set<string>; onToggle: (id: string) => void; income?: number; months?: MonthColumn[] }) {
  const expanded = open.has(line.id)
  const hasChildren = line.children.length > 0
  const change = variation(line.current, line.prior)
  const favorable = change.direction === 'flat' || change.direction === 'new' ? '' : (change.direction === 'up') === (line.sense === 'more') ? ' good' : ' bad'
  const subtotal = line.id === 'bruta' || line.id === 'operacion' || line.id === 'uai'
  const pad = { paddingLeft: 2 + line.depth * 18 }
  const label = (
    <>
      <i className="fin-chevron-slot" aria-hidden="true">
        {hasChildren && (
          <svg className={`fin-chevron${expanded ? ' on' : ''}`} viewBox="0 0 16 16">
            <path d="M6 3.5 10.5 8 6 12.5" />
          </svg>
        )}
      </i>
      <span>{line.label}</span>
      {line.estimated && <em className="fin-est">Estimado</em>}
      {income == null && line.margin != null && <em className="fin-margin">margen {pct(line.margin)}</em>}
    </>
  )
  return (
    <>
      <tr className={`fin-row depth-${line.depth}${line.strong ? ' strong' : ''}${line.final ? ' final' : ''}${subtotal ? ' subline' : ''}${line.tone === 'result' ? ' result' : ''}${hasChildren ? ' parent' : ''}${expanded ? ' open' : ''}`} data-testid={line.id === 'neta' ? 'fin-net' : line.id === 'ejercicio' ? 'fin-resultado' : line.id === 'activo' ? 'fin-total-activo' : line.id === 'pasivo-capital' ? 'fin-total-pasivo' : undefined}>
        <th scope="row">
          {hasChildren ? (
            <button type="button" className="fin-fold" style={pad} aria-expanded={expanded} onClick={() => onToggle(line.id)}>
              {label}
            </button>
          ) : (
            <span className="fin-fold" style={pad}>{label}</span>
          )}
        </th>
        {months?.map((column) => {
          const amount = column.values.get(line.id) ?? 0
          return <td key={column.key} className={`num fin-month tone-${line.tone}${amount < 0 ? ' neg' : ''}`} data-month={column.key} data-cents={amount}>{statementMoney(amount)}</td>
        })}
        <td className={`num fin-now tone-${line.tone}${line.current < 0 ? ' neg' : ''}${months ? ' fin-total' : ''}`} data-cents={line.current}>{statementMoney(line.current)}</td>
        {!months && <td className="num fin-prior" data-prior={line.prior}>{statementMoney(line.prior)}</td>}
        {income != null && <td className="num fin-share">{shareOf(line.current, income)}</td>}
        {income != null && !months && <td className="num fin-margin-col">{line.margin == null ? '—' : pct(line.margin)}</td>}
        <td className={`num fin-var${favorable}`}>{change.text}</td>
      </tr>
      {hasChildren && expanded && line.children.map((child) => <Rows key={child.id} line={child} open={open} onToggle={onToggle} income={income} months={months} />)}
    </>
  )
}

function Ratio({ label, hint, value, prior, percent }: { label: string; hint: string; value: number | null; prior: number | null; percent?: boolean }) {
  const text = value == null ? '—' : percent ? pct(value) : value.toFixed(2)
  const before = prior == null ? null : percent ? pct(prior) : prior.toFixed(2)
  return (
    <div className="fin-ratio">
      <span>{label}</span>
      <strong>{text}</strong>
      <em>{hint}{before ? ` · antes ${before}` : ''}</em>
    </div>
  )
}

function statementMoney(cents: number): string {
  if (cents < 0) return `(${money(-cents)})`
  return money(cents)
}

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function shareOf(part: number, whole: number): string {
  if (!whole) return '—'
  return pct(part / whole)
}

function variation(current: number, prior: number): { text: string; direction: 'up' | 'down' | 'flat' | 'new' } {
  if (current === prior) return { text: prior === 0 ? '—' : '0%', direction: 'flat' }
  if (prior === 0) return { text: 'Nuevo', direction: 'new' }
  const pctValue = ((current - prior) / Math.abs(prior)) * 100
  const digits = Math.abs(pctValue) >= 100 ? 0 : 1
  const rounded = Number(pctValue.toFixed(digits))
  if (rounded === 0) return { text: '0%', direction: 'flat' }
  return { text: `${rounded > 0 ? '+' : ''}${rounded.toFixed(digits)}%`, direction: rounded > 0 ? 'up' : 'down' }
}

function moneyDelta(current: number, prior: number, against: string): { text: string; good: boolean | null } {
  const change = variation(current, prior)
  if (change.direction === 'new') return { text: 'Sin periodo anterior', good: null }
  if (change.direction === 'flat') return { text: `0% ${against}`, good: null }
  return { text: `${change.text} ${against}`, good: change.direction === 'up' }
}

function marginDelta(current: number | null, prior: number | null, against: string): { text: string; good: boolean | null } {
  if (current == null) return { text: '—', good: null }
  if (prior == null) return { text: 'Sin periodo anterior', good: null }
  const points = (current - prior) * 100
  const rounded = Number(points.toFixed(1))
  if (rounded === 0) return { text: `0 pts ${against}`, good: null }
  return { text: `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} pts ${against}`, good: rounded > 0 }
}
