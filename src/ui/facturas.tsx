import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { accountLabel, formaCorta, formaLabel, partyByName, partyByRfc, usoLabel } from '../catalog'
import {
  attentionItems,
  filterInvoices,
  invoiceFlow,
  invoiceSentences,
  invoicesWithoutRelation,
  movementsWithoutRelation,
  partiesFor,
  visibleFlow,
} from '../domain'
import { formatDate, money } from '../format'
import { EMPTY_INVOICE_FILTERS, useStore } from '../store'
import { complementoPdf, invoicePdf } from '../pdf'
import type { FlowStep } from '../domain'
import type { Invoice, Movement, PartyNickname, PartyProfile } from '../types'
import { MxDate } from './fields'
import { PartyLines } from './party'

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

function RowMenu({
  folio,
  open,
  flow,
  fresh,
  onToggle,
}: {
  folio: string
  open: boolean
  flow: { complete: boolean; steps: FlowStep[] }
  fresh: boolean
  onToggle: () => void
}) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [box, setBox] = useState<{ top: number; left: number } | null>(null)

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return
    const rect = buttonRef.current.getBoundingClientRect()
    const width = 220
    const height = flow.complete ? 168 : 140
    let top = rect.bottom + 6
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6)
    let left = rect.right - width
    if (left < 8) left = 8
    setBox({ top, left })
  }, [open, flow.complete])

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="row-menu"
        data-row-menu
        aria-label={`Estado de ${folio}`}
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation()
          onToggle()
        }}
      >
        ⋯
      </button>
      {open &&
        box &&
        createPortal(
          <div className="row-menu-pop" data-row-menu role="group" aria-label="Estado de la factura" style={{ top: box.top, left: box.left }}>
            {flow.complete && <p className="complete">Completo</p>}
            {flow.steps.map((step) => (
              <p key={step.key}>
                <span className={`status-mark${step.done ? ' on' : ''}${fresh && step.done ? ' fresh' : ''}`} />
                <span>
                  {STEP_LABEL[step.key]}
                  <span className="muted"> · {step.text}</span>
                </span>
              </p>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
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

export function Facturas() {
  const { state, setInvoiceTab, setInvoiceFilters, openDetail, openReconcile, navigate } = useStore()
  const guided = state.guided
  const freshIds = new Set(guided?.phase === 'running' ? guided.order.slice(Math.max(0, guided.step - 8), guided.step) : [])
  const [looseOpen, setLooseOpen] = useState(false)
  const [menuId, setMenuId] = useState<string | null>(null)
  useEffect(() => {
    if (!menuId) return
    function close(event: MouseEvent) {
      const target = event.target
      if (target instanceof Element && target.closest('[data-row-menu]')) return
      setMenuId(null)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuId(null)
    }
    function onScroll() {
      setMenuId(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [menuId])
  useEffect(() => {
    if (state.guided?.phase === 'done') setLooseOpen(true)
  }, [state.guided?.phase])
  if (state.detail?.type === 'invoice') return <InvoiceDetail id={state.detail.id} />

  const total = state.invoices.filter((invoice) => invoice.direction === (state.invoiceTab === 'recibidas' ? 'recibida' : 'emitida')).length
  const rows = filterInvoices(state.invoices, state.applications, state.invoiceFilters, state.invoiceTab)
  const parties = partiesFor(state.invoices, state.invoiceTab)
  const filters = state.invoiceFilters
  const active = Boolean(filters.query || filters.from || filters.to || filters.party !== 'todas' || filters.vigencia !== 'todas' || filters.pago !== 'todas' || filters.complemento !== 'todas')
  const pending = attentionItems(state).length
  const looseInvoices = invoicesWithoutRelation(state.invoices, state.applications)
  const looseMovements = movementsWithoutRelation(state.movements, state.applications)

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Facturas SAT</h1>
          <p className="muted">100 comprobantes de la demostración. Los complementos no entran en esa cuenta.</p>
        </div>
        <button type="button" className="btn quiet attention-jump" onClick={() => navigate('inicio')}>
          Necesita tu atención · {pending}
        </button>
      </header>
      <button type="button" className={`loose-strip${looseOpen ? ' on' : ''}`} aria-expanded={looseOpen} onClick={() => setLooseOpen((open) => !open)}>
        <span>Sin relación</span>
        <span>
          {looseInvoices.length} {looseInvoices.length === 1 ? 'factura' : 'facturas'} · {looseMovements.length}{' '}
          {looseMovements.length === 1 ? 'movimiento' : 'movimientos'}
        </span>
      </button>
      {looseOpen && (
        <Unmatched
          invoices={looseInvoices}
          movements={looseMovements}
          onInvoice={(id) => openDetail({ type: 'invoice', id })}
          onMovement={(movement) =>
            movement.reconciliation === 'por_revisar' ? openReconcile(movement.id) : openDetail({ type: 'movement', id: movement.id })
          }
        />
      )}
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
        <button type="button" className={state.invoiceTab === 'recibidas' ? 'on' : ''} onClick={() => setInvoiceTab('recibidas')}>
          Recibidas
        </button>
        <button type="button" className={state.invoiceTab === 'emitidas' ? 'on' : ''} onClick={() => setInvoiceTab('emitidas')}>
          Emitidas
        </button>
      </div>
      <div className="filters">
        <label className="field grow">
          <span>Buscar</span>
          <input
            value={filters.query}
            placeholder="Subnombre, RFC, folio o UUID"
            onChange={(event) => setInvoiceFilters({ ...filters, query: event.target.value })}
          />
        </label>
        <label className="field">
          <span>{state.invoiceTab === 'recibidas' ? 'Proveedor' : 'Cliente'}</span>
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
        <label className="field">
          <span>Vigencia</span>
          <select value={filters.vigencia} onChange={(event) => setInvoiceFilters({ ...filters, vigencia: event.target.value })}>
            <option value="todas">Todas</option>
            <option value="vigente">Vigente</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </label>
        <label className="field">
          <span>Pago</span>
          <select value={filters.pago} onChange={(event) => setInvoiceFilters({ ...filters, pago: event.target.value })}>
            <option value="todas">Todos</option>
            <option value="sin_pago">Sin pago identificado</option>
            <option value="parcial">Parcial</option>
            <option value="pagada">Pagada</option>
          </select>
        </label>
        <label className="field">
          <span>Complemento</span>
          <select value={filters.complemento} onChange={(event) => setInvoiceFilters({ ...filters, complemento: event.target.value })}>
            <option value="todas">Todos</option>
            <option value="no_aplica">No aplica</option>
            <option value="pendiente">Pendiente</option>
            <option value="recibido">Recibido</option>
          </select>
        </label>
        <MxDate label="Desde" value={filters.from} onChange={(from) => setInvoiceFilters({ ...filters, from })} />
        <MxDate label="Hasta" value={filters.to} onChange={(to) => setInvoiceFilters({ ...filters, to })} />
        {active && (
          <button type="button" className="btn quiet" onClick={() => setInvoiceFilters(EMPTY_INVOICE_FILTERS)}>
            Limpiar filtros
          </button>
        )}
      </div>
      <p className="count" data-testid="invoice-count">
        {rows.length} de {total}
      </p>
      {state.guided?.phase === 'running' && (
        <p className="count" data-testid="guided-progress">
          Relacionando con el banco · {state.guided.step} de {state.guided.order.length}
        </p>
      )}
      {rows.length === 0 ? (
        <div className="empty">
          <p>Ninguna factura coincide con estos filtros.</p>
          <button type="button" className="btn quiet" onClick={() => setInvoiceFilters(EMPTY_INVOICE_FILTERS)}>
            Limpiar filtros
          </button>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="invoice-table">
            <colgroup>
              <col className="col-folio" />
              <col className="col-name" />
              <col className="col-rfc" />
              <col className="col-uso" />
              <col className="col-date" />
              <col className="col-forma" />
              <col className="col-metodo" />
              <col className="col-money" />
              <col className="col-menu" />
            </colgroup>
            <thead>
              <tr>
                <th>Folio</th>
                <th>Razón social o apodo</th>
                <th>RFC</th>
                <th title="Uso de CFDI">Uso</th>
                <th>Fecha</th>
                <th title="Forma de pago">Forma</th>
                <th>Método</th>
                <th className="num">Monto</th>
                <th className="col-menu">
                  <span className="clip-label">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((invoice) => {
                const flow = visibleFlow(invoice, state.applications, guided)
                const fresh = freshIds.has(invoice.id)
                const party = listName(invoice, state.nicknames, state.partyProfiles)
                return (
                  <tr
                    key={invoice.id}
                    className={`click${fresh ? ' fresh' : ''}`}
                    data-guided-id={invoice.id}
                    onClick={() => openDetail({ type: 'invoice', id: invoice.id })}
                  >
                    <td>
                      <strong>{invoice.folio}</strong>
                    </td>
                    <td className="col-name" title={party.title}>
                      <span className="cell-clip">{party.text}</span>
                    </td>
                    <td className="col-rfc" title={invoice.rfc}>
                      {invoice.rfc}
                    </td>
                    <td title={usoLabel(invoice.usoCfdi)}>{invoice.usoCfdi}</td>
                    <td>{formatDate(invoice.issueDate)}</td>
                    <td title={formaLabel(invoice.formaPago)}>{formaCorta(invoice.formaPago)}</td>
                    <td>{invoice.metodo}</td>
                    <td className="num">{money(invoice.total)}</td>
                    <td className="col-menu">
                      <RowMenu
                        folio={invoice.folio}
                        open={menuId === invoice.id}
                        flow={flow}
                        fresh={fresh}
                        onToggle={() => setMenuId((current) => (current === invoice.id ? null : invoice.id))}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Unmatched({
  invoices,
  movements,
  onInvoice,
  onMovement,
}: {
  invoices: ReturnType<typeof invoicesWithoutRelation>
  movements: Movement[]
  onInvoice: (id: string) => void
  onMovement: (movement: Movement) => void
}) {
  return (
    <section className="unmatched loose-panel" data-testid="sin-relacion">
      <div className="unmatched-cols">
        <div>
          <h3>Facturas sin relación</h3>
          <ul>
            {invoices.map((invoice) => (
              <li key={invoice.id}>
                <button type="button" onClick={() => onInvoice(invoice.id)}>
                  <strong>{invoice.folio}</strong>
                  <span>
                    {invoice.name} · {money(invoice.total)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Movimientos sin relación</h3>
          <ul>
            {movements.map((movement) => (
              <li key={movement.id}>
                <button type="button" onClick={() => onMovement(movement)}>
                  <strong>{formatDate(movement.date)}</strong>
                  <span>
                    {movement.concept} · {accountLabel(movement.accountId)} · {money(movement.cargo || movement.abono)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function InvoiceDetail({ id }: { id: string }) {
  const { state, closeDetail, openDetail, openReconcile, simulateComplemento, openPdf, downloadFile } = useStore()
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
  const docs = state.complementos.filter((item) => item.invoiceId === invoice.id)
  const applied = state.applications
    .filter((item) => item.invoiceId === invoice.id)
    .map((item) => ({ item, movement: state.movements.find((movement) => movement.id === item.movementId) }))
    .filter((entry) => entry.movement)
  const suggestion = state.movements.find((movement) => movement.reconciliation === 'por_revisar' && movement.suggestionIds.includes(invoice.id))
  const printed = invoicePdf(invoice)
  const flow = invoiceFlow(invoice, state.applications)

  return (
    <div className="page detail">
      <button type="button" className="btn quiet" onClick={closeDetail}>
        {state.detailBack?.detail?.type === 'movement'
          ? '← Volver al movimiento'
          : state.detailBack?.detail?.type === 'party'
            ? '← Volver'
            : '← Volver a facturas'}
      </button>
      <h1>
        {invoice.folio}
        {invoice.vigencia === 'cancelado' ? <span className="muted"> · Cancelada</span> : null}
      </h1>
      <PartyLines name={invoice.name} />
      <p>
        {usoLabel(invoice.usoCfdi)} · {formaLabel(invoice.formaPago)} · {invoice.metodo}
      </p>
      <div className="detail-strip">
        {flow.steps.map((step) => (
          <span key={step.key} className="detail-step">
            <StatusDot done={step.done} fresh={false} label={STEP_LABEL[step.key]} detail={step.text} />
            <span className="muted">{STEP_LABEL[step.key]}</span>
          </span>
        ))}
        {flow.complete && <span className="complete">Completo</span>}
      </div>
      <p className="muted uuid">UUID {invoice.uuid}</p>
      <div className="sentences">
        {invoiceSentences(invoice, state.invoices, state.movements, state.applications, state.complementos).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {applied.length > 0 && (
        <div className="stack">
          <h2>Movimientos aplicados</h2>
          {applied.map((entry) => (
            <button key={entry.item.id} type="button" className="link" onClick={() => openDetail({ type: 'movement', id: entry.movement!.id })}>
              Ver movimiento del {formatDate(entry.movement!.date)} · {money(entry.item.amount)}
            </button>
          ))}
        </div>
      )}
      {suggestion && (
        <button type="button" className="btn primary" onClick={() => openReconcile(suggestion.id)}>
          Revisar coincidencia
        </button>
      )}
      <div className="stack">
        <h2>Documentos de muestra</h2>
        <article className="doc-card">
          <div>
            <strong>Representación impresa</strong>
            <p>MUESTRA · SIN VALIDEZ OFICIAL</p>
          </div>
          <div className="doc-actions">
            <button type="button" className="btn primary" onClick={() => openPdf(printed, `Factura ${invoice.folio}`)}>
              Ver PDF
            </button>
            <button type="button" className="btn quiet" onClick={() => downloadFile(printed)}>
              Descargar
            </button>
          </div>
        </article>
        {docs.map((doc) => {
          const file = complementoPdf(invoice, doc)
          return (
            <article key={doc.id} className="doc-card">
              <div>
                <strong>Complemento {doc.folio}</strong>
                <p>
                  {formatDate(doc.fecha)} · {money(doc.amount)}
                </p>
              </div>
              <div className="doc-actions">
                <button type="button" className="btn primary" onClick={() => openPdf(file, `Complemento ${invoice.folio}`)}>
                  Ver PDF
                </button>
                <button type="button" className="btn quiet" onClick={() => downloadFile(file)}>
                  Descargar
                </button>
              </div>
            </article>
          )
        })}
        {invoice.complemento === 'pendiente' && (
          <button type="button" className="btn primary" onClick={() => simulateComplemento(invoice.id)}>
            Simular llegada del complemento
          </button>
        )}
      </div>
    </div>
  )
}
