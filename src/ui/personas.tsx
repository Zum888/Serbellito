import { useMemo, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import {
  ACCOUNTS,
  CUSTOMERS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  SUPPLIERS,
  categoryLabel,
  partyByRfc,
  partyMatches,
  usoLabel,
  type Party,
} from '../catalog'
import { listStatus, movementRfc, partyLedgers, partyMovements, pendingBalance } from '../domain'
import type { InvoiceListStatus } from '../domain'
import { formatDate, money, norm } from '../format'
import { SEED } from '../seed'
import { useStore } from '../store'
import type { Application, Invoice, Movement, PartyNickname, PartyProfile } from '../types'
import { InvoiceDetail } from './facturas'

const demoRfcs = new Set(SEED.invoices.map((invoice) => invoice.rfc))
for (const movement of SEED.movements) {
  const rfc = movementRfc(movement, SEED.invoices, SEED.applications)
  if (rfc) demoRfcs.add(rfc)
}

function justArrived(rfc: string, nicknames: PartyNickname[]): boolean {
  return !demoRfcs.has(rfc) && !nicknameOf(rfc, nicknames)
}

function shownParty(rfc: string, profiles: PartyProfile[]): Party | undefined {
  const base = partyByRfc(rfc)
  if (!base) return undefined
  const edit = profiles.find((item) => item.rfc === rfc)
  if (!edit) return base
  return { ...base, razonSocial: edit.razonSocial, nombreComercial: edit.nombreComercial, subnombre: edit.subnombre }
}

function legalName(rfc: string, fallback: string, profiles: PartyProfile[]): string {
  return shownParty(rfc, profiles)?.razonSocial || fallback
}

function nicknameOf(rfc: string, nicknames: PartyNickname[]): PartyNickname | undefined {
  return nicknames.find((item) => item.rfc === rfc)
}

export function Personas() {
  const { state } = useStore()
  const [tour, setTour] = useState(false)
  if (state.detail?.type === 'party') return <PartyDetail rfc={state.detail.id} />
  if (tour) return <NicknameTour onClose={() => setTour(false)} />
  return <PartyList onTour={() => setTour(true)} />
}

function PartyList({ onTour }: { onTour: () => void }) {
  const { state } = useStore()
  const [tab, setTab] = useState<'clientes' | 'proveedores'>('clientes')
  const [query, setQuery] = useState('')
  const direction = tab === 'clientes' ? 'emitida' : 'recibida'
  const rows = useMemo(() => {
    const q = norm(query)
    return partyLedgers(state.invoices, state.applications, direction).filter((row) => {
      if (!q) return true
      const party = shownParty(row.rfc, state.partyProfiles)
      const nick = nicknameOf(row.rfc, state.nicknames)
      if (party && partyMatches(party, query)) return true
      return norm(`${nick?.apodo ?? ''} ${row.name} ${row.rfc}`).includes(q)
    })
  }, [direction, query, state.applications, state.invoices, state.nicknames, state.partyProfiles])

  return (
    <div className="page people">
      <header className="page-head">
        <div>
          <h1>Clientes y proveedores</h1>
          <p className="muted">El apodo es el nombre con el que tú los reconoces.</p>
        </div>
        <button type="button" className="nick-primary" data-testid="poner-apodos" onClick={onTour}>
          Poner apodos
        </button>
      </header>
      <div className="tabs">
        <button type="button" className={tab === 'clientes' ? 'on' : ''} onClick={() => setTab('clientes')}>
          Clientes
        </button>
        <button type="button" className={tab === 'proveedores' ? 'on' : ''} onClick={() => setTab('proveedores')}>
          Proveedores
        </button>
      </div>
      <label className="field grow cat-search">
        <span>Buscar</span>
        <input value={query} placeholder="Apodo, razón social o RFC" onChange={(event) => setQuery(event.target.value)} />
      </label>
      {rows.length === 0 ? (
        <p className="empty">Nadie coincide.</p>
      ) : (
        <ul className="nick-list">
          {rows.map((row) => (
            <PartyNick
              key={row.rfc}
              rfc={row.rfc}
              legal={legalName(row.rfc, row.name, state.partyProfiles)}
              asking={justArrived(row.rfc, state.nicknames)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function PartyNick({ rfc, legal, asking }: { rfc: string; legal: string; asking: boolean }) {
  const { state, saveNickname, openDetail } = useStore()
  const record = nicknameOf(rfc, state.nicknames)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(record?.apodo ?? '')
  const firstTime = asking && !record
  const hasApodo = Boolean(record?.apodo)
  const showEditor = firstTime || editing
  const shown = hasApodo ? record?.apodo ?? legal : legal

  function start(event: { preventDefault: () => void; stopPropagation: () => void }) {
    event.preventDefault()
    event.stopPropagation()
    if (!editing) setDraft(record?.apodo ?? '')
    setEditing(true)
  }

  function save(event: { preventDefault: () => void; stopPropagation: () => void }) {
    event.preventDefault()
    event.stopPropagation()
    const apodo = draft.trim()
    saveNickname(rfc, apodo, apodo.length === 0)
    setDraft(apodo)
    setEditing(false)
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      save(event)
    }
    if (event.key === 'Escape' && !firstTime) {
      event.preventDefault()
      setDraft(record?.apodo ?? '')
      setEditing(false)
    }
  }

  return (
    <li className="nick-row" data-testid={`nick-${rfc}`} onClick={() => openDetail({ type: 'party', id: rfc })}>
      <div className="nick-name">
        <strong>{shown}</strong>
        {hasApodo && (
          <>
            <span className="nick-sep" aria-hidden="true">·</span>
            <strong className="nick-legal">{legal}</strong>
          </>
        )}
        {!hasApodo && !showEditor && (
          <button type="button" className="nick-put" onClick={start}>
            poner apodo
          </button>
        )}
      </div>
      {hasApodo && <p className="nick-rfc">{rfc}</p>}
      {showEditor && (
        <div className="nick-edit" onClick={(event) => event.stopPropagation()}>
          {firstTime && <span className="nick-ask">¿Cómo le llamas?</span>}
          <input
            value={draft}
            aria-label={firstTime ? '¿Cómo le llamas?' : `Apodo de ${shown}`}
            placeholder="Apodo"
            autoFocus={editing && !firstTime}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKey}
          />
          <button type="button" className="nick-save" onClick={save}>
            Guardar
          </button>
          {firstTime && (
            <button
              type="button"
              className="nick-skip"
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                saveNickname(rfc, '', true)
                setDraft('')
                setEditing(false)
              }}
            >
              Saltar
            </button>
          )}
        </div>
      )}
    </li>
  )
}

function NicknameTour({ onClose }: { onClose: () => void }) {
  const { state, saveNickname } = useStore()
  const rows = useMemo(() => {
    const seen = new Map<string, string>()
    for (const direction of ['emitida', 'recibida'] as const) {
      for (const row of partyLedgers(state.invoices, state.applications, direction)) {
        if (!seen.has(row.rfc)) seen.set(row.rfc, legalName(row.rfc, row.name, state.partyProfiles))
      }
    }
    return [...seen.entries()]
      .map(([rfc, legal]) => ({ rfc, legal }))
      .sort((a, b) => a.legal.localeCompare(b.legal, 'es-MX'))
  }, [state.applications, state.invoices, state.partyProfiles])

  return (
    <div className="page people" data-testid="nick-tour">
      <header className="page-head">
        <div>
          <h1>Poner apodos</h1>
          <p className="muted">Un campo por empresa. Enter guarda. Sin el resto de la ficha.</p>
        </div>
        <button type="button" className="nick-primary" onClick={onClose}>
          Listo
        </button>
      </header>
      <ul className="nick-tour">
        {rows.map((row) => {
          const current = nicknameOf(row.rfc, state.nicknames)?.apodo ?? ''
          return (
            <li key={row.rfc}>
              <div>
                <span className="legal">{row.legal}</span>
                <input
                  name="apodo"
                  defaultValue={current}
                  placeholder="Apodo"
                  aria-label={`Apodo de ${row.legal}`}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    const apodo = event.currentTarget.value.trim()
                    if (apodo) saveNickname(row.rfc, apodo, false)
                  }}
                />
              </div>
              <span className="rfc">{row.rfc}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const PARTY_STATUS: Record<InvoiceListStatus, string> = {
  conciliada: 'Conciliada',
  por_confirmar: 'Por confirmar',
  sin_vincular: 'Sin vincular',
  sin_complemento: 'Sin complemento',
}

const INVOICE_FILTERS: { id: 'todas' | InvoiceListStatus; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'conciliada', label: 'Conciliadas' },
  { id: 'por_confirmar', label: 'Por confirmar' },
  { id: 'sin_vincular', label: 'Sin vincular' },
  { id: 'sin_complemento', label: 'Sin complemento' },
]

const MOVE_FILTERS: { id: 'todas' | 'conciliada' | 'por_confirmar' | 'sin_vincular'; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'conciliada', label: 'Conciliados' },
  { id: 'por_confirmar', label: 'Por confirmar' },
  { id: 'sin_vincular', label: 'Sin vincular' },
]

function usoLine(code: string): string {
  const label = usoLabel(code)
  if (label === code) return code
  return `${code} · ${label.slice(code.length).trim()}`
}

function bankName(accountId: string): string {
  return ACCOUNTS.find((item) => item.id === accountId)?.bank ?? 'Banco'
}

function moveStatus(movement: Movement, applications: Application[]): 'conciliada' | 'por_confirmar' | 'sin_vincular' {
  const linked = applications.some((item) => item.movementId === movement.id)
  if (linked && movement.reconciliation === 'confirmada') return 'conciliada'
  if (movement.reconciliation === 'por_revisar' || linked) return 'por_confirmar'
  return 'sin_vincular'
}

function moveLabel(status: 'conciliada' | 'por_confirmar' | 'sin_vincular'): string {
  if (status === 'conciliada') return 'Conciliado'
  if (status === 'por_confirmar') return 'Por confirmar'
  return 'Sin vincular'
}

function textHits(query: string, text: string): boolean {
  const q = norm(query.trim())
  if (!q) return true
  const digits = q.replace(/\D/g, '')
  return norm(text).includes(q) || (digits.length >= 2 && text.replace(/\D/g, '').includes(digits))
}

function needsReconcile(invoice: Invoice, movements: Movement[], applications: Application[]): boolean {
  if (invoice.vigencia === 'cancelado') return false
  const status = listStatus(invoice, movements, applications)
  return status === 'por_confirmar' || status === 'sin_vincular'
}

function PartyDetail({ rfc }: { rfc: string }) {
  const { state, closeDetail, saveNickname, saveProfile, saveRule, createCategory } = useStore()
  const party = shownParty(rfc, state.partyProfiles)
  const savedApodo = nicknameOf(rfc, state.nicknames)?.apodo.trim() ?? ''
  const [razonSocial, setRazonSocial] = useState(party?.razonSocial ?? '')
  const [nombreComercial, setNombreComercial] = useState(party?.nombreComercial ?? '')
  const [subnombre, setSubnombre] = useState(party?.subnombre ?? '')
  const [picked, setPicked] = useState('')
  const [freshName, setFreshName] = useState('')
  const [editingProfile, setEditingProfile] = useState(false)
  const [menu, setMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const [editingNick, setEditingNick] = useState(false)
  const [nickDraft, setNickDraft] = useState(savedApodo)
  const [tab, setTab] = useState<'facturas' | 'movimientos'>('facturas')
  const [invoiceQuery, setInvoiceQuery] = useState('')
  const [invoiceFilter, setInvoiceFilter] = useState<(typeof INVOICE_FILTERS)[number]['id']>('todas')
  const [invoiceMenu, setInvoiceMenu] = useState(false)
  const [moveQuery, setMoveQuery] = useState('')
  const [moveFilter, setMoveFilter] = useState<(typeof MOVE_FILTERS)[number]['id']>('todas')
  const [moveMenu, setMoveMenu] = useState(false)
  const [dateDesc, setDateDesc] = useState(true)
  const [panelId, setPanelId] = useState<string | null>(null)
  if (!party) {
    return (
      <div className="page">
        <button type="button" className="party-back" onClick={closeDetail}>
          ← Clientes y proveedores
        </button>
        <p>No encontré ese RFC.</p>
      </div>
    )
  }
  const razon = party.razonSocial
  const apodo = savedApodo
  const showApodo = Boolean(apodo) && apodo.toLocaleLowerCase('es-MX') !== razon.toLocaleLowerCase('es-MX')
  const tipo = CUSTOMERS.some((item) => item.rfc === rfc) && !SUPPLIERS.some((item) => item.rfc === rfc) ? 'Cliente' : 'Proveedor'
  const side: 'gasto' | 'ingreso' = tipo === 'Cliente' ? 'ingreso' : 'gasto'
  const rule = state.categoryRules.find((item) => item.rfc === rfc)
  const choices = [
    ...new Set([
      ...(side === 'gasto' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES),
      ...state.customCategories.filter((item) => item.side === side).map((item) => item.name),
      ...state.categoryRules.filter((item) => item.side === side).map((item) => item.category),
    ]),
  ]
  const selected = picked || rule?.category || choices[0] || ''
  const invoices = state.invoices
    .filter((invoice) => invoice.rfc === rfc && invoice.vigencia === 'vigente')
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || a.folio.localeCompare(b.folio, 'es-MX'))
  const vigentes = invoices
  const facturado = vigentes.reduce((sum, invoice) => sum + invoice.total, 0)
  const porConciliar = vigentes.reduce((sum, invoice) => sum + pendingBalance(invoice, state.applications), 0)
  const conciliado = Math.max(0, facturado - porConciliar)
  const doneRatio = facturado > 0 ? conciliado / facturado : 0
  const movements = partyMovements(rfc, state.movements, state.invoices, state.applications)
  const invoiceRows = invoices.filter((invoice) => {
    const status = listStatus(invoice, state.movements, state.applications)
    if (invoiceFilter !== 'todas' && status !== invoiceFilter) return false
    const uso = usoLine(invoice.usoCfdi)
    return textHits(invoiceQuery, `${invoice.folio} ${uso} ${invoice.metodo} ${money(invoice.total)}`)
  })
  const shownInvoices = dateDesc ? invoiceRows : [...invoiceRows].reverse()
  const moveRows = movements.filter((movement) => {
    const status = moveStatus(movement, state.applications)
    if (moveFilter !== 'todas' && status !== moveFilter) return false
    const amount = movement.cargo || movement.abono
    return textHits(moveQuery, `${movement.concept} ${bankName(movement.accountId)} ${money(amount)}`)
  })
  const panelIndex = shownInvoices.findIndex((invoice) => invoice.id === panelId)
  const nextPending = panelId
    ? shownInvoices.find((invoice, index) => index > panelIndex && needsReconcile(invoice, state.movements, state.applications)) ??
      shownInvoices.find((invoice) => invoice.id !== panelId && needsReconcile(invoice, state.movements, state.applications))
    : undefined

  function saveIdentity(event: FormEvent) {
    event.preventDefault()
    saveProfile({ rfc, razonSocial, nombreComercial, subnombre })
    setEditingProfile(false)
  }

  function saveAlways(event: FormEvent) {
    event.preventDefault()
    const created = freshName.trim()
    const category = created || selected
    if (!category) return
    if (created) createCategory(created, side)
    saveRule({ rfc, side, category })
    setFreshName('')
    setPicked(category)
  }

  function saveNick() {
    const next = nickDraft.trim()
    saveNickname(rfc, next, next.length === 0)
    setNickDraft(next)
    setEditingNick(false)
  }

  function onNickKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      saveNick()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setNickDraft(savedApodo)
      setEditingNick(false)
    }
  }

  function copyRfc() {
    const done = () => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    }
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(rfc).then(done).catch(done)
    else done()
    setMenu(false)
  }

  return (
    <div className={`facturas-split${panelId ? ' open' : ''}`}>
      <div className="page party-sheet" data-testid="party-detail">
        <button type="button" className="party-back" onClick={closeDetail}>
          ← Clientes y proveedores
        </button>
        <div className="party-idline">
          <div className="party-headname">
            {editingNick ? (
              <div className="party-nick">
                <input value={nickDraft} aria-label="Apodo" placeholder="Apodo" autoFocus onChange={(event) => setNickDraft(event.target.value)} onKeyDown={onNickKey} />
                <button type="button" className="party-check" aria-label="Guardar apodo" onMouseDown={(event) => event.preventDefault()} onClick={saveNick}>
                  ✓
                </button>
              </div>
            ) : (
              <>
                <h1>{showApodo ? apodo : razon}</h1>
                <button
                  type="button"
                  className="party-pencil"
                  aria-label="Editar apodo"
                  onClick={() => {
                    setNickDraft(savedApodo)
                    setEditingNick(true)
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 20h4l10.5-10.5-4-4L4 16v4zM13.5 6.5l4 4" />
                  </svg>
                </button>
                {showApodo && (
                  <>
                    <span className="nick-sep" aria-hidden="true">·</span>
                    <strong className="party-razon">{razon}</strong>
                  </>
                )}
              </>
            )}
          </div>
          <div className="party-actions">
            <button type="button" className="party-edit" onClick={() => setEditingProfile((value) => !value)}>
              Editar
            </button>
            <div className="party-drop">
              <button type="button" className="party-edit party-dots" aria-label="Más acciones" aria-expanded={menu} onClick={() => setMenu((value) => !value)}>
                ⋯
              </button>
              {menu && (
                <div className="sat-menu" role="menu">
                  <button type="button" onClick={copyRfc}>
                    {copied ? 'RFC copiado' : 'Copiar RFC'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        <p className="party-meta">
          <span>RFC</span> {party.rfc} · {tipo}
        </p>
        {editingProfile && (
          <form className="rule-form" onSubmit={saveIdentity}>
            <div className="rule-grid">
              <label className="field">
                <span>Razón social</span>
                <input value={razonSocial} onChange={(event) => setRazonSocial(event.target.value)} />
              </label>
              <label className="field">
                <span>Nombre comercial</span>
                <input value={nombreComercial} onChange={(event) => setNombreComercial(event.target.value)} />
              </label>
              <label className="field">
                <span>Subnombre</span>
                <input value={subnombre} onChange={(event) => setSubnombre(event.target.value)} />
              </label>
              <button type="submit" className="btn quiet">
                Guardar datos
              </button>
            </div>
          </form>
        )}
        {editingProfile && (
          <form className="rule-form" onSubmit={saveAlways}>
            <h2>{side === 'gasto' ? 'Categoría de gasto' : 'Concepto de ingreso'}</h2>
            <p className="muted">{rule ? `Siempre: ${categoryLabel(rule.category)}` : 'Todavía no hay una regla para este RFC.'}</p>
            <div className="rule-grid">
              <label className="field">
                <span>Usar</span>
                <select value={selected} onChange={(event) => setPicked(event.target.value)}>
                  {choices.map((category) => (
                    <option key={category} value={category}>
                      {categoryLabel(category)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>O una categoría nueva</span>
                <input value={freshName} placeholder={side === 'gasto' ? 'pago por construcción' : 'cobro de mostrador'} onChange={(event) => setFreshName(event.target.value)} />
              </label>
              <button type="submit" className="btn quiet">
                Usar siempre para este RFC
              </button>
            </div>
          </form>
        )}
        <div className="party-stats">
          <div className="party-stat">
            <span>Facturas</span>
            <strong>{vigentes.length}</strong>
          </div>
          <div className="party-stat">
            <span>Total facturado</span>
            <strong>{money(facturado)} MXN</strong>
          </div>
          <div className="party-stat">
            <span>Conciliado</span>
            <strong>{money(conciliado)} MXN</strong>
            <div className="party-meter green" aria-hidden="true">
              <i style={{ width: `${Math.round(doneRatio * 100)}%` }} />
            </div>
          </div>
          <div className="party-stat">
            <span>Por conciliar</span>
            <strong>{money(porConciliar)} MXN</strong>
            <div className="party-meter gray" aria-hidden="true">
              <i style={{ width: `${Math.round((1 - doneRatio) * 100)}%` }} />
            </div>
          </div>
        </div>
        <div className="tabs party-tabs">
          <button type="button" className={tab === 'facturas' ? 'on' : ''} onClick={() => setTab('facturas')}>
            Facturas
          </button>
          <button type="button" className={tab === 'movimientos' ? 'on' : ''} onClick={() => setTab('movimientos')}>
            Movimientos bancarios
          </button>
        </div>
        {tab === 'facturas' ? (
          <section>
            <div className="party-bar">
              <h2>Facturas ({shownInvoices.length})</h2>
              <div className="party-controls">
                <label className="party-search">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="11" cy="11" r="6" />
                    <path d="M16 16l4 4" />
                  </svg>
                  <input value={invoiceQuery} placeholder="Buscar por folio, monto o uso CFDI" onChange={(event) => setInvoiceQuery(event.target.value)} />
                </label>
                <FilterMenu label={INVOICE_FILTERS.find((item) => item.id === invoiceFilter)?.label ?? 'Todas'} open={invoiceMenu} onToggle={() => setInvoiceMenu((value) => !value)}>
                  {INVOICE_FILTERS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setInvoiceFilter(item.id)
                        setInvoiceMenu(false)
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </FilterMenu>
              </div>
            </div>
            {shownInvoices.length === 0 ? (
              <p className="muted">Ninguna factura coincide.</p>
            ) : (
              <div className="table-wrap">
                <table className={`party-table invoices${panelId ? ' compact' : ''}`}>
                  <thead>
                    <tr>
                      <th>Folio</th>
                      {!panelId && (
                        <th>
                          <button type="button" className="sort" onClick={() => setDateDesc((value) => !value)}>
                            Fecha {dateDesc ? '↓' : '↑'}
                          </button>
                        </th>
                      )}
                      {!panelId && <th>Uso CFDI</th>}
                      {!panelId && <th>Método</th>}
                      <th className="num">Monto</th>
                      {!panelId && <th className="col-mark">Banco</th>}
                      {!panelId && <th className="col-mark">Complemento</th>}
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownInvoices.map((invoice) => {
                      const status = listStatus(invoice, state.movements, state.applications)
                      const linked = state.applications.some((item) => item.invoiceId === invoice.id)
                      const suggested = state.movements.some((item) => item.reconciliation === 'por_revisar' && item.suggestionIds.includes(invoice.id))
                      const bank = linked ? 'green' : suggested ? 'amber' : 'dash'
                      const complement = invoice.complemento === 'recibido' ? 'green' : 'dash'
                      const uso = usoLine(invoice.usoCfdi)
                      return (
                        <tr key={invoice.id} className={`click${panelId === invoice.id ? ' selected' : ''}`} onClick={() => setPanelId(invoice.id)}>
                          <td>
                            <strong>{invoice.folio}</strong>
                          </td>
                          {!panelId && <td>{formatDate(invoice.issueDate)}</td>}
                          {!panelId && (
                            <td className="col-uso" title={uso}>
                              <span className="cell-clip">{uso}</span>
                            </td>
                          )}
                          {!panelId && (
                            <td>
                              <span className="metodo-pill">{invoice.metodo}</span>
                            </td>
                          )}
                          <td className="num">{money(invoice.total)} MXN</td>
                          {!panelId && (
                            <td className="col-mark">{bank === 'dash' ? <span className="dash">—</span> : <i className={`mark ${bank}`} aria-hidden="true" />}</td>
                          )}
                          {!panelId && (
                            <td className="col-mark">
                              {complement === 'dash' ? <span className="dash">—</span> : <i className={`mark ${complement}`} aria-hidden="true" />}
                            </td>
                          )}
                          <td>
                            <span className={`estado ${status}`}>
                              {status === 'conciliada' && <i aria-hidden="true">✓</i>}
                              {PARTY_STATUS[status]}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section>
            <div className="party-bar">
              <h2>Movimientos bancarios ({moveRows.length})</h2>
              <div className="party-controls">
                <label className="party-search">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="11" cy="11" r="6" />
                    <path d="M16 16l4 4" />
                  </svg>
                  <input value={moveQuery} placeholder="Buscar por descripción o importe" onChange={(event) => setMoveQuery(event.target.value)} />
                </label>
                <FilterMenu label={MOVE_FILTERS.find((item) => item.id === moveFilter)?.label ?? 'Todas'} open={moveMenu} onToggle={() => setMoveMenu((value) => !value)}>
                  {MOVE_FILTERS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMoveFilter(item.id)
                        setMoveMenu(false)
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </FilterMenu>
              </div>
            </div>
            {moveRows.length === 0 ? (
              <p className="muted">Ningún movimiento coincide.</p>
            ) : (
              <div className="table-wrap">
                <table className="party-table moves">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Banco</th>
                      <th>Descripción</th>
                      <th className="num">Monto</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moveRows.map((movement) => {
                      const status = moveStatus(movement, state.applications)
                      const amount = movement.cargo || movement.abono
                      return (
                        <tr key={movement.id}>
                          <td>{formatDate(movement.date)}</td>
                          <td>{bankName(movement.accountId)}</td>
                          <td className="party-desc">{movement.concept}</td>
                          <td className="num">{money(amount)} MXN</td>
                          <td>
                            <span className={`estado ${status}`}>
                              {status === 'conciliada' && <i aria-hidden="true">✓</i>}
                              {moveLabel(status)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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

function FilterMenu({ label, open, onToggle, children }: { label: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="party-drop">
      <button type="button" className="party-filter" aria-expanded={open} onClick={onToggle}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 6h16l-6 7v5l-4 2v-7z" />
        </svg>
        {label}
      </button>
      {open && (
        <div className="sat-menu" role="menu">
          {children}
        </div>
      )}
    </div>
  )
}
