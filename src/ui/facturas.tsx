import { useEffect, useState } from 'react'
import { ACCOUNTS, accountLabel, formaCorta, formaLabel, partyByName, partyByRfc, usoLabel } from '../catalog'
import {
  attentionItems,
  filterInvoices,
  invoiceCandidates,
  invoicesWithoutRelation,
  movementRemaining,
  movementsWithoutRelation,
  partiesFor,
  paymentOf,
  paymentStatus,
  pendingBalance,
  visibleFlow,
} from '../domain'
import { formatDate, money } from '../format'
import { EMPTY_INVOICE_FILTERS, useStore } from '../store'
import { complementoPdf, invoicePdf, invoiceXml } from '../pdf'
import type { FlowStep } from '../domain'
import type { Invoice, Movement, PartyNickname, PartyProfile } from '../types'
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

export function Facturas() {
  const { state, setInvoiceTab, setInvoiceFilters, openDetail, openReconcile, navigate } = useStore()
  const guided = state.guided
  const freshIds = new Set(guided?.phase === 'running' ? guided.order.slice(Math.max(0, guided.step - 8), guided.step) : [])
  const [looseOpen, setLooseOpen] = useState(false)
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
                  <span className="clip-label">Estado</span>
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
                      <div className="status-row">
                        {flow.steps.map((step) => (
                          <StatusDot
                            key={step.key}
                            done={step.done}
                            fresh={fresh && step.done}
                            label={STEP_LABEL[step.key]}
                            detail={step.text}
                          />
                        ))}
                      </div>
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

function InvoiceDetail({ id }: { id: string }) {
  const { state, closeDetail, confirmReconcile, undoReconcile, openPdf, downloadFile } = useStore()
  const [menu, setMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [openConcept, setOpenConcept] = useState<string | null>(null)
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
  const candidates = invoiceCandidates(invoice, state.movements, state.invoices, state.applications)
  const selected = candidates.find((item) => item.selectable && item.movement.id === picked) ?? candidates.find((item) => item.selectable)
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
  const pill = invoice.vigencia === 'cancelado' ? 'Cancelada' : status === 'pagada' ? 'Conciliada' : 'Vigente'
  const take = selected ? Math.min(movementRemaining(selected.movement, state.applications), pending) : 0
  const after = pending - take
  const actionLabel = after > 0 ? `Aplicar parcialidad · queda ${money(after)}` : 'Conciliar factura'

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

  return (
    <div className="page sat-detail">
      <button type="button" className="sat-back" onClick={closeDetail}>
        ← {state.detailBack?.detail?.type === 'movement' ? 'Volver al movimiento' : state.detailBack?.detail?.type === 'party' ? 'Volver' : 'Volver a facturas'}
      </button>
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
        </div>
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
          <dd>{money(invoice.total)} MXN</dd>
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
      </dl>
      {hasComplement && (
        <div className="sat-strips">
          {docs.map((doc) => (
            <div key={doc.id} className="sat-strip">
              <p>
                <strong>{doc.folio}</strong>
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
      )}
      {(hasComplement ? applied.length > 0 : true) && <hr className="sat-rule" />}
      {(hasComplement ? applied.length > 0 : true) && (
      <section className="sat-bank">
        {hasComplement ? (
          <>
            <h2>Movimientos conciliados</h2>
            <p className="sat-sub">Quedaron conciliados automáticamente con el complemento.</p>
          </>
        ) : (
          <>
            <h2>Posibles movimientos bancarios</h2>
            {candidates.length > 0 ? (
              <p className="sat-sub">
                Encontramos {candidates.length} {candidates.length === 1 ? 'movimiento que puede coincidir' : 'movimientos que pueden coincidir'} con esta factura.
              </p>
            ) : applied.length === 0 ? (
              <p className="sat-sub">Aún no llega este pago al banco.</p>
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
        {!hasComplement && candidates.length > 0 && (
          <ul className="sat-moves">
            {candidates.map((candidate) => {
              const full = `${candidate.movement.concept}${candidate.movement.reference ? ` · ${candidate.movement.reference}` : ''}`
              const opened = openConcept === candidate.movement.id
              const amount = candidate.selectable ? movementRemaining(candidate.movement, state.applications) : paymentOf(candidate.movement)
              return (
                <li key={candidate.movement.id} className="sat-move">
                  <label className="sat-move-main">
                    <input
                      type="radio"
                      name={`mov-${invoice.id}`}
                      checked={selected?.movement.id === candidate.movement.id}
                      disabled={!candidate.selectable}
                      onChange={() => setPicked(candidate.movement.id)}
                    />
                    <span>
                      <strong>{accountLine(candidate.movement.accountId, candidate.movement.concept)}</strong>
                      <button
                        type="button"
                        className={`sat-concept${opened ? ' open' : ''}`}
                        title={full}
                        onClick={(event) => {
                          event.preventDefault()
                          setOpenConcept(opened ? null : candidate.movement.id)
                        }}
                      >
                        {full}
                      </button>
                    </span>
                    <span>{formatDate(candidate.movement.date)}</span>
                    <span className="sat-amt">{money(amount)} MXN</span>
                  </label>
                  <div className="sat-tags">
                    <span>{movementKind(candidate.movement.concept)}</span>
                    {candidate.reasons.length > 0 && <span className="why">{candidate.reasons.join(' · ')}</span>}
                    {candidate.usedFolios.length > 0 && <span className="used">Usado en {candidate.usedFolios.join(', ')}</span>}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {!hasComplement && selected && pending > 0 && (
          <button type="button" className="btn sat-go" onClick={() => confirmReconcile(selected.movement.id, [invoice.id])}>
            {actionLabel}
          </button>
        )}
      </section>
      )}
    </div>
  )
}
