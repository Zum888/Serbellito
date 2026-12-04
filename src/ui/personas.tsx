import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import { categoryByValue, categoryPath } from '../categories'
import {
  ACCOUNTS,
  CUSTOMERS,
  SUPPLIERS,
  categoryLabel,
  partyByRfc,
  partyMatches,
  usoLabel,
  type Party,
} from '../catalog'
import { listStatus, partyLedgers, partyMovements, pendingBalance } from '../domain'
import type { InvoiceListStatus } from '../domain'
import { formatDate, money, norm } from '../format'
import { useStore } from '../store'
import type { Application, Invoice, Movement, PartyNickname, PartyProfile } from '../types'
import { InvoiceDetail } from './facturas'
import { MxDate } from './fields'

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

function shortLine(rfc: string, razon: string, profiles: PartyProfile[], nicknames: PartyNickname[]): string {
  const apodo = nicknameOf(rfc, nicknames)?.apodo.trim() ?? ''
  const sub = shownParty(rfc, profiles)?.subnombre.trim() ?? ''
  const candidate = apodo || sub
  if (!candidate || candidate.toLocaleLowerCase('es-MX') === razon.toLocaleLowerCase('es-MX')) return '—'
  return candidate
}

function PartyList({ onTour }: { onTour: () => void }) {
  const { state, openDetail } = useStore()
  const [tab, setTab] = useState<'todos' | 'ingresos' | 'egresos'>('todos')
  const [query, setQuery] = useState('')
  const rows = useMemo(() => {
    const map = new Map<string, { rfc: string; name: string; facturado: number; pendiente: number }>()
    for (const invoice of state.invoices) {
      if (invoice.vigencia !== 'vigente') continue
      if (tab === 'ingresos' && invoice.direction !== 'emitida') continue
      if (tab === 'egresos' && invoice.direction !== 'recibida') continue
      const current = map.get(invoice.rfc) ?? { rfc: invoice.rfc, name: invoice.name, facturado: 0, pendiente: 0 }
      current.facturado += invoice.total
      current.pendiente += pendingBalance(invoice, state.applications)
      map.set(invoice.rfc, current)
    }
    const q = norm(query)
    return [...map.values()]
      .filter((row) => {
        if (!q) return true
        const party = shownParty(row.rfc, state.partyProfiles)
        const nick = nicknameOf(row.rfc, state.nicknames)
        if (party && partyMatches(party, query)) return true
        return norm(`${nick?.apodo ?? ''} ${row.name} ${row.rfc}`).includes(q)
      })
      .sort((a, b) => legalName(a.rfc, a.name, state.partyProfiles).localeCompare(legalName(b.rfc, b.name, state.partyProfiles), 'es-MX'))
  }, [query, state.applications, state.invoices, state.nicknames, state.partyProfiles, tab])

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Directorio</h1>
          <p className="muted">Lo que falta por cobrar o por pagar, a partir de las facturas y del RFC.</p>
        </div>
        <button type="button" className="btn quiet" data-testid="poner-apodos" onClick={onTour}>
          Poner apodos
        </button>
      </header>
      <div className="dir-tools">
        <div className="tabs">
          <button type="button" className={tab === 'todos' ? 'on' : ''} onClick={() => setTab('todos')}>
            Todos
          </button>
          <button type="button" className={tab === 'ingresos' ? 'on' : ''} onClick={() => setTab('ingresos')}>
            Ingresos
          </button>
          <button type="button" className={tab === 'egresos' ? 'on' : ''} onClick={() => setTab('egresos')}>
            Egresos
          </button>
        </div>
        <label className="dir-search">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="6" />
            <path d="M16 16l4 4" />
          </svg>
          <input value={query} placeholder="Nombre corto, razón social o RFC" onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {rows.length === 0 ? (
        <p className="empty">Nadie coincide.</p>
      ) : (
        <div className="table-wrap">
          <table className="dir-table">
            <thead>
              <tr>
                <th>Razón social</th>
                <th>RFC</th>
                <th className="num">Total facturado</th>
                <th className="num">Total sin conciliar</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const razon = legalName(row.rfc, row.name, state.partyProfiles)
                const corto = shortLine(row.rfc, razon, state.partyProfiles, state.nicknames)
                return (
                  <tr key={row.rfc} className="click" data-testid={`nick-${row.rfc}`} onClick={() => openDetail({ type: 'party', id: row.rfc })}>
                    <td>
                      <div className="dir-name">
                        <strong>{razon}</strong>
                        <span>{corto}</span>
                      </div>
                    </td>
                    <td className="dir-rfc">{row.rfc}</td>
                    <td className="num">{money(row.facturado)} MXN</td>
                    <td className="num">{money(row.pendiente)} MXN</td>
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
  cancelada: 'Cancelada',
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
  const [tab, setTab] = useState<'todo' | 'facturas' | 'movimientos'>('todo')
  const [invoiceFrom, setInvoiceFrom] = useState('')
  const [invoiceTo, setInvoiceTo] = useState('')
  const [moveFrom, setMoveFrom] = useState('')
  const [moveTo, setMoveTo] = useState('')
  const [invoiceQuery, setInvoiceQuery] = useState('')
  const [invoiceFilter, setInvoiceFilter] = useState<(typeof INVOICE_FILTERS)[number]['id']>('todas')
  const [invoiceMenu, setInvoiceMenu] = useState(false)
  const [moveQuery, setMoveQuery] = useState('')
  const [moveFilter, setMoveFilter] = useState<(typeof MOVE_FILTERS)[number]['id']>('todas')
  const [moveMenu, setMoveMenu] = useState(false)
  const [dateDesc, setDateDesc] = useState(true)
  const [panelId, setPanelId] = useState<string | null>(null)
  useEffect(() => {
    if (tab === 'todo') return
    document.getElementById(tab === 'facturas' ? 'party-facturas' : 'party-movimientos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [tab])
  if (!party) {
    return (
      <div className="page">
        <button type="button" className="party-back" onClick={closeDetail}>
          ← Directorio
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
  const treeChoices = state.categoryNodes.filter((node) => node.side === side)
  const choices = treeChoices.map((node) => node.id)
  if (rule && !choices.includes(rule.category) && !treeChoices.some((node) => node.name === rule.category)) choices.unshift(rule.category)
  const selected = picked || rule?.category || choices[0] || ''
  const choiceLabel = (value: string) => {
    const node = categoryByValue(state.categoryNodes, value)
    return node ? categoryPath(state.categoryNodes, node.id) : categoryLabel(value)
  }
  const invoices = state.invoices
    .filter((invoice) => invoice.rfc === rfc || invoice.name === party.name)
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || a.folio.localeCompare(b.folio, 'es-MX'))
  const vigentes = invoices.filter((invoice) => invoice.vigencia === 'vigente')
  const facturado = vigentes.reduce((sum, invoice) => sum + invoice.total, 0)
  const porConciliar = vigentes.reduce((sum, invoice) => sum + pendingBalance(invoice, state.applications), 0)
  const conciliado = Math.max(0, facturado - porConciliar)
  const doneRatio = facturado > 0 ? conciliado / facturado : 0
  const movements = partyMovements(rfc, state.movements, state.invoices, state.applications)
  const invoiceRows = invoices.filter((invoice) => {
    const cancelled = invoice.vigencia === 'cancelado'
    if (invoiceFilter !== 'todas' && cancelled) return false
    const status = listStatus(invoice, state.movements, state.applications)
    if (invoiceFilter !== 'todas' && status !== invoiceFilter) return false
    if (invoiceFrom && invoice.issueDate < invoiceFrom) return false
    if (invoiceTo && invoice.issueDate > invoiceTo) return false
    const uso = usoLine(invoice.usoCfdi)
    return textHits(invoiceQuery, `${invoice.folio} ${uso} ${invoice.metodo} ${money(invoice.total)}`)
  })
  const shownInvoices = dateDesc ? invoiceRows : [...invoiceRows].reverse()
  const moveRows = movements.filter((movement) => {
    const status = moveStatus(movement, state.applications)
    if (moveFilter !== 'todas' && status !== moveFilter) return false
    if (moveFrom && movement.date < moveFrom) return false
    if (moveTo && movement.date > moveTo) return false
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
          ← Directorio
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
            <p className="muted">{rule ? `Siempre: ${choiceLabel(rule.category)}` : 'Todavía no hay una regla para este RFC.'}</p>
            <div className="rule-grid">
              <label className="field">
                <span>Usar</span>
                <select value={selected} onChange={(event) => setPicked(event.target.value)}>
                  {choices.map((category) => (
                    <option key={category} value={category}>
                      {choiceLabel(category)}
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
            <strong>{invoices.length}</strong>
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
          <button type="button" className={tab === 'todo' ? 'on' : ''} onClick={() => setTab('todo')}>
            Todo
          </button>
          <button type="button" className={tab === 'facturas' ? 'on' : ''} onClick={() => setTab('facturas')}>
            Facturas
          </button>
          <button type="button" className={tab === 'movimientos' ? 'on' : ''} onClick={() => setTab('movimientos')}>
            Movimientos bancarios
          </button>
        </div>
        {tab !== 'movimientos' && (
        <section id="party-facturas" className={tab === 'facturas' ? 'party-section lit' : 'party-section'}>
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
                <MxDate label="Desde" value={invoiceFrom} onChange={setInvoiceFrom} />
                <MxDate label="Hasta" value={invoiceTo} onChange={setInvoiceTo} />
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
                      const cancelled = invoice.vigencia === 'cancelado'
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
                            <span className={`estado ${cancelled ? 'cancelada' : status}`}>
                              {!cancelled && status === 'conciliada' && <i aria-hidden="true">✓</i>}
                              {cancelled ? 'Cancelada' : PARTY_STATUS[status]}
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
        {tab !== 'facturas' && (
          <section id="party-movimientos" className={tab === 'movimientos' ? 'party-section lit' : 'party-section'}>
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
                <MxDate label="Desde" value={moveFrom} onChange={setMoveFrom} />
                <MxDate label="Hasta" value={moveTo} onChange={setMoveTo} />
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
                          <td className="party-desc" title={movement.reference ? `${movement.concept} · ${movement.reference}` : movement.concept}>
                            {movement.reference ? `${movement.concept} · ${movement.reference}` : movement.concept}
                          </td>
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
