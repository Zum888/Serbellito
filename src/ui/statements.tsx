import { useMemo, useState } from 'react'
import { money } from '../format'
import { buildBalance, buildStatement, isrOf, versus, type MoneyLine, type PeriodWindow, type Span } from '../statements'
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

export function PeriodBar({ span, windows, index, onSpan, onIndex }: { span: Span; windows: PeriodWindow[]; index: number; onSpan: (span: Span) => void; onIndex: (index: number) => void }) {
  const current = windows[index]
  const spans: { id: Span; label: string }[] = [
    { id: 'mes', label: 'Mes' },
    { id: 'trimestre', label: 'Trimestre' },
    { id: 'anio', label: 'Año' },
  ]
  return (
    <div className="fin-period">
      <div className="fin-spans" role="tablist" aria-label="Tipo de periodo">
        {spans.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={span === item.id} className={span === item.id ? 'on' : ''} onClick={() => onSpan(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="fin-step">
        <button type="button" aria-label="Periodo anterior" disabled={index <= 0} onClick={() => onIndex(index - 1)}>
          ‹
        </button>
        <span>{current?.label}</span>
        <button type="button" aria-label="Periodo siguiente" disabled={index >= windows.length - 1} onClick={() => onIndex(index + 1)}>
          ›
        </button>
      </div>
    </div>
  )
}

export function Estados({ mode, span, window }: { mode: 'resultados' | 'balance'; span: Span; window: PeriodWindow }) {
  const { state } = useStore()
  const statement = useMemo(() => buildStatement(state.categoryNodes, state.invoices, window), [state.categoryNodes, state.invoices, window])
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
            <p>Por fecha de emisión, sin canceladas. El ISR es el 30% de la utilidad antes de impuestos. El margen y el % son sobre los ingresos del periodo.</p>
          </div>
        </header>
        <table className="fin-table">
          <caption className="sr-only">Estado de resultados de {window.label} comparado con {window.previous.label}</caption>
          <colgroup>
            <col className="fin-col-name" />
            <col className="fin-col-now" />
            <col className="fin-col-prior" />
            <col className="fin-col-share" />
            <col className="fin-col-margin" />
            <col className="fin-col-var" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Concepto</th>
              <th scope="col">{window.short}</th>
              <th scope="col">{window.previous.short}</th>
              <th scope="col" title="Porcentaje sobre ingresos">% ing.</th>
              <th scope="col">Margen</th>
              <th scope="col">Var.</th>
            </tr>
          </thead>
          <tbody>
            {statement.lines.map((item) => (
              <Rows key={item.id} line={item} open={open} onToggle={toggle} income={statement.kpis.find((kpi) => kpi.id === 'ingresos')?.current ?? 0} />
            ))}
          </tbody>
        </table>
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

function Rows({ line, open, onToggle, income }: { line: MoneyLine; open: Set<string>; onToggle: (id: string) => void; income?: number }) {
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
        <td className={`num fin-now tone-${line.tone}${line.current < 0 ? ' neg' : ''}`} data-cents={line.current}>{statementMoney(line.current)}</td>
        <td className="num fin-prior" data-prior={line.prior}>{statementMoney(line.prior)}</td>
        {income != null && <td className="num fin-share">{shareOf(line.current, income)}</td>}
        {income != null && <td className="num fin-margin-col">{line.margin == null ? '—' : pct(line.margin)}</td>}
        <td className={`num fin-var${favorable}`}>{change.text}</td>
      </tr>
      {hasChildren && expanded && line.children.map((child) => <Rows key={child.id} line={child} open={open} onToggle={onToggle} income={income} />)}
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
