import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { categoryNode } from '../categories'
import type { CategoryNode, CategoryRule, Invoice } from '../types'
import { Glyph } from './categorias'

type Side = 'gasto' | 'ingreso'
type Zone = 'hero' | 'recent' | 'root' | 'mid' | 'leaf' | 'result'

type Change = { invoiceId: string; categoryId: string | null }

type Props = {
  invoice: Invoice
  invoices: Invoice[]
  nodes: CategoryNode[]
  recentIds: string[]
  rule: CategoryRule | null
  onChoose: (categoryId: string | null, rfcAll: boolean) => void
  onRestore: (changes: Change[], recentCategoryIds: string[], rule: { rfc: string; previous: CategoryRule | null } | null) => void
}

type Nav = {
  zone: Zone
  activeId: string | null
  rootId: string | null
  midId: string | null
}

type Undo = {
  changes: Change[]
  recent: string[]
  rule: CategoryRule | null | 'keep'
}

const SHORT_NAME: Record<string, string> = {
  'gas-flotilla': 'Flotilla',
  'gas-mantenimiento': 'Bodega y equipo',
  'ing-dev': 'Devoluciones',
}

const ROOT_TONE: Record<string, { bg: string; fg: string }> = {
  'ing-ventas': { bg: '#E5F4EA', fg: '#217A49' },
  'ing-fletes': { bg: '#E3F6F0', fg: '#1C7A62' },
  'ing-otros': { bg: '#EEF6E3', fg: '#5A8530' },
  'ing-dev': { bg: '#E4F3EA', fg: '#3B8A66' },
  'ing-servicios': { bg: '#F1F7E6', fg: '#6B8E3A' },
  'gas-costo': { bg: '#E7F0FB', fg: '#2F66B0' },
  'gas-operacion': { bg: '#E7F2FC', fg: '#2F78C9' },
  'gas-venta': { bg: '#E5F5F8', fg: '#2A7F9A' },
  'gas-admin': { bg: '#EEEFFA', fg: '#5563A8' },
  'gas-finanzas': { bg: '#E8EEF7', fg: '#46628F' },
  'gas-impuestos': { bg: '#E4F3F6', fg: '#2F7388' },
  'gas-viaticos': { bg: '#EAF3FB', fg: '#3E7EAE' },
  'gas-mantenimiento': { bg: '#E7F1F8', fg: '#3A7398' },
  'gas-importacion': { bg: '#E9F0FA', fg: '#4E6CA3' },
}

const PRODUCT_KEYS: Array<[RegExp, string]> = [
  [/di[eé]sel/i, '15101505'],
  [/gasolina/i, '15101506'],
  [/harina/i, '50161509'],
  [/flete|transporte/i, '78101802'],
  [/caja|empaque|papel|kraft/i, '24121503'],
  [/aceite|lubricante/i, '15121500'],
  [/refacci[oó]n|balero|banda|montacargas/i, '24101604'],
  [/abarrote|botana|dulce/i, '50161800'],
]

function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

function chainOf(nodes: CategoryNode[], id: string | null | undefined): CategoryNode[] {
  const chain: CategoryNode[] = []
  let current = categoryNode(nodes, id)
  while (current) {
    chain.unshift(current)
    current = categoryNode(nodes, current.parentId)
  }
  return chain
}

function rootOf(nodes: CategoryNode[], id: string | null | undefined): CategoryNode | undefined {
  return chainOf(nodes, id)[0]
}

function parentLine(nodes: CategoryNode[], id: string): string {
  return chainOf(nodes, id)
    .slice(0, -1)
    .map((node) => SHORT_NAME[node.id] ?? node.name)
    .join(' › ')
}

function pathOf(nodes: CategoryNode[], id: string): string {
  return chainOf(nodes, id).map((node) => node.name).join(' › ')
}

function toneFor(nodes: CategoryNode[], id: string | null | undefined, side: Side): { bg: string; fg: string } {
  const root = rootOf(nodes, id)
  if (root && ROOT_TONE[root.id]) return ROOT_TONE[root.id]
  return side === 'ingreso' ? { bg: '#E5F4EA', fg: '#217A49' } : { bg: '#E7F2FC', fg: '#2F78C9' }
}

function productKey(concept: string): string | null {
  for (const [pattern, key] of PRODUCT_KEYS) {
    if (pattern.test(concept)) return key
  }
  return null
}

function wordScore(token: string, word: string): number {
  if (word.includes(token)) return 80 - (word.length - token.length) + (word.startsWith(token) ? 24 : 0)
  if (token.length < 3) return 0
  let at = 0
  let score = 0
  let streak = 0
  for (let i = 0; i < word.length && at < token.length; i += 1) {
    if (word[i] !== token[at]) {
      streak = 0
      continue
    }
    streak += 1
    score += 2 + streak
    at += 1
  }
  if (at < token.length || token.length / word.length < 0.62) return 0
  return score
}

function fuzzyScore(query: string, text: string): number {
  const tokens = fold(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return 1
  const words = fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  let total = 0
  for (const token of tokens) {
    const best = words.reduce((score, word) => Math.max(score, wordScore(token, word)), 0)
    if (best === 0) return 0
    total += best
  }
  return total
}

function highlight(text: string, query: string): Array<{ text: string; hit: boolean }> {
  const words = fold(query).split(/\s+/).filter((word) => word.length > 1 || query.trim().length === 1)
  if (words.length === 0) return [{ text, hit: false }]
  const folded: string[] = []
  const map: number[] = []
  for (let i = 0; i < text.length; i += 1) {
    const piece = fold(text[i])
    for (const char of piece) {
      folded.push(char)
      map.push(i)
    }
  }
  const marks = new Array<boolean>(text.length).fill(false)
  const source = folded.join('')
  for (const word of words) {
    let from = 0
    while (from <= source.length) {
      const at = source.indexOf(word, from)
      if (at < 0) break
      const start = map[at]
      const end = map[at + word.length - 1]
      for (let i = start; i <= end; i += 1) marks[i] = true
      from = at + word.length
    }
  }
  const parts: Array<{ text: string; hit: boolean }> = []
  let buffer = ''
  let hit = marks[0] ?? false
  for (let i = 0; i < text.length; i += 1) {
    if ((marks[i] ?? false) !== hit) {
      parts.push({ text: buffer, hit })
      buffer = ''
      hit = marks[i] ?? false
    }
    buffer += text[i]
  }
  if (buffer) parts.push({ text: buffer, hit })
  return parts
}

function Mark({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlight(text, query).map((part, index) =>
        part.hit ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
      )}
    </>
  )
}

function primarySuggestion(invoice: Invoice, invoices: Invoice[], nodes: CategoryNode[], side: Side): CategoryNode | undefined {
  const counts = new Map<string, number>()
  for (const other of invoices) {
    if (other.rfc !== invoice.rfc || other.direction !== invoice.direction || !other.categoryId) continue
    const node = categoryNode(nodes, other.categoryId)
    if (!node || node.side !== side) continue
    counts.set(node.id, (counts.get(node.id) ?? 0) + 1)
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  return top ? categoryNode(nodes, top[0]) : undefined
}

function reasonFor(invoice: Invoice, invoices: Invoice[], node: CategoryNode): string {
  const count = invoices.filter((other) => other.rfc === invoice.rfc && other.direction === invoice.direction && other.categoryId === node.id).length
  const lead = count > 0 ? `Así se clasificaron ${count} ${count === 1 ? 'factura' : 'facturas'} de este RFC` : 'Coincide con el concepto de esta factura'
  const key = productKey(invoice.concept)
  return key ? `${lead} · Clave de producto ${key}` : lead
}

export function CategoryPick({ invoice, invoices, nodes, recentIds, rule, onChoose, onRestore }: Props) {
  const side: Side = invoice.direction === 'emitida' ? 'ingreso' : 'gasto'
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [nav, setNav] = useState<Nav>({ zone: 'hero', activeId: null, rootId: null, midId: null })
  const [undo, setUndo] = useState<Undo | null>(null)
  const [notice, setNotice] = useState(0)
  const [applied, setApplied] = useState<'all' | 'once'>('all')
  const [appliedCount, setAppliedCount] = useState(0)
  const [box, setBox] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)
  const current = categoryNode(nodes, invoice.categoryId)
  const tone = toneFor(nodes, current?.id, side)
  const tree = useMemo(() => nodes.filter((node) => node.side === side), [nodes, side])
  const suggestion = useMemo(() => primarySuggestion(invoice, invoices, nodes, side), [invoice, invoices, nodes, side])
  const recents = useMemo(
    () => recentIds.map((id) => categoryNode(nodes, id)).filter((node): node is CategoryNode => Boolean(node && node.side === side && node.id !== suggestion?.id)).slice(0, 4),
    [recentIds, nodes, side, suggestion],
  )
  const roots = useMemo(() => tree.filter((node) => !node.parentId), [tree])
  const mids = useMemo(() => tree.filter((node) => node.parentId === nav.rootId), [tree, nav.rootId])
  const leaves = useMemo(() => tree.filter((node) => node.parentId === nav.midId), [tree, nav.midId])
  const results = useMemo(() => {
    const q = query.trim()
    if (!q) return []
    return tree
      .map((node) => ({ node, score: fuzzyScore(q, pathOf(nodes, node.id)) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.node.name.localeCompare(b.node.name, 'es-MX'))
      .slice(0, 8)
      .map((item) => item.node)
  }, [nodes, query, tree])

  const live = useRef({ nav, query, suggestionId: suggestion?.id ?? null, recentIds: recents.map((node) => node.id), roots, mids, leaves, results, tree })
  live.current = { nav, query, suggestionId: suggestion?.id ?? null, recentIds: recents.map((node) => node.id), roots, mids, leaves, results, tree }
  const chooseRef = useRef<(id: string | null) => void>(() => {})
  const patchRef = useRef<(next: Nav) => void>(() => {})

  useEffect(() => {
    setOpen(false)
    setQuery('')
    setUndo(null)
    setNotice(0)
  }, [invoice.id])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(0), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => searchRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open || !query.trim()) return
    setNav((current) => {
      const next = { ...current, zone: 'result' as const, activeId: results[0]?.id ?? null }
      live.current = { ...live.current, nav: next }
      return next
    })
  }, [open, query, results])

  useEffect(() => {
    if (!open) return
    function place() {
      const chip = rootRef.current
      const panel = chip?.closest('.invoice-panel') ?? chip?.closest('.page')
      if (!chip || !panel) return
      const chipBox = chip.getBoundingClientRect()
      const panelBox = panel.getBoundingClientRect()
      const width = Math.max(480, panelBox.width - 28)
      const left = panelBox.left + 14
      const top = chipBox.bottom + 8
      const maxHeight = Math.min(window.innerHeight - top - 12, panelBox.bottom - top - 10)
      setBox({ top, left, width, maxHeight })
    }
    place()
    const scroller = rootRef.current?.closest('.panel-scroll')
    scroller?.addEventListener('scroll', place)
    window.addEventListener('resize', place)
    return () => {
      scroller?.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function kids(parentId: string | null): CategoryNode[] {
      return live.current.tree.filter((node) => node.parentId === parentId)
    }
    function onPointer(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (rootRef.current?.contains(target) || popRef.current?.contains(target)) return
      setOpen(false)
    }
    function moveList(ids: string[], currentId: string | null, step: number): string | null {
      if (ids.length === 0) return currentId
      const index = ids.indexOf(currentId ?? '')
      if (index < 0) return step > 0 ? ids[0] : ids[ids.length - 1]
      return ids[(index + step + ids.length) % ids.length]
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        return
      }
      const typing = event.target instanceof HTMLInputElement && live.current.query.trim().length > 0
      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && typing) return
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      const state = live.current
      if (state.query.trim()) {
        const ids = state.results.map((node) => node.id)
        if (event.key === 'Enter') {
          const id = state.nav.activeId && ids.includes(state.nav.activeId) ? state.nav.activeId : ids[0]
          if (id) chooseRef.current(id)
          return
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const activeId = moveList(ids, state.nav.activeId, event.key === 'ArrowDown' ? 1 : -1)
          patchRef.current({ ...state.nav, zone: 'result', activeId })
        }
        return
      }
      const { nav: cursor } = state
      if (event.key === 'Enter') {
        const id = cursor.zone === 'hero' ? state.suggestionId : cursor.activeId
        if (id) chooseRef.current(id)
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const step = event.key === 'ArrowDown' ? 1 : -1
        if (cursor.zone === 'hero') {
          if (step < 0) return
          if (state.recentIds.length) patchRef.current({ ...cursor, zone: 'recent', activeId: state.recentIds[0] })
          else if (state.roots[0]) patchRef.current({ ...cursor, zone: 'root', activeId: cursor.rootId ?? state.roots[0].id })
          return
        }
        if (cursor.zone === 'recent') {
          const index = state.recentIds.indexOf(cursor.activeId ?? '')
          if (step < 0 && index <= 0) {
            patchRef.current({ ...cursor, zone: 'hero', activeId: state.suggestionId })
            return
          }
          if (step > 0 && index === state.recentIds.length - 1) {
            patchRef.current({ ...cursor, zone: 'root', activeId: cursor.rootId ?? state.roots[0]?.id ?? null })
            return
          }
          patchRef.current({ ...cursor, activeId: moveList(state.recentIds, cursor.activeId, step) })
          return
        }
        if (cursor.zone === 'root') {
          const activeId = moveList(state.roots.map((node) => node.id), cursor.activeId ?? cursor.rootId, step)
          const firstMid = kids(activeId)[0]
          patchRef.current({ ...cursor, zone: 'root', activeId, rootId: activeId, midId: firstMid?.id ?? null })
          return
        }
        if (cursor.zone === 'mid') {
          const activeId = moveList(state.mids.map((node) => node.id), cursor.activeId ?? cursor.midId, step)
          patchRef.current({ ...cursor, zone: 'mid', activeId, midId: activeId })
          return
        }
        const activeId = moveList(state.leaves.map((node) => node.id), cursor.activeId, step)
        patchRef.current({ ...cursor, zone: 'leaf', activeId })
        return
      }
      if (event.key === 'ArrowRight') {
        if (cursor.zone === 'hero' || cursor.zone === 'recent' || cursor.zone === 'root') {
          const midsNow = kids(cursor.rootId)
          const mid = midsNow.find((node) => node.id === cursor.midId) ?? midsNow[0]
          if (mid) patchRef.current({ ...cursor, zone: 'mid', activeId: mid.id, midId: mid.id })
          return
        }
        if (cursor.zone === 'mid') {
          const leaf = kids(cursor.midId)[0]
          if (leaf) patchRef.current({ ...cursor, zone: 'leaf', activeId: leaf.id })
        }
        return
      }
      if (cursor.zone === 'leaf') patchRef.current({ ...cursor, zone: 'mid', activeId: cursor.midId })
      else if (cursor.zone === 'mid') patchRef.current({ ...cursor, zone: 'root', activeId: cursor.rootId })
      else if (cursor.zone === 'root' && state.suggestionId) patchRef.current({ ...cursor, zone: 'hero', activeId: state.suggestionId })
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  function patch(next: Nav) {
    live.current = { ...live.current, nav: next }
    setNav(next)
  }
  patchRef.current = patch

  function assignableId(): string | null {
    const picked = query.trim()
      ? results.some((node) => node.id === nav.activeId) ? nav.activeId : results[0]?.id ?? null
      : nav.zone === 'hero' ? suggestion?.id ?? null : nav.activeId
    if (!picked || tree.some((node) => node.parentId === picked)) return null
    return picked
  }

  function choose(categoryId: string | null, once = false) {
    const applyAll = Boolean(categoryId) && !once
    const targets = applyAll
      ? invoices.filter((item) => item.rfc === invoice.rfc && item.direction === invoice.direction)
      : [invoice]
    const snapshot: Undo = {
      changes: targets.map((item) => ({ invoiceId: item.id, categoryId: item.categoryId ?? null })),
      recent: recentIds,
      rule: applyAll ? rule : 'keep',
    }
    onChoose(categoryId, applyAll)
    if (categoryId) {
      setUndo(snapshot)
      setApplied(once ? 'once' : 'all')
      setAppliedCount(targets.length)
      setNotice((value) => value + 1)
    }
    setOpen(false)
  }
  chooseRef.current = choose

  function undoLast() {
    if (!undo) return
    onRestore(undo.changes, undo.recent, undo.rule === 'keep' ? null : { rfc: invoice.rfc, previous: undo.rule })
    setUndo(null)
    setNotice(0)
  }

  function openPicker() {
    const focus = suggestion?.id ?? invoice.categoryId ?? roots[0]?.id
    const chain = chainOf(nodes, focus)
    const next: Nav = {
      zone: suggestion ? 'hero' : 'root',
      activeId: focus ?? null,
      rootId: chain[0]?.id ?? null,
      midId: chain[1]?.id ?? null,
    }
    setQuery('')
    patch(next)
    setOpen(true)
  }

  function pickRoot(node: CategoryNode) {
    const children = tree.filter((item) => item.parentId === node.id)
    if (children.length === 0) {
      choose(node.id)
      return
    }
    patch({ zone: 'root', activeId: node.id, rootId: node.id, midId: children.find((item) => tree.some((child) => child.parentId === item.id))?.id ?? children[0].id })
  }

  function pickMid(node: CategoryNode) {
    const children = tree.filter((item) => item.parentId === node.id)
    if (children.length === 0) {
      choose(node.id)
      return
    }
    patch({ ...nav, zone: 'mid', activeId: node.id, midId: node.id })
  }

  const parent = current ? parentLine(nodes, current.id) : ''

  return (
    <div className="cat-pick" ref={rootRef}>
      <button
        type="button"
        className={`cat-pick-chip${open ? ' open' : ''}${current ? '' : ' empty'}${notice ? ' applied' : ''}`}
        data-testid="category-picker"
        title={current ? pathOf(nodes, current.id) : 'Elegir categoría'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? setOpen(false) : openPicker())}
      >
        <span className="cat-pick-swatch" style={{ background: current ? tone.bg : '#F6F5F3', color: current ? tone.fg : '#746E67' }} aria-hidden="true">
          <Glyph icon={current?.icon ?? 'tag'} />
        </span>
        <span className="cat-pick-copy">
          {parent && <span className="cat-pick-parent">{parent}</span>}
          <span className="cat-pick-leaf">{current ? current.name : 'Elegir categoría'}</span>
        </span>
        {notice > 0 && (
          <span key={notice} className="cat-pick-check" aria-hidden="true">
            ✓
          </span>
        )}
        <span className="cat-pick-caret" aria-hidden="true" />
      </button>
      <p className="cat-pick-note" data-testid="category-applied" aria-live="polite">
        {notice > 0 && undo && (
          <span key={notice}>
            ✓ {applied === 'once' ? 'Solo esta factura' : `Aplicada a ${appliedCount} ${appliedCount === 1 ? 'factura' : 'facturas'} de este RFC`}
            {' · '}
            <button type="button" onClick={undoLast}>
              Deshacer
            </button>
          </span>
        )}
      </p>
      {open && box && (
        <>
        <div className="cat-pick-mask" style={{ top: box.top, left: box.left, width: box.width, height: box.maxHeight }} />
        <div
          ref={popRef}
          id={listId}
          className="cat-pick-pop"
          role="dialog"
          aria-label="Elegir categoría"
          style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}
        >
          {!query.trim() && suggestion && (
            <div
              className={`cat-pick-hero${nav.zone === 'hero' ? ' on' : ''}`}
              data-testid="category-hero"
              onMouseEnter={() => patch({ ...nav, zone: 'hero', activeId: suggestion.id })}
              onClick={() => choose(suggestion.id)}
            >
              <Swatch node={suggestion} nodes={nodes} side={side} />
              <span className="cat-pick-hero-copy">
                <span className="cat-pick-hero-line">
                  <small>Serbell sugiere</small>
                  <strong>{suggestion.name}</strong>
                </span>
                <em>{reasonFor(invoice, invoices, suggestion)}</em>
              </span>
              <button
                type="button"
                className="cat-pick-use"
                onClick={(event) => {
                  event.stopPropagation()
                  choose(suggestion.id)
                }}
              >
                Usar <kbd>↵</kbd>
              </button>
            </div>
          )}
          <input
            ref={searchRef}
            className="cat-pick-search"
            placeholder="Buscar en el catálogo"
            aria-label="Buscar categoría"
            value={query}
            onChange={(event) => {
              const value = event.target.value
              setQuery(value)
              if (!value.trim()) patch({ ...nav, zone: suggestion ? 'hero' : 'root', activeId: suggestion?.id ?? nav.rootId })
              else patch({ ...nav, zone: 'result', activeId: null })
            }}
          />
          {query.trim() ? (
            <ul className="cat-pick-results" role="listbox" aria-label="Resultados">
              {results.length === 0 && <li className="cat-pick-empty">Nada con ese nombre.</li>}
              {results.map((node) => {
                const names = chainOf(nodes, node.id).map((item) => item.name)
                const leaf = names[names.length - 1] ?? node.name
                const trail = names.slice(0, -1).join(' › ')
                return (
                  <li key={node.id}>
                    <button
                      type="button"
                      role="option"
                      data-option={node.id}
                      aria-selected={nav.activeId === node.id}
                      className={nav.activeId === node.id ? 'on' : ''}
                      onMouseEnter={() => patch({ ...nav, zone: 'result', activeId: node.id })}
                      onClick={() => choose(node.id)}
                    >
                      <Swatch node={node} nodes={nodes} side={side} />
                      <span>
                        <strong>
                          <Mark text={leaf} query={query} />
                        </strong>
                        {trail && (
                          <small>
                            <Mark text={trail} query={query} />
                          </small>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <>
              {recents.length > 0 && (
                <div className="cat-pick-recent">
                  <p className="cat-pick-kicker">Recientes</p>
                  <div className="cat-pick-recent-row">
                    {recents.map((node) => (
                      <button
                        key={node.id}
                        type="button"
                        className={nav.zone === 'recent' && nav.activeId === node.id ? 'on' : ''}
                        title={pathOf(nodes, node.id)}
                        onMouseEnter={() => patch({ ...nav, zone: 'recent', activeId: node.id })}
                        onClick={() => choose(node.id)}
                      >
                        <Swatch node={node} nodes={nodes} side={side} />
                        <span>{node.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="cat-pick-cols">
                <Column
                  label="Categoría"
                  nodes={roots}
                  active={nav.zone === 'root' ? nav.activeId : null}
                  marked={nav.rootId}
                  currentId={invoice.categoryId}
                  toneNodes={nodes}
                  side={side}
                  onHover={(id) => patch({ ...nav, zone: 'root', activeId: id })}
                  onPick={(node) => pickRoot(node)}
                />
                <Column
                  label="Subcategoría"
                  nodes={mids}
                  active={nav.zone === 'mid' ? nav.activeId : null}
                  marked={nav.midId}
                  currentId={invoice.categoryId}
                  toneNodes={nodes}
                  side={side}
                  onHover={(id) => patch({ ...nav, zone: 'mid', activeId: id })}
                  onPick={(node) => pickMid(node)}
                />
                <Column
                  label="Detalle"
                  nodes={leaves}
                  active={nav.zone === 'leaf' ? nav.activeId : null}
                  marked={null}
                  currentId={invoice.categoryId}
                  toneNodes={nodes}
                  side={side}
                  onHover={(id) => patch({ ...nav, zone: 'leaf', activeId: id })}
                  onPick={(node) => choose(node.id)}
                />
              </div>
            </>
          )}
          <footer className="cat-pick-foot">
            <button type="button" className="cat-pick-once" data-testid="category-once" disabled={!assignableId()} onClick={() => { const id = assignableId(); if (id) choose(id, true) }}>
              Aplicar única vez a esta factura
            </button>
            {current && (
              <button type="button" className="cat-pick-clear" onClick={() => choose(null)}>
                Quitar
              </button>
            )}
          </footer>
        </div>
        </>
      )}
    </div>
  )
}

function Swatch({ node, nodes, side }: { node: CategoryNode; nodes: CategoryNode[]; side: Side }) {
  const tone = toneFor(nodes, node.id, side)
  return (
    <span className="cat-pick-swatch" style={{ background: tone.bg, color: tone.fg }} aria-hidden="true">
      <Glyph icon={node.icon} />
    </span>
  )
}

function Column({
  label,
  nodes,
  active,
  marked,
  currentId,
  toneNodes,
  side,
  onHover,
  onPick,
}: {
  label: string
  nodes: CategoryNode[]
  active: string | null
  marked: string | null
  currentId?: string
  toneNodes: CategoryNode[]
  side: Side
  onHover: (id: string) => void
  onPick: (node: CategoryNode) => void
}) {
  return (
    <section className="cat-pick-col" aria-label={label}>
      <p>{label}</p>
      <ul>
        {nodes.length === 0 && <li className="cat-pick-empty">Sin otro nivel</li>}
        {nodes.map((node) => (
          <li key={node.id}>
            <button
              type="button"
              className={`${active === node.id ? 'on' : ''}${marked === node.id ? ' path' : ''}`}
              data-option={node.id}
              aria-selected={active === node.id}
              onMouseEnter={() => onHover(node.id)}
              onClick={() => onPick(node)}
            >
              <Swatch node={node} nodes={toneNodes} side={side} />
              <span>{node.name}</span>
              {currentId === node.id && <i aria-hidden="true">✓</i>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
