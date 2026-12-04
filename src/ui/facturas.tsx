import { useEffect, useState } from 'react'
import { categoryPath } from '../categories'
import { ACCOUNTS, USO_CFDI, formaLabel, partyByName, partyByRfc, usoLabel } from '../catalog'
import {
  exactPaymentIds,
  filterInvoices,
  listStatus,
  movementRemaining,
  partiesFor,
  paymentStatus,
  pendingBalance,
  unreconciledPartyPayments,
  visibleFlow,
} from '../domain'
import type { InvoiceListStatus } from '../domain'
import { formatDate, money } from '../format'
import { EMPTY_INVOICE_FILTERS, useStore } from '../store'
import { acusePdf, complementoPdf, invoicePdf, invoiceXml } from '../pdf'
import type { FlowStep } from '../domain'
import type { CancelMotivo, Invoice, PartyNickname, PartyProfile } from '../types'
import { MxDate } from './fields'

const STEP_LABEL: Record<FlowStep['key'], string> = {
  factura: 'Factura',
  pago: 'Pago bancario',
  complemento: 'Complemento',
}

function listName(invoice: Invoice, nicknames: PartyNickname[], profiles: PartyProfile[]): { text: string; title: string } {
  const profile = profiles.find((item) => item.rfc === invoice.rfc)
  const party = partyByRfc(invoice.rfc) ?? partyByName(invoice.name)
  const razon = profile?.razonSocial.trim() || party?.razonSocial || invoice.name
  const apodo = nicknames.find((item) => item.rfc === invoice.rfc)?.apodo.trim() ?? ''
  if (apodo) return { text: apodo, title: `${apodo} · ${razon}` }
  return { text: razon, title: razon }
}

function StatusDot({ done, fresh, label, detail }: { done: boolean; fresh: boolean; label: string; detail: string }) {
  const [open, setOpen] = useState(false)
  return (
    <button
      type="button"
      className={`status-hit${done ? ' done' : ''}${fresh ? ' fresh' : ''}${open ? ' open' : ''}`}
      aria-label={`${label}: ${detail}`}
      onClick={(event) => {
        event.stopPropagation()
        setOpen((value) => !value)
      }}
    >
      <span className="status-mark" />
      <span className="status-tip">{detail}</span>
    </button>
  )
}

const STATUS_CHIPS: { id: InvoiceListStatus; label: string; mark: string }[] = [
  { id: 'conciliada', label: 'Conciliadas', mark: 'green' },
  { id: 'por_confirmar', label: 'Por confirmar', mark: 'amber' },
  { id: 'sin_vincular', label: 'Sin vincular', mark: 'red' },
  { id: 'sin_complemento', label: 'Sin complemento', mark: 'ring' },
  { id: 'cancelada', label: 'Canceladas', mark: 'gray' },
]

const STATUS_LABEL: Record<InvoiceListStatus, string> = {
  conciliada: 'Conciliada',
  por_confirmar: 'Por confirmar',
  sin_vincular: 'Sin vincular',
  sin_complemento: 'Sin complemento',
  cancelada: 'Cancelada',
}

const CANCEL_MOTIVO: Record<CancelMotivo, string> = {
  '01': 'Comprobante emitido con errores con relación',
  '02': 'Comprobante emitido con errores sin relación',
  '03': 'No se llevó a cabo la operación',
  '04': 'Operación nominativa relacionada en la factura global',
}

function usoLine(code: string): string {
  const label = usoLabel(code)
  if (label === code) return code
  return `${code} · ${label.slice(code.length).trim()}`
}

function bankMark(linked: boolean, suggested: boolean): 'green' | 'amber' | 'dash' {
  if (linked) return 'green'
  if (suggested) return 'amber'
  return 'dash'
}

function needsReconcile(invoice: Invoice, movements: Parameters<typeof listStatus>[1], applications: Parameters<typeof listStatus>[2]) {
  if (invoice.vigencia === 'cancelado') return false
  const status = listStatus(invoice, movements, applications)
  return status === 'por_confirmar' || status === 'sin_vincular'
}

export function Facturas() {
  const { state, setInvoiceTab, setInvoiceFilters, clearAttentionRun, navigate } = useStore()
  const guided = state.guided
  const freshIds = new Set(guided?.phase === 'running' ? guided.order.slice(Math.max(0, guided.step - 8), guided.step) : [])
  const [more, setMore] = useState(false)
  const [dateDesc, setDateDesc] = useState(true)
  const [picked, setPicked] = useState<string[]>([])
  const [panelId, setPanelId] = useState<string | null>(null)
  useEffect(() => {
    if (!panelId) return
    document.querySelector(`[data-guided-id="${panelId}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [panelId])
  useEffect(() => {
    const current = state.attentionRun
    if (!current || current.place !== 'facturas' || !current.focusId) return
    if (state.invoiceFilters.estado !== current.status) return
    setPanelId(current.focusId)
  }, [state.attentionRun, state.invoiceFilters.estado])
  if (state.detail?.type === 'invoice') return <InvoiceDetail id={state.detail.id} />

  const parties = partiesFor(state.invoices, state.invoiceTab)
  const filters = state.invoiceFilters
  const base = filterInvoices(state.invoices, state.applications, filters, state.invoiceTab)
  const counts: Record<InvoiceListStatus, number> = {
    conciliada: 0,
    por_confirmar: 0,
    sin_vincular: 0,
    sin_complemento: 0,
    cancelada: 0,
  }
  for (const invoice of base) counts[listStatus(invoice, state.movements, state.applications)] += 1
  const filtered =
    filters.estado === 'todas'
      ? base
      : base.filter((invoice) => listStatus(invoice, state.movements, state.applications) === filters.estado)
  const rows = dateDesc ? filtered : [...filtered].reverse()
  const extra = Boolean(filters.party !== 'todas' || filters.vigencia !== 'todas' || filters.pago !== 'todas' || filters.complemento !== 'todas')
  const allPicked = rows.length > 0 && rows.every((invoice) => picked.includes(invoice.id))
  const compact = Boolean(panelId)
  const run = state.attentionRun?.place === 'facturas' && state.attentionRun.status === filters.estado ? state.attentionRun : null
  const panelIndex = rows.findIndex((invoice) => invoice.id === panelId)
  const nextPending = panelId
    ? run
      ? panelIndex === -1
        ? rows[0]
        : rows[panelIndex + 1]
      : rows.find((invoice, index) => index > panelIndex && needsReconcile(invoice, state.movements, state.applications)) ??
        rows.find((invoice) => invoice.id !== panelId && needsReconcile(invoice, state.movements, state.applications))
    : undefined
  const queueDone = Boolean(run) && rows.length === 0
  const queuePosition = run
    ? Math.min(run.total, Math.max(1, (panelIndex >= 0 ? run.total - rows.length + panelIndex + 1 : run.total - rows.length) || 1))
    : 0

  function togglePick(id: string) {
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  return (
    <div className={`facturas-split${compact ? ' open' : ''}`}>
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Facturas SAT</h1>
          <p className="muted">{state.invoices.length} comprobantes de la demostración. Los complementos no entran en esa cuenta.</p>
        </div>
      </header>
      {guided?.phase === 'running' && freshIds.size > 0 && (
        <div className="fresh-panel" data-testid="recien">
          <p>Acaban de coincidir</p>
          <ul>
            {[...freshIds].map((id) => {
              const invoice = state.invoices.find((item) => item.id === id)
              if (!invoice) return null
              const flow = visibleFlow(invoice, state.applications, guided)
              return (
                <li key={id} className="fresh-chip">
                  <span>{invoice.folio}</span>
                  {flow.steps.map((step) => (
                    <StatusDot key={step.key} done={step.done} fresh={step.done} label={STEP_LABEL[step.key]} detail={step.text} />
                  ))}
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <div className="tabs">
        <button type="button" className={state.invoiceTab === 'todas' ? 'on' : ''} onClick={() => setInvoiceTab('todas')}>
          Todas
        </button>
        <button type="button" className={state.invoiceTab === 'recibidas' ? 'on' : ''} onClick={() => setInvoiceTab('recibidas')}>
          Recibidas
        </button>
        <button type="button" className={state.invoiceTab === 'emitidas' ? 'on' : ''} onClick={() => setInvoiceTab('emitidas')}>
          Emitidas
        </button>
      </div>
      <div className="sat-stats" data-testid="status-chips">
        {STATUS_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className={`sat-stat ${chip.id}${filters.estado === chip.id ? ' on' : ''}`}
            aria-pressed={filters.estado === chip.id}
            onClick={() => setInvoiceFilters({ ...filters, estado: filters.estado === chip.id ? 'todas' : chip.id })}
          >
            <i className={`mark ${chip.mark}`} aria-hidden="true" />
            {chip.label}
            <b>{counts[chip.id].toLocaleString('es-MX')}</b>
          </button>
        ))}
      </div>
      <div className="sat-bar">
        <label className="field grow">
          <span className="clip-label">Buscar</span>
          <input
            value={filters.query}
            placeholder="Buscar por folio, RFC, razón social o monto"
            onChange={(event) => setInvoiceFilters({ ...filters, query: event.target.value })}
          />
        </label>
        <select aria-label="Método" value={filters.metodo} onChange={(event) => setInvoiceFilters({ ...filters, metodo: event.target.value })}>
          <option value="todas">Método</option>
          <option value="PUE">PUE</option>
          <option value="PPD">PPD</option>
        </select>
        <select aria-label="Uso CFDI" value={filters.uso} onChange={(event) => setInvoiceFilters({ ...filters, uso: event.target.value })}>
          <option value="todas">Uso CFDI</option>
          {Object.entries(USO_CFDI).map(([code, name]) => (
            <option key={code} value={code}>
              {code} · {name}
            </option>
          ))}
        </select>
        <select aria-label="Monto" value={filters.monto} onChange={(event) => setInvoiceFilters({ ...filters, monto: event.target.value })}>
          <option value="todas">Monto</option>
          <option value="hasta-1000">Hasta $1,000</option>
          <option value="1000-5000">$1,000 a $5,000</option>
          <option value="5000-20000">$5,000 a $20,000</option>
          <option value="mas-20000">Más de $20,000</option>
        </select>
        <div className="dates">
          <MxDate label="Desde" value={filters.from} onChange={(from) => setInvoiceFilters({ ...filters, from })} />
          <span className="date-dash" aria-hidden="true">–</span>
          <MxDate label="Hasta" value={filters.to} onChange={(to) => setInvoiceFilters({ ...filters, to })} />
        </div>
        <div className="more-filters">
          <button type="button" className={`sat-tool${more || extra ? ' on' : ''}`} aria-expanded={more} onClick={() => setMore((open) => !open)}>
            Más filtros
          </button>
          {more && (
            <div className="more-panel">
              <label className="field">
                <span>Vigencia</span>
                <select value={filters.vigencia} onChange={(event) => setInvoiceFilters({ ...filters, vigencia: event.target.value })}>
                  <option value="todas">Todas</option>
                  <option value="vigente">Vigente</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </label>
              <label className="field">
                <span>{state.invoiceTab === 'recibidas' ? 'Proveedor' : state.invoiceTab === 'emitidas' ? 'Cliente' : 'Proveedor o cliente'}</span>
                <select value={filters.party} onChange={(event) => setInvoiceFilters({ ...filters, party: event.target.value })}>
                  <option value="todas">Todos</option>
                  {parties.map((party) => {
                    const known = partyByName(party)
                    return (
                      <option key={party} value={party}>
                        {known ? `${known.subnombre} · ${known.razonSocial}` : party}
                      </option>
                    )
                  })}
                </select>
              </label>
              <button type="button" className="btn quiet" onClick={() => setInvoiceFilters(EMPTY_INVOICE_FILTERS)}>
                Limpiar filtros
              </button>
            </div>
          )}
        </div>
      </div>
      <p className="count" data-testid="invoice-count">
        {rows.length.toLocaleString('es-MX')} {rows.length === 1 ? 'factura' : 'facturas'}
      </p>
      {state.guided?.phase === 'running' && (
        <p className="count" data-testid="guided-progress">
          Relacionando con el banco · {state.guided.step} de {state.guided.order.length}
        </p>
      )}
      {run && !queueDone && (
        <div className="queue-bar">
          <span>Conciliando pendientes: {queuePosition} de {run.total}</span>
          <button
            type="button"
            aria-label="Quitar filtro"
            onClick={() => {
              clearAttentionRun()
              setPanelId(null)
            }}
          >
            ×
          </button>
        </div>
      )}
      {queueDone ? (
        <div className="queue-done">
          <p>Todo conciliado</p>
          <button type="button" onClick={() => navigate('inicio')}>
            Volver a Inicio
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="empty">
          <p>Ninguna factura coincide con estos filtros.</p>
          <button type="button" className="btn quiet" onClick={() => setInvoiceFilters(EMPTY_INVOICE_FILTERS)}>
            Limpiar filtros
          </button>
        </div>
      ) : (
        <div className="table-wrap">
          <table className={`invoice-table${compact ? ' compact' : ''}`}>
            <thead>
              <tr>
                {!compact && (
                  <th className="col-check">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar facturas"
                      checked={allPicked}
                      onChange={() => setPicked(allPicked ? [] : rows.map((invoice) => invoice.id))}
                    />
                  </th>
                )}
                <th>Folio</th>
                <th>Razón social / Apodo</th>
                {!compact && <th>RFC</th>}
                {!compact && (
                  <th>
                    <button type="button" className="sort" onClick={() => setDateDesc((value) => !value)}>
                      Fecha {dateDesc ? '↓' : '↑'}
                    </button>
                  </th>
                )}
                {!compact && <th>Uso CFDI</th>}
                {!compact && <th>Método</th>}
                <th className="num">Monto</th>
                {!compact && <th className="col-mark">Banco</th>}
                {!compact && <th className="col-mark">Complemento</th>}
                <th>Estado</th>
                {!compact && (
                  <th className="col-go">
                    <span className="clip-label">Abrir</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((invoice) => {
                const fresh = freshIds.has(invoice.id)
                const party = listName(invoice, state.nicknames, state.partyProfiles)
                const status = listStatus(invoice, state.movements, state.applications)
                const cancelled = status === 'cancelada'
                const linked = state.applications.some((item) => item.invoiceId === invoice.id)
                const suggested = state.movements.some(
                  (item) => item.reconciliation === 'por_revisar' && item.suggestionIds.includes(invoice.id),
                )
                const bank = cancelled ? 'dash' : bankMark(linked, suggested)
                const complement = cancelled || invoice.complemento !== 'recibido' ? 'dash' : 'green'
                const uso = usoLine(invoice.usoCfdi)
                return (
                  <tr
                    key={invoice.id}
                    className={`click${fresh ? ' fresh' : ''}${picked.includes(invoice.id) ? ' picked' : ''}${panelId === invoice.id ? ' selected' : ''}`}
                    data-guided-id={invoice.id}
                    onClick={() => setPanelId(invoice.id)}
                  >
                    {!compact && (
                      <td className="col-check" onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${invoice.folio}`}
                          checked={picked.includes(invoice.id)}
                          onChange={() => togglePick(invoice.id)}
                        />
                      </td>
                    )}
                    <td>
                      <strong>{invoice.folio}</strong>
                    </td>
                    <td className="col-name" title={party.title}>
                      <span className="cell-clip">{party.text}</span>
                    </td>
                    {!compact && <td className="col-rfc">{invoice.rfc}</td>}
                    {!compact && <td className="col-date">{formatDate(invoice.issueDate)}</td>}
                    {!compact && (
                      <td className="col-uso" title={uso}>
                        <span className="cell-clip">{uso}</span>
                      </td>
                    )}
                    {!compact && (
                      <td>
                        <span className="metodo-pill">{invoice.metodo}</span>
                      </td>
                    )}
                    <td className={`num${cancelled ? ' struck' : ''}`}>{money(invoice.total)} MXN</td>
                    {!compact && (
                      <td className="col-mark">
                        {bank === 'dash' ? <span className="dash">—</span> : <i className={`mark ${bank}`} aria-hidden="true" />}
                      </td>
                    )}
                    {!compact && (
                      <td className="col-mark">
                        {complement === 'dash' ? <span className="dash">—</span> : <i className={`mark ${complement}`} aria-hidden="true" />}
                      </td>
                    )}
                    <td>
                      <span className={`estado ${status}`}>
                        {status === 'conciliada' && <i aria-hidden="true">✓</i>}
                        {STATUS_LABEL[status]}
                      </span>
                    </td>
                    {!compact && (
                      <td className="col-go" aria-hidden="true">
                        ›
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
    {panelId && (
      <InvoiceDetail
        key={panelId}
        id={panelId}
        panel
        onClose={() => setPanelId(null)}
        onNext={nextPending ? () => setPanelId(nextPending.id) : undefined}
      />
    )}
    </div>
  )
}

function movementKind(concept: string): string {
  const text = concept.toLowerCase()
  if (text.includes('spei')) return 'SPEI'
  if (text.includes('tarjeta')) return 'Tarjeta'
  if (text.includes('depósito') || text.includes('deposito')) return 'Depósito'
  if (text.includes('cheque')) return 'Cheque'
  return 'Transferencia'
}

function shortUuid(uuid: string): string {
  const compact = uuid.replace(/-/g, '')
  return `${compact.slice(0, 4)}…${compact.slice(-4)}`
}

function accountLine(accountId: string, concept: string): string {
  const account = ACCOUNTS.find((item) => item.id === accountId)
  const last4 = (account?.mask ?? '').replace(/\D/g, '').slice(-4)
  const tail = last4 ? `···· ${last4}` : ''
  if (movementKind(concept) === 'Tarjeta') return `Tarjeta de crédito ${tail}`.trim()
  return `${account?.bank ?? 'Cuenta'} ${tail}`.trim()
}

function SelectionSummary({ selected, pending }: { selected: number; pending: number }) {
  const diff = pending - selected
  return (
    <p className="sat-picked">
      <span>
        Seleccionado {money(selected)} de {money(pending)}
      </span>
      {diff === 0 && selected > 0 && (
        <i className="ok" aria-label="Cuadra exacto">
          ✓
        </i>
      )}
      {diff > 0 && <span className="short">Faltan {money(diff)}</span>}
      {diff < 0 && <span className="over">Sobran {money(-diff)}</span>}
    </p>
  )
}

export function InvoiceDetail({ id, panel, onClose, onNext }: { id: string; panel?: boolean; onClose?: () => void; onNext?: () => void }) {
  const { state, closeDetail, confirmReconcile, undoReconcile, openPdf, downloadFile, pdf, setInvoiceCategory } = useStore()
  const [menu, setMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const [picked, setPicked] = useState<string[] | null>(null)
  const [openConcept, setOpenConcept] = useState<string | null>(null)
  useEffect(() => {
    setPicked(null)
  }, [id])
  useEffect(() => {
    if (!panel) return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || pdf) return
      if (menu) {
        setMenu(false)
        return
      }
      onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel, pdf, menu, onClose])
  const invoice = state.invoices.find((item) => item.id === id)
  if (!invoice) {
    return (
      <div className="page">
        <button type="button" className="btn quiet" onClick={closeDetail}>
          ← Volver
        </button>
        <p>No encontré esa factura.</p>
      </div>
    )
  }
  const party = partyByRfc(invoice.rfc)
  const profile = state.partyProfiles.find((item) => item.rfc === invoice.rfc)
  const razon = profile?.razonSocial?.trim() || party?.razonSocial || invoice.name
  const savedApodo = state.nicknames.find((item) => item.rfc === invoice.rfc)?.apodo.trim() ?? ''
  const apodo = savedApodo || party?.subnombre || ''
  const showApodo = Boolean(apodo) && apodo.toLocaleLowerCase('es-MX') !== razon.toLocaleLowerCase('es-MX')
  const pending = pendingBalance(invoice, state.applications)
  const status = paymentStatus(invoice, state.applications)
  const available = unreconciledPartyPayments(invoice, state.movements, state.applications)
  const exact = exactPaymentIds(
    [...available]
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
      .map((movement) => ({ id: movement.id, amount: movementRemaining(movement, state.applications) })),
    pending,
  )
  const hinted = available.filter((movement) => movement.suggestionIds.includes(invoice.id)).map((movement) => movement.id)
  const suggestion = exact.length ? exact : hinted
  const chosen = (picked ?? suggestion).filter((movementId) => available.some((movement) => movement.id === movementId))
  const selectedSum = chosen.reduce((sum, movementId) => {
    const movement = available.find((item) => item.id === movementId)
    return sum + (movement ? movementRemaining(movement, state.applications) : 0)
  }, 0)
  const applied = state.applications
    .filter((item) => item.invoiceId === invoice.id)
    .map((item) => ({ item, movement: state.movements.find((movement) => movement.id === item.movementId) }))
    .filter((entry): entry is { item: (typeof state.applications)[number]; movement: NonNullable<(typeof entry)['movement']> } => Boolean(entry.movement))
  const printed = invoicePdf(invoice)
  const xml = invoiceXml(invoice)
  const docs = state.complementos
    .filter((item) => item.invoiceId === invoice.id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.folio.localeCompare(b.folio, 'es-MX'))
  const hasComplement = docs.length > 0
  const uso = usoLabel(invoice.usoCfdi).replace(`${invoice.usoCfdi} `, '')
  const cancelled = invoice.vigencia === 'cancelado'
  const pill = cancelled ? 'Cancelada' : status === 'pagada' ? 'Conciliada' : 'Vigente'
  const motivo = invoice.cancelMotivo ? `${invoice.cancelMotivo} · ${CANCEL_MOTIVO[invoice.cancelMotivo]}` : ''
  const actionLabel = `Conciliar con ${chosen.length} ${chosen.length === 1 ? 'movimiento' : 'movimientos'}`

  function copyUuid() {
    const done = () => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(invoice!.uuid).then(done).catch(done)
      return
    }
    done()
  }

  function openSat() {
    const received = invoice!.direction === 'recibida'
    const emisor = received ? invoice!.rfc : 'DLC980214AB3'
    const receptor = received ? 'DLC980214AB3' : invoice!.rfc
    const total = (invoice!.total / 100).toFixed(2)
    const url = `https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=${encodeURIComponent(invoice!.uuid)}&re=${encodeURIComponent(emisor)}&rr=${encodeURIComponent(receptor)}&tt=${encodeURIComponent(total)}`
    window.open(url, '_blank', 'noopener,noreferrer')
    setMenu(false)
  }

  const canGo = !hasComplement && chosen.length > 0 && pending > 0

  function toggleMovement(movementId: string) {
    const base = picked ?? suggestion
    const next = base.includes(movementId) ? base.filter((item) => item !== movementId) : [...base, movementId]
    setPicked(next)
  }

  function applyChosen() {
    for (const movementId of chosen) confirmReconcile(movementId, [invoice!.id])
  }
  return (
    <div className={panel ? 'invoice-panel' : 'page sat-detail'} role={panel ? 'complementary' : undefined} aria-label={panel ? `Factura ${invoice.folio}` : undefined}>
    <div className={panel ? 'panel-scroll sat-detail' : undefined}>
      {!panel && (
        <button type="button" className="sat-back" onClick={closeDetail}>
          ← {state.detailBack?.detail?.type === 'movement' ? 'Volver al movimiento' : state.detailBack?.detail?.type === 'party' ? 'Volver' : 'Volver a facturas'}
        </button>
      )}
      <header className="sat-head">
        <div className="sat-title">
          <h1>{invoice.folio}</h1>
          <span className={`sat-pill${pill === 'Conciliada' ? ' on' : ''}${pill === 'Cancelada' ? ' off' : ''}`}>{pill}</span>
        </div>
        <div className="sat-tools">
          <button type="button" className="sat-tool" onClick={() => openPdf(printed, `Factura ${invoice.folio}`)}>
            Vista previa (SAT)
          </button>
          <button type="button" className="sat-tool" onClick={() => downloadFile(printed)}>
            PDF
          </button>
          <button type="button" className="sat-tool" onClick={() => downloadFile(xml)}>
            XML
          </button>
          <div className="sat-more">
            <button type="button" className="sat-tool sat-dots" aria-expanded={menu} aria-label="Más acciones" onClick={() => setMenu((value) => !value)}>
              ⋯
            </button>
            {menu && (
              <div className="sat-menu" role="menu">
                <button type="button" onClick={copyUuid}>
                  {copied ? 'UUID copiado' : 'Copiar UUID'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadFile(xml)
                    setMenu(false)
                  }}
                >
                  Descargar XML
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadFile(printed)
                    setMenu(false)
                  }}
                >
                  Descargar PDF
                </button>
                <button type="button" onClick={openSat}>
                  Ver en el SAT
                </button>
              </div>
            )}
          </div>
          {panel && (
            <button type="button" className="sat-tool panel-x" aria-label="Cerrar" onClick={onClose}>
              ×
            </button>
          )}
        </div>
      </header>
      <section className="sat-block datos">
        <header className="sat-block-head">
          <SectionIcon kind="doc" />
          <h2>Datos de la factura</h2>
        </header>
      <dl className="sat-grid">
        <div>
          <dt>RFC</dt>
          <dd>{invoice.rfc}</dd>
        </div>
        <div>
          <dt>Razón social</dt>
          <dd className="sat-who">
            {showApodo && <span className="sat-apodo">{apodo}</span>}
            {showApodo && <span aria-hidden="true">·</span>}
            <span className="sat-razon">{razon}</span>
          </dd>
        </div>
        <div>
          <dt>Fecha de emisión</dt>
          <dd>{formatDate(invoice.issueDate)}</dd>
        </div>
        <div>
          <dt>Monto</dt>
          <dd className={cancelled ? 'struck' : undefined}>{money(invoice.total)} MXN</dd>
        </div>
        <div>
          <dt>Uso CFDI</dt>
          <dd>{uso}</dd>
        </div>
        <div>
          <dt>Forma de pago</dt>
          <dd>{formaLabel(invoice.formaPago)}</dd>
        </div>
        <div>
          <dt>Categoría</dt>
          <dd>
            <select
              className="sat-cat"
              aria-label="Categoría de la factura"
              value={invoice.categoryId ?? ''}
              onChange={(event) => setInvoiceCategory(invoice.id, event.target.value || null)}
            >
              <option value="">Sin categoría</option>
              {state.categoryNodes
                .filter((node) => node.side === (invoice.direction === 'emitida' ? 'ingreso' : 'gasto'))
                .map((node) => (
                  <option key={node.id} value={node.id}>
                    {categoryPath(state.categoryNodes, node.id)}
                  </option>
                ))}
            </select>
          </dd>
        </div>
        <div>
          <dt>Método de pago</dt>
          <dd>
            <span className="sat-metodo">{invoice.metodo}</span>
          </dd>
        </div>
        <div>
          <dt>Complemento de pago</dt>
          <dd>
            {invoice.metodo === 'PUE' || invoice.complemento === 'no_aplica'
              ? 'No aplica'
              : pending > 0
                ? `Saldo ${money(pending)}`
                : invoice.complemento === 'recibido'
                  ? 'Recibido'
                  : 'Pendiente'}
          </dd>
        </div>
        {cancelled && (
          <>
            <div>
              <dt>Fecha de cancelación</dt>
              <dd>{invoice.cancelDate ? formatDate(invoice.cancelDate) : 'Sin fecha'}</dd>
            </div>
            <div>
              <dt>Motivo SAT</dt>
              <dd>{motivo || 'Sin motivo'}</dd>
            </div>
          </>
        )}
      </dl>
      {cancelled && (
        <section className="sat-cancel">
          <h2>Acuse de cancelación</h2>
          <p className="sat-sub">Esta factura está cancelada. No se concilia ni entra en lo que falta por conciliar.</p>
          <button type="button" className="sat-tool" onClick={() => openPdf(acusePdf(invoice), `Acuse ${invoice.folio}`)}>
            Vista previa del acuse
          </button>
        </section>
      )}
      </section>
      {!cancelled && hasComplement && (
        <section className="sat-block pagos">
          <header className="sat-block-head">
            <SectionIcon kind="pay" />
            <h2>Complementos de pago <span>· {docs.length}</span></h2>
          </header>
          <p className="sat-sub">
            {docs.length} {docs.length === 1 ? 'complemento' : 'complementos'} · {money(docs.reduce((sum, doc) => sum + doc.amount, 0))} pagados de{' '}
            {money(invoice.total)}
          </p>
          <div className="sat-strips">
          {docs.map((doc) => (
            <div key={doc.id} className="sat-strip">
              <p>
                <strong>Complemento de pago · {doc.folio}</strong>
                <span>{formatDate(doc.fecha)}</span>
                <span>UUID {shortUuid(doc.uuid)}</span>
                <span className="sat-amt">{money(doc.amount)} MXN</span>
              </p>
              <button type="button" className="sat-tool" onClick={() => openPdf(complementoPdf(invoice, doc), `Complemento ${doc.folio}`)}>
                Vista previa
              </button>
            </div>
          ))}
          </div>
        </section>
      )}
      {!cancelled && (
      <section className="sat-block banco">
        <header className="sat-block-head">
          <SectionIcon kind="bank" />
          <h2>Movimientos bancarios <span>· {applied.length + (hasComplement ? 0 : available.length)}</span></h2>
        </header>
        {hasComplement ? (
          applied.length > 0 ? (
            <p className="sat-sub">Quedaron conciliados automáticamente con el complemento.</p>
          ) : (
            <p className="sat-sub">Todavía no hay un movimiento conciliado con este complemento.</p>
          )
        ) : (
          <>
            {available.length > 0 ? (
              <p className="sat-sub">
                {available.length} {available.length === 1 ? 'movimiento sin conciliar' : 'movimientos sin conciliar'} de {razon}. Elige uno o varios.
              </p>
            ) : applied.length === 0 ? (
              <p className="sat-sub">Aún no llega un pago de {razon} al banco.</p>
            ) : (
              <p className="sat-sub">Esta factura ya tiene pagos del banco.</p>
            )}
          </>
        )}
        {applied.length > 0 && (
          <ul className="sat-moves">
            {applied.map((entry) => {
              const full = `${entry.movement.concept}${entry.movement.reference ? ` · ${entry.movement.reference}` : ''}`
              const opened = openConcept === entry.movement.id
              return (
                <li key={entry.item.id} className="sat-move fixed">
                  <div className="sat-move-main">
                    <span>
                      <strong>{accountLine(entry.movement.accountId, entry.movement.concept)}</strong>
                      <button type="button" className={`sat-concept${opened ? ' open' : ''}`} title={full} onClick={() => setOpenConcept(opened ? null : entry.movement.id)}>
                        {full}
                      </button>
                    </span>
                    <span>{formatDate(entry.movement.date)}</span>
                    <span className="sat-amt">{money(entry.item.amount)} MXN</span>
                  </div>
                  <div className="sat-tags">
                    <span>{movementKind(entry.movement.concept)}</span>
                    {hasComplement && (
                      <span className="sat-done">
                        <i aria-hidden="true">✓</i>
                        Conciliado automáticamente
                      </span>
                    )}
                    <button type="button" className="sat-undo" onClick={() => undoReconcile(entry.movement.id)}>
                      Deshacer
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {!hasComplement && available.length > 0 && panel && pending > 0 && (
          <div className="sat-reconcile">
            <SelectionSummary selected={selectedSum} pending={pending} />
            {canGo && (
              <button type="button" className="btn sat-go" onClick={applyChosen}>
                {actionLabel}
              </button>
            )}
          </div>
        )}
        {!hasComplement && available.length > 0 && (
          <ul className="sat-moves">
            {available.map((movement) => {
              const full = `${movement.concept}${movement.reference ? ` · ${movement.reference}` : ''}`
              const opened = openConcept === movement.id
              const amount = movementRemaining(movement, state.applications)
              const suggested = suggestion.includes(movement.id)
              const checked = chosen.includes(movement.id)
              return (
                <li key={movement.id} className={`sat-move${suggested ? ' suggested' : ''}${checked ? ' on' : ''}`}>
                  <label className="sat-move-main">
                    <input type="checkbox" checked={checked} onChange={() => toggleMovement(movement.id)} />
                    <span>
                      <strong>{accountLine(movement.accountId, movement.concept)}</strong>
                      <button
                        type="button"
                        className={`sat-concept${opened ? ' open' : ''}`}
                        title={full}
                        onClick={(event) => {
                          event.preventDefault()
                          setOpenConcept(opened ? null : movement.id)
                        }}
                      >
                        {full}
                      </button>
                    </span>
                    <span>{formatDate(movement.date)}</span>
                    <span className="sat-amt">{money(amount)} MXN</span>
                  </label>
                  <div className="sat-tags">
                    <span>{movementKind(movement.concept)}</span>
                    {suggested && <span className="why">Sugerido</span>}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {!panel && !cancelled && pending > 0 && !hasComplement && (
          <div className="sat-apply">
            <SelectionSummary selected={selectedSum} pending={pending} />
            {canGo && (
              <button type="button" className="btn sat-go" onClick={applyChosen}>
                {actionLabel}
              </button>
            )}
          </div>
        )}
      </section>
      )}
    </div>
    {panel && onNext && (
      <div className="panel-foot">
        <button type="button" className="panel-next" onClick={onNext}>
          Siguiente por conciliar ›
        </button>
      </div>
    )}
    </div>
  )
}

function SectionIcon({ kind }: { kind: 'doc' | 'pay' | 'bank' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {kind === 'doc' && (
        <>
          <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
          <path d="M14 3v6h6M8 13h8M8 17h5" />
        </>
      )}
      {kind === 'pay' && (
        <>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path d="M3 10h18" />
        </>
      )}
      {kind === 'bank' && <path d="M4 10h16M6 10v7M12 10v7M18 10v7M3 17h18M12 4 3 9h18z" />}
    </svg>
  )
}
