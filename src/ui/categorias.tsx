import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import {
  CATEGORY_ICONS,
  canHaveChild,
  categoryDepth,
  categoryNode,
  invoiceCount,
  moveTargets,
  subtreeHeight,
  subtreeIds,
} from '../categories'
import { norm } from '../format'
import { useStore } from '../store'
import type { CategoryIcon, CategoryNode, Invoice } from '../types'

const OPEN_AT_START = ['ing-ventas', 'ing-mayoreo', 'ing-menudeo', 'gas-costo', 'gas-compras-nac', 'gas-operacion', 'gas-nomina', 'gas-flotilla']

type Draft = {
  side: 'ingreso' | 'gasto'
  parentId: string | null
  name: string
  icon: CategoryIcon
  pickSide: boolean
}

type MenuState = { id: string; mode: 'list' | 'move' | 'icon' | 'delete'; up: boolean }
type DropPlace = 'before' | 'after' | 'inside'
type DropSpot = { id: string; place: DropPlace }

function canDrop(nodes: CategoryNode[], dragId: string, overId: string, place: DropPlace): boolean {
  const node = categoryNode(nodes, dragId)
  const over = categoryNode(nodes, overId)
  if (!node || !over || dragId === overId || node.side !== over.side) return false
  if (subtreeIds(nodes, dragId).includes(overId)) return false
  const parentId = place === 'inside' ? overId : over.parentId
  if (parentId && subtreeIds(nodes, dragId).includes(parentId)) return false
  if (parentId && categoryDepth(nodes, parentId) + subtreeHeight(nodes, dragId) > 3) return false
  return true
}

export function Categorias() {
  const { state, addCategoryNode, renameCategoryNode, moveCategoryNode, placeCategoryNode, setCategoryIcon, removeCategoryNode } = useStore()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string[]>(OPEN_AT_START)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [moveTo, setMoveTo] = useState('')
  const [drag, setDrag] = useState<{ id: string; spot: DropSpot | null } | null>(null)
  const dragId = useRef<string | null>(null)
  const spotRef = useRef<DropSpot | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const nodes = state.categoryNodes
  const q = norm(query)

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      if (!(event.target instanceof Node) || !pageRef.current?.contains(event.target)) return
      const hit = event.target instanceof Element ? event.target.closest('.cat-menu, .cat-dots') : null
      if (!hit) setMenu(null)
    }
    window.addEventListener('pointerdown', onPointer)
    return () => window.removeEventListener('pointerdown', onPointer)
  }, [])

  function reveal(id: string) {
    const next = new Set(open)
    next.add(id)
    let parent = nodes.find((node) => node.id === id)?.parentId ?? null
    while (parent) {
      next.add(parent)
      parent = nodes.find((node) => node.id === parent)?.parentId ?? null
    }
    setOpen([...next])
  }

  function startDraft(side: 'ingreso' | 'gasto', parentId: string | null, pickSide: boolean) {
    if (parentId) reveal(parentId)
    setRename(null)
    setMenu(null)
    setDraft({ side, parentId, name: '', icon: 'tag', pickSide })
  }

  function saveDraft() {
    if (!draft) return
    const name = draft.name.trim()
    if (!name) {
      setDraft(null)
      return
    }
    addCategoryNode(name, draft.side, draft.parentId, draft.parentId ? 'tag' : draft.icon)
    setDraft(null)
  }

  function onDraftKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      saveDraft()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setDraft(null)
    }
  }

  function saveRename() {
    if (!rename) return
    const name = rename.name.trim()
    if (name) renameCategoryNode(rename.id, name)
    setRename(null)
  }

  function onRenameKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      saveRename()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setRename(null)
    }
  }

  function hit(node: CategoryNode): boolean {
    if (norm(node.name).includes(q)) return true
    return nodes.some((child) => child.parentId === node.id && hit(child))
  }

  function matches(node: CategoryNode): boolean {
    if (!q) return true
    if (hit(node)) return true
    let parent = node.parentId
    while (parent) {
      const found = nodes.find((item) => item.id === parent)
      if (!found) break
      if (norm(found.name).includes(q)) return true
      parent = found.parentId
    }
    return false
  }

  function toggle(id: string) {
    setOpen((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  function beginDrag(id: string, event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragId.current = id
    spotRef.current = null
    setMenu(null)
    setDrag({ id, spot: null })
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const id = dragId.current
    if (!id) return
    const hit = document.elementFromPoint(event.clientX, event.clientY)
    const row = hit instanceof Element ? hit.closest<HTMLElement>('[data-cat-id]') : null
    const overId = row?.dataset.catId
    if (!row || !overId || overId === id) {
      spotRef.current = null
      setDrag({ id, spot: null })
      return
    }
    const rect = row.getBoundingClientRect()
    const ratio = (event.clientY - rect.top) / Math.max(rect.height, 1)
    let place: DropPlace = ratio < 0.3 ? 'before' : ratio > 0.7 ? 'after' : 'inside'
    if (!canDrop(nodes, id, overId, place)) {
      const fallback: DropPlace = ratio < 0.5 ? 'before' : 'after'
      place = canDrop(nodes, id, overId, fallback) ? fallback : place
      if (!canDrop(nodes, id, overId, place)) {
        spotRef.current = null
        setDrag({ id, spot: null })
        return
      }
    }
    const spot = { id: overId, place }
    spotRef.current = spot
    setDrag({ id, spot })
  }

  function endDrag() {
    const id = dragId.current
    const spot = spotRef.current
    dragId.current = null
    spotRef.current = null
    setDrag(null)
    if (!id || !spot) return
    const target = categoryNode(nodes, spot.id)
    if (!target || !canDrop(nodes, id, spot.id, spot.place)) return
    if (spot.place === 'inside') {
      placeCategoryNode(id, target.id, null)
      reveal(target.id)
      return
    }
    if (spot.place === 'before') {
      placeCategoryNode(id, target.parentId, target.id)
      return
    }
    const siblings = nodes.filter((item) => item.parentId === target.parentId && item.side === target.side && item.id !== id)
    const index = siblings.findIndex((item) => item.id === target.id)
    placeCategoryNode(id, target.parentId, siblings[index + 1]?.id ?? null)
  }

  const shared = {
    nodes,
    invoices: state.invoices,
    query: q,
    open,
    draft,
    rename,
    menu,
    moveTo,
    matches,
    toggle,
    startDraft,
    setDraft,
    setRename,
    setMenu,
    setMoveTo,
    onDraftKey,
    onRenameKey,
    saveRename,
    moveCategoryNode,
    placeCategoryNode,
    setCategoryIcon,
    removeCategoryNode,
    drag,
    beginDrag,
    moveDrag,
    endDrag,
  }

  return (
    <div className={`page cats${drag ? ' dragging' : ''}`} ref={pageRef}>
      <header className="page-head cat-head">
        <div>
          <h1>Categorías</h1>
          <p className="muted">Clasifica ingresos y gastos. El número es la cantidad de facturas, con las de sus subcategorías.</p>
        </div>
        <div className="cat-tools">
          <label className="field cat-search">
            <span className="sr">Buscar categoría</span>
            <input value={query} placeholder="Buscar categoría" onChange={(event) => setQuery(event.target.value)} />
          </label>
          <button type="button" className="btn cat-new" onClick={() => startDraft('gasto', null, true)}>
            + Nueva categoría
          </button>
        </div>
      </header>
      <div className="cat-board">
        <Column side="ingreso" title="Categorías de ingresos" {...shared} />
        <Column side="gasto" title="Categorías de gastos" {...shared} />
      </div>
    </div>
  )
}

type ColumnProps = {
  side: 'ingreso' | 'gasto'
  title: string
  nodes: CategoryNode[]
  invoices: Invoice[]
  query: string
  open: string[]
  draft: Draft | null
  rename: { id: string; name: string } | null
  menu: MenuState | null
  moveTo: string
  matches: (node: CategoryNode) => boolean
  toggle: (id: string) => void
  startDraft: (side: 'ingreso' | 'gasto', parentId: string | null, pickSide: boolean) => void
  setDraft: (draft: Draft | null) => void
  setRename: (rename: { id: string; name: string } | null) => void
  setMenu: (menu: MenuState | null) => void
  setMoveTo: (id: string) => void
  onDraftKey: (event: KeyboardEvent<HTMLInputElement>) => void
  onRenameKey: (event: KeyboardEvent<HTMLInputElement>) => void
  saveRename: () => void
  moveCategoryNode: (id: string, parentId: string | null) => void
  placeCategoryNode: (id: string, parentId: string | null, beforeId: string | null) => void
  setCategoryIcon: (id: string, icon: CategoryIcon) => void
  removeCategoryNode: (id: string, moveTo: string | null) => void
  drag: { id: string; spot: DropSpot | null } | null
  beginDrag: (id: string, event: ReactPointerEvent<HTMLButtonElement>) => void
  moveDrag: (event: ReactPointerEvent<HTMLButtonElement>) => void
  endDrag: () => void
}

function Column(props: ColumnProps) {
  const roots = props.nodes.filter((node) => node.side === props.side && !node.parentId && props.matches(node))
  const rootDraft = props.draft && props.draft.side === props.side && props.draft.parentId === null ? props.draft : null
  return (
    <section className={`cat-col ${props.side}`} data-testid={props.side === 'ingreso' ? 'cat-ingresos' : 'cat-gastos'}>
      <header className="cat-col-head">
        <span className="cat-col-mark" aria-hidden="true">
          {props.side === 'ingreso' ? <ArrowUp /> : <ArrowDown />}
        </span>
        <h2>{props.title}</h2>
        <button type="button" className="cat-head-plus" aria-label={`Nueva categoría de ${props.side === 'ingreso' ? 'ingresos' : 'gastos'}`} onClick={() => props.startDraft(props.side, null, false)}>
          +
        </button>
      </header>
      <div className="cat-col-body">
        {rootDraft && <Composer draft={rootDraft} setDraft={props.setDraft} onKey={props.onDraftKey} />}
        {roots.length === 0 && !rootDraft && <p className="cat-empty">Nada con ese nombre.</p>}
        <ul className="cat-tree">
          {roots.map((node) => (
            <Branch key={node.id} node={node} {...props} />
          ))}
        </ul>
      </div>
      <button type="button" className="cat-foot" onClick={() => props.startDraft(props.side, null, false)}>
        + Nueva categoría
      </button>
    </section>
  )
}

function Branch(props: ColumnProps & { node: CategoryNode }) {
  const { node } = props
  const children = props.nodes.filter((item) => item.parentId === node.id && props.matches(item))
  const childDraft = props.draft && props.draft.parentId === node.id ? props.draft : null
  const expanded = Boolean(props.query) || props.open.includes(node.id) || Boolean(childDraft)
  const showKids = expanded && (children.length > 0 || childDraft)
  const count = invoiceCount(props.nodes, props.invoices, node.id)
  const renaming = props.rename?.id === node.id
  const menuOpen = props.menu?.id === node.id
  const depth = categoryDepth(props.nodes, node.id)
  const spot = props.drag && props.drag.id !== node.id && props.drag.spot?.id === node.id ? props.drag.spot.place : null

  function openMenu(event: React.MouseEvent<HTMLButtonElement>) {
    const up = event.currentTarget.getBoundingClientRect().bottom > window.innerHeight - 240
    props.setMenu(menuOpen ? null : { id: node.id, mode: 'list', up })
    props.setMoveTo('')
  }

  return (
    <li>
      <div className={`cat-row${menuOpen ? ' menu-open' : ''}${props.drag?.id === node.id ? ' dragging' : ''}${spot ? ` drop-${spot}` : ''}`} data-cat-id={node.id}>
        <button
          type="button"
          className="cat-grip"
          aria-label={`Reordenar ${node.name}`}
          onPointerDown={(event) => props.beginDrag(node.id, event)}
          onPointerMove={props.moveDrag}
          onPointerUp={props.endDrag}
          onPointerCancel={props.endDrag}
        >
          ⋮⋮
        </button>
        {children.length > 0 || childDraft ? (
          <button type="button" className={`cat-twist${expanded ? ' open' : ''}`} aria-expanded={expanded} aria-label={expanded ? `Cerrar ${node.name}` : `Abrir ${node.name}`} onClick={() => props.toggle(node.id)}>
            <Chevron />
          </button>
        ) : (
          <span className="cat-twist" />
        )}
        <span className="cat-badge">
          <Glyph icon={node.icon} />
        </span>
        {renaming ? (
          <input
            className="cat-edit"
            aria-label={`Renombrar ${node.name}`}
            value={props.rename?.name ?? ''}
            autoFocus
            onChange={(event) => props.setRename({ id: node.id, name: event.target.value })}
            onKeyDown={props.onRenameKey}
            onBlur={props.saveRename}
          />
        ) : (
          <span className="cat-name" title="Doble clic para renombrar" onDoubleClick={() => props.setRename({ id: node.id, name: node.name })}>
            {node.name}
          </span>
        )}
        <span className="cat-count">{count}</span>
        {depth < 3 ? (
          <button type="button" className="cat-plus" aria-label={`Subcategoría de ${node.name}`} onClick={() => props.startDraft(node.side, node.id, false)}>
            +
          </button>
        ) : (
          <span className="cat-plus" />
        )}
        <div className="cat-more">
          <button type="button" className="cat-dots" aria-label={`Acciones de ${node.name}`} aria-expanded={menuOpen} onClick={openMenu}>
            ⋯
          </button>
          {menuOpen && props.menu && (
            <Menu
              node={node}
              mode={props.menu.mode}
              up={props.menu.up}
              nodes={props.nodes}
              invoices={props.invoices}
              moveTo={props.moveTo}
              setMoveTo={props.setMoveTo}
              setMenu={props.setMenu}
              setRename={props.setRename}
              startDraft={props.startDraft}
              moveCategoryNode={props.moveCategoryNode}
              placeCategoryNode={props.placeCategoryNode}
              setCategoryIcon={props.setCategoryIcon}
              removeCategoryNode={props.removeCategoryNode}
            />
          )}
        </div>
      </div>
      {showKids && (
        <ul>
          {children.map((child) => (
            <Branch key={child.id} {...props} node={child} />
          ))}
          {childDraft && (
            <li>
              <div className="cat-row">
                <span className="cat-grip" />
                <span className="cat-twist" />
                <span className="cat-badge">
                  <Glyph icon="tag" />
                </span>
                <input
                  className="cat-edit"
                  aria-label={`Subcategoría de ${node.name}`}
                  placeholder="Nombre"
                  value={childDraft.name}
                  autoFocus
                  onChange={(event) => props.setDraft({ ...childDraft, name: event.target.value })}
                  onKeyDown={props.onDraftKey}
                  onBlur={() => props.setDraft(null)}
                />
              </div>
            </li>
          )}
        </ul>
      )}
    </li>
  )
}

function Composer({ draft, setDraft, onKey }: { draft: Draft; setDraft: (draft: Draft | null) => void; onKey: (event: KeyboardEvent<HTMLInputElement>) => void }) {
  return (
    <div className="cat-composer">
      {draft.pickSide && (
        <div className="cat-sidepick">
          <button type="button" className={draft.side === 'ingreso' ? 'on' : ''} onClick={() => setDraft({ ...draft, side: 'ingreso' })}>
            Ingreso
          </button>
          <button type="button" className={draft.side === 'gasto' ? 'on' : ''} onClick={() => setDraft({ ...draft, side: 'gasto' })}>
            Gasto
          </button>
        </div>
      )}
      <input className="cat-edit" aria-label="Nombre de la categoría" placeholder="Nombre" value={draft.name} autoFocus onChange={(event) => setDraft({ ...draft, name: event.target.value })} onKeyDown={onKey} />
      <div className="cat-icons" role="listbox" aria-label="Ícono">
        {CATEGORY_ICONS.map((icon) => (
          <button key={icon} type="button" className={draft.icon === icon ? 'on' : ''} aria-label={icon} aria-selected={draft.icon === icon} onMouseDown={(event) => event.preventDefault()} onClick={() => setDraft({ ...draft, icon })}>
            <Glyph icon={icon} />
          </button>
        ))}
      </div>
    </div>
  )
}

function Menu(props: {
  node: CategoryNode
  mode: MenuState['mode']
  up: boolean
  nodes: CategoryNode[]
  invoices: Invoice[]
  moveTo: string
  setMoveTo: (id: string) => void
  setMenu: (menu: MenuState | null) => void
  setRename: (rename: { id: string; name: string } | null) => void
  startDraft: (side: 'ingreso' | 'gasto', parentId: string | null, pickSide: boolean) => void
  moveCategoryNode: (id: string, parentId: string | null) => void
  placeCategoryNode: (id: string, parentId: string | null, beforeId: string | null) => void
  setCategoryIcon: (id: string, icon: CategoryIcon) => void
  removeCategoryNode: (id: string, moveTo: string | null) => void
}) {
  const count = invoiceCount(props.nodes, props.invoices, props.node.id)
  const siblings = props.nodes.filter((item) => item.parentId === props.node.parentId && item.side === props.node.side)
  const index = siblings.findIndex((item) => item.id === props.node.id)
  const targets = moveTargets(props.nodes, props.node.id)
  const doomed = new Set(subtreeIds(props.nodes, props.node.id))
  const destinations = props.nodes.filter((node) => node.side === props.node.side && !doomed.has(node.id))
  return (
    <div className={`cat-menu${props.up ? ' up' : ''}`} role="menu">
      {props.mode === 'list' && (
        <>
          <button type="button" onClick={() => { props.setRename({ id: props.node.id, name: props.node.name }); props.setMenu(null) }}>
            Renombrar
          </button>
          <button
            type="button"
            disabled={index <= 0}
            onClick={() => {
              const neighbor = siblings[index - 1]
              if (!neighbor) return
              props.placeCategoryNode(props.node.id, props.node.parentId, neighbor.id)
              props.setMenu(null)
            }}
          >
            Subir
          </button>
          <button
            type="button"
            disabled={index < 0 || index >= siblings.length - 1}
            onClick={() => {
              const after = siblings[index + 2]
              props.placeCategoryNode(props.node.id, props.node.parentId, after?.id ?? null)
              props.setMenu(null)
            }}
          >
            Bajar
          </button>
          {canHaveChild(props.nodes, props.node.id) && (
            <button type="button" onClick={() => props.startDraft(props.node.side, props.node.id, false)}>
              Agregar subcategoría
            </button>
          )}
          <button type="button" onClick={() => props.setMenu({ id: props.node.id, mode: 'move', up: props.up })}>
            Mover a
          </button>
          <button type="button" onClick={() => props.setMenu({ id: props.node.id, mode: 'icon', up: props.up })}>
            Cambiar ícono
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (count === 0) {
                props.removeCategoryNode(props.node.id, null)
                props.setMenu(null)
                return
              }
              props.setMoveTo(destinations[0]?.id ?? '')
              props.setMenu({ id: props.node.id, mode: 'delete', up: props.up })
            }}
          >
            Eliminar
          </button>
        </>
      )}
      {props.mode === 'move' && (
        <div className="cat-menu-list">
          {targets.length === 0 && <p>No hay otro lugar en los tres niveles.</p>}
          {targets.map((target) => (
            <button
              key={target.id ?? 'root'}
              type="button"
              onClick={() => {
                props.moveCategoryNode(props.node.id, target.id)
                props.setMenu(null)
              }}
            >
              {target.label}
            </button>
          ))}
        </div>
      )}
      {props.mode === 'icon' && (
        <div className="cat-icons">
          {CATEGORY_ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              className={props.node.icon === icon ? 'on' : ''}
              aria-label={icon}
              onClick={() => {
                props.setCategoryIcon(props.node.id, icon)
                props.setMenu(null)
              }}
            >
              <Glyph icon={icon} />
            </button>
          ))}
        </div>
      )}
      {props.mode === 'delete' && (
        <div className="cat-delete">
          <p>Tiene {count} {count === 1 ? 'factura' : 'facturas'}. ¿A cuál las pasamos?</p>
          <select value={props.moveTo} onChange={(event) => props.setMoveTo(event.target.value)}>
            {destinations.map((node) => (
              <option key={node.id} value={node.id}>
                {node.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!props.moveTo}
            onClick={() => {
              props.removeCategoryNode(props.node.id, props.moveTo)
              props.setMenu(null)
            }}
          >
            Pasar y eliminar
          </button>
        </div>
      )}
    </div>
  )
}

export function Glyph({ icon }: { icon: CategoryIcon }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {GLYPH[icon]}
    </svg>
  )
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}

function ArrowUp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  )
}

function ArrowDown() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M6 13l6 6 6-6" />
    </svg>
  )
}

const GLYPH: Record<CategoryIcon, ReactNode> = {
  tag: (
    <>
      <path d="M4 12 12 4h7v7l-8 8z" />
      <path d="M15.5 8.5h.01" />
    </>
  ),
  cart: (
    <>
      <path d="M4 6h2l2 11h10l2-7H8" />
      <path d="M10 20h.01M18 20h.01" />
    </>
  ),
  store: <path d="M4 10 6 5h12l2 5M5 10v9h14v-9M10 19v-5h4v5" />,
  bag: <path d="M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2" />,
  truck: (
    <>
      <path d="M3 7h11v8H3zM14 10h4l3 3v2h-7z" />
      <path d="M7 18h.01M17 18h.01" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" />
      <path d="M12 11h.01" />
    </>
  ),
  fuel: <path d="M8 4h6v16H8zM14 8h3l2 2v5a2 2 0 1 1-4 0" />,
  wrench: <path d="M14.5 6.5a3.5 3.5 0 0 0-4.8 4.6L4 16.8 7.2 20l5.7-5.7a3.5 3.5 0 0 0 4.6-4.8L15 12l-3-3z" />,
  car: (
    <>
      <path d="M4 15v-1.5L6.2 8h11.6L20 13.5V15" />
      <path d="M5 15h14M7 18h.01M17 18h.01" />
    </>
  ),
  cog: (
    <>
      <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" />
      <path d="M12 4.2v2M12 17.8v2M4.2 12h2M17.8 12h2M6.4 6.4l1.4 1.4M16.2 16.2l1.4 1.4M17.6 6.4l-1.4 1.4M7.8 16.2 6.4 17.6" />
    </>
  ),
  users: (
    <>
      <path d="M8 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11.5a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8z" />
      <path d="M3.2 19c.8-2.6 2.6-3.8 4.8-3.8s4 1.2 4.8 3.8M14 19c.3-1.7 1.5-2.6 3-2.6 1.2 0 2.2.5 3 1.8" />
    </>
  ),
  box: <path d="M3 8 12 4l9 4-9 4-9-4zM3 8v8l9 4 9-4V8M12 12v8" />,
  building: (
    <>
      <path d="M5 20V7l7-3 7 3v13" />
      <path d="M9 20v-4h6v4M9 9h.01M12 9h.01M15 9h.01M9 13h.01M12 13h.01M15 13h.01" />
    </>
  ),
  bank: <path d="M4 10h16M6 10v7M12 10v7M18 10v7M3 17h18M12 3 3 8h18z" />,
}
