import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { categoryNode, demoInvoiceCategory } from '../categories'
import type { CategoryNode, Invoice } from '../types'
import { Glyph } from './categorias'

type Side = 'gasto' | 'ingreso'

type Props = {
  invoice: Invoice
  invoices: Invoice[]
  nodes: CategoryNode[]
  onChoose: (categoryId: string | null, rfcAll: boolean) => void
}

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

function namesOf(nodes: CategoryNode[], id: string): string[] {
  const names: string[] = []
  let current = categoryNode(nodes, id)
  while (current) {
    names.unshift(current.name)
    current = categoryNode(nodes, current.parentId)
  }
  return names
}

function pathOf(nodes: CategoryNode[], id: string): string {
  return namesOf(nodes, id).join(' › ')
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
  if (!marks.some(Boolean) && words.length === 1) {
    const needle = words[0]
    let at = 0
    for (let i = 0; i < source.length && at < needle.length; i += 1) {
      if (source[i] !== needle[at]) continue
      marks[map[i]] = true
      at += 1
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
        part.hit ? (
          <mark key={index}>{part.text}</mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  )
}

function suggestionsFor(invoice: Invoice, invoices: Invoice[], nodes: CategoryNode[], side: Side): CategoryNode[] {
  const counts = new Map<string, number>()
  for (const other of invoices) {
    if (other.rfc !== invoice.rfc || !other.categoryId) continue
    const node = categoryNode(nodes, other.categoryId)
    if (!node || node.side !== side) continue
    counts.set(node.id, (counts.get(node.id) ?? 0) + 1)
  }
  const ranked = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => categoryNode(nodes, id))
    .filter((node): node is CategoryNode => Boolean(node))
  const picked: CategoryNode[] = []
  const push = (node?: CategoryNode) => {
    if (!node || node.side !== side || picked.some((item) => item.id === node.id)) return
    picked.push(node)
  }
  ranked.forEach(push)
  const seeded = demoInvoiceCategory(invoice)
  push(seeded ? categoryNode(nodes, seeded) : undefined)
  const anchor = picked[0]
  if (anchor) {
    nodes.filter((node) => node.parentId === anchor.parentId && node.side === side).forEach(push)
  }
  const global = new Map<string, number>()
  for (const other of invoices) {
    if (!other.categoryId) continue
    const node = categoryNode(nodes, other.categoryId)
    if (!node || node.side !== side) continue
    global.set(node.id, (global.get(node.id) ?? 0) + 1)
  }
  ;[...global.entries()]
    .sort((a, b) => b[1] - a[1])
    .forEach(([id]) => push(categoryNode(nodes, id)))
  return picked.slice(0, 3)
}

function ancestors(nodes: CategoryNode[], id: string | undefined): string[] {
  const ids: string[] = []
  let current = categoryNode(nodes, id)
  while (current?.parentId) {
    ids.push(current.parentId)
    current = categoryNode(nodes, current.parentId)
  }
  return ids
}

export function CategoryPick({ invoice, invoices, nodes, onChoose }: Props) {
  const side: Side = invoice.direction === 'emitida' ? 'ingreso' : 'gasto'
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [rfcAll, setRfcAll] = useState(false)
  const [expanded, setExpanded] = useState<string[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(0)
  const [box, setBox] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)
  const current = categoryNode(nodes, invoice.categoryId)
  const path = current ? pathOf(nodes, current.id) : ''

  const suggestions = useMemo(() => suggestionsFor(invoice, invoices, nodes, side), [invoice, invoices, nodes, side])
  const tree = useMemo(() => nodes.filter((node) => node.side === side), [nodes, side])
  const results = useMemo(() => {
    const q = query.trim()
    if (!q) return []
    return tree
      .map((node) => ({ node, score: fuzzyScore(q, pathOf(nodes, node.id)) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.node.name.localeCompare(b.node.name, 'es-MX'))
      .slice(0, 12)
      .map((item) => item.node)
  }, [nodes, query, tree])

  const visible = useMemo(() => {
    const openIds = new Set(expanded)
    const rows: CategoryNode[] = []
    const walk = (parentId: string | null) => {
      for (const node of tree) {
        if (node.parentId !== parentId) continue
        rows.push(node)
        if (openIds.has(node.id)) walk(node.id)
      }
    }
    walk(null)
    return rows
  }, [expanded, tree])

  const optionIds = query.trim()
    ? results.map((node) => node.id)
    : [...new Set([...suggestions.map((node) => node.id), ...visible.map((node) => node.id)])]

  useEffect(() => {
    setOpen(false)
    setQuery('')
    setRfcAll(false)
  }, [invoice.id])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => searchRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open || !query.trim()) return
    setActiveId(results[0]?.id ?? null)
  }, [open, query, results])

  useEffect(() => {
    if (!open) return
    function place() {
      const chip = rootRef.current
      const panel = chip?.closest('.invoice-panel') ?? chip?.closest('.page')
      if (!chip || !panel) return
      const chipBox = chip.getBoundingClientRect()
      const panelBox = panel.getBoundingClientRect()
      const width = Math.max(240, Math.min(380, panelBox.right - chipBox.left - 16))
      const below = Math.max(160, panelBox.bottom - chipBox.bottom - 12)
      const above = Math.max(160, chipBox.top - panelBox.top - 12)
      const upward = below < 280 && above > below
      const maxHeight = Math.min(420, upward ? above : below)
      const top = upward ? Math.max(8, chipBox.top - maxHeight - 6) : chipBox.bottom + 6
      setBox({ top, left: chipBox.left, width, maxHeight })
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

  const live = useRef({ activeId: null as string | null, optionIds: [] as string[], query: '', expanded: [] as string[], tree: [] as CategoryNode[] })
  const chooseRef = useRef<(id: string | null) => void>(() => {})
  live.current = { activeId, optionIds, query, expanded, tree }

  useEffect(() => {
    if (!open) return
    function onPointer(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (rootRef.current?.contains(target) || popRef.current?.contains(target)) return
      setOpen(false)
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
      const ids = state.optionIds
      const move = (step: number) => {
        if (ids.length === 0) return
        const index = ids.indexOf(state.activeId ?? '')
        const next = index < 0 ? (step > 0 ? ids[0] : ids[ids.length - 1]) : ids[(index + step + ids.length) % ids.length]
        state.activeId = next
        setActiveId(next)
      }
      if (event.key === 'ArrowDown') move(1)
      else if (event.key === 'ArrowUp') move(-1)
      else if (event.key === 'Enter') {
        const id = state.activeId && ids.includes(state.activeId) ? state.activeId : ids[0]
        if (id) chooseRef.current(id)
      } else if (!typing) {
        const node = state.tree.find((item) => item.id === state.activeId)
        if (!node) return
        if (event.key === 'ArrowRight') {
          if (state.tree.some((item) => item.parentId === node.id) && !state.expanded.includes(node.id)) {
            setExpanded((current) => [...current, node.id])
          } else move(1)
        } else if (state.expanded.includes(node.id)) {
          setExpanded((current) => current.filter((id) => id !== node.id))
        } else if (node.parentId) {
          state.activeId = node.parentId
          setActiveId(node.parentId)
        }
      }
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  useEffect(() => {
    if (!open || !activeId) return
    popRef.current?.querySelector<HTMLElement>(`.cat-pick-label[data-option="${activeId}"], .cat-pick-results [data-option="${activeId}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activeId, open, query])

  function choose(categoryId: string | null) {
    onChoose(categoryId, categoryId ? rfcAll : false)
    setConfirm((value) => value + 1)
    setOpen(false)
  }
  chooseRef.current = choose

  function toggle(id: string) {
    setExpanded((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]))
  }

  return (
    <div className="cat-pick" ref={rootRef}>
      <button
        type="button"
        className={`cat-pick-chip${open ? ' open' : ''}${current ? '' : ' empty'}`}
        data-testid="category-picker"
        title={current ? path : 'Elegir categoría'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => {
          if (!open) {
            setExpanded(ancestors(nodes, invoice.categoryId))
            setQuery('')
            setActiveId(invoice.categoryId ?? suggestions[0]?.id ?? null)
          }
          setOpen((value) => !value)
        }}
      >
        <span className="cat-pick-ico" aria-hidden="true">
          <Glyph icon={current?.icon ?? 'tag'} />
        </span>
        <span className="cat-pick-path">{current ? path : 'Elegir categoría'}</span>
        {confirm > 0 && (
          <span key={confirm} className="cat-pick-check" aria-hidden="true">
            ✓
          </span>
        )}
        <span className="cat-pick-caret" aria-hidden="true" />
      </button>
      {open && box && (
        <div
          ref={popRef}
          id={listId}
          className="cat-pick-pop"
          role="dialog"
          aria-label="Elegir categoría"
          style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}
        >
          <input
            ref={searchRef}
            className="cat-pick-search"
            placeholder="Buscar en el catálogo"
            aria-label="Buscar categoría"
            value={query}
            onChange={(event) => {
              const value = event.target.value
              setQuery(value)
              if (!value.trim()) setActiveId(invoice.categoryId ?? suggestions[0]?.id ?? null)
            }}
          />
          {query.trim() ? (
            <ul className="cat-pick-results" role="listbox" aria-label="Resultados">
              {results.length === 0 && <li className="cat-pick-empty">Nada con ese nombre.</li>}
              {results.map((node) => {
                const names = namesOf(nodes, node.id)
                const leaf = names[names.length - 1] ?? node.name
                const trail = names.slice(0, -1).join(' › ')
                return (
                  <li key={node.id}>
                    <button
                      type="button"
                      role="option"
                      data-option={node.id}
                      aria-selected={activeId === node.id}
                      className={activeId === node.id ? 'on' : ''}
                      onMouseEnter={() => setActiveId(node.id)}
                      onClick={() => choose(node.id)}
                    >
                      <Glyph icon={node.icon} />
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
              {suggestions.length > 0 && (
                <div className="cat-pick-block">
                  <p className="cat-pick-kicker">Sugeridas</p>
                  <div className="cat-pick-suggest">
                    {suggestions.map((node) => (
                      <button
                        key={node.id}
                        type="button"
                        className={`cat-pick-sug${node.id === invoice.categoryId ? ' current' : ''}${activeId === node.id ? ' on' : ''}`}
                        data-option={node.id}
                        title={pathOf(nodes, node.id)}
                        onMouseEnter={() => setActiveId(node.id)}
                        onClick={() => choose(node.id)}
                      >
                        <Glyph icon={node.icon} />
                        <span>{node.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <ul className="cat-pick-tree" role="listbox" aria-label="Catálogo">
                {tree
                  .filter((node) => !node.parentId)
                  .map((node) => (
                    <Branch
                      key={node.id}
                      node={node}
                      nodes={tree}
                      depth={0}
                      expanded={expanded}
                      activeId={activeId}
                      currentId={invoice.categoryId}
                      onHover={setActiveId}
                      onToggle={toggle}
                      onChoose={choose}
                    />
                  ))}
              </ul>
            </>
          )}
          <footer className="cat-pick-foot">
            <label>
              <input type="checkbox" checked={rfcAll} onChange={(event) => setRfcAll(event.target.checked)} />
              Aplicar a todas las facturas de este RFC
            </label>
            {current && (
              <button type="button" className="cat-pick-clear" onClick={() => choose(null)}>
                Quitar
              </button>
            )}
          </footer>
        </div>
      )}
    </div>
  )
}

function Branch({
  node,
  nodes,
  depth,
  expanded,
  activeId,
  currentId,
  onHover,
  onToggle,
  onChoose,
}: {
  node: CategoryNode
  nodes: CategoryNode[]
  depth: number
  expanded: string[]
  activeId: string | null
  currentId?: string
  onHover: (id: string) => void
  onToggle: (id: string) => void
  onChoose: (id: string) => void
}) {
  const children = nodes.filter((item) => item.parentId === node.id)
  const isOpen = expanded.includes(node.id)
  return (
    <li>
      <div className={`cat-pick-row${activeId === node.id ? ' on' : ''}${currentId === node.id ? ' current' : ''}`} style={{ paddingLeft: 8 + depth * 14 }}>
        {children.length > 0 ? (
          <button
            type="button"
            className={`cat-pick-twist${isOpen ? ' open' : ''}`}
            aria-label={isOpen ? `Cerrar ${node.name}` : `Abrir ${node.name}`}
            aria-expanded={isOpen}
            onClick={() => onToggle(node.id)}
          >
            <Caret />
          </button>
        ) : (
          <span className="cat-pick-twist" />
        )}
        <button
          type="button"
          className="cat-pick-label"
          role="option"
          data-option={node.id}
          aria-selected={activeId === node.id}
          onMouseEnter={() => onHover(node.id)}
          onClick={() => onChoose(node.id)}
        >
          <Glyph icon={node.icon} />
          <span>{node.name}</span>
          {currentId === node.id && <i aria-hidden="true">✓</i>}
        </button>
      </div>
      {children.length > 0 && (
        <div className={`cat-pick-kids${isOpen ? ' open' : ''}`}>
          <ul>
            {children.map((child) => (
              <Branch
                key={child.id}
                node={child}
                nodes={nodes}
                depth={depth + 1}
                expanded={expanded}
                activeId={activeId}
                currentId={currentId}
                onHover={onHover}
                onToggle={onToggle}
                onChoose={onChoose}
              />
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

function Caret() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}
