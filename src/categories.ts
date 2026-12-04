import { partyByName, partyByRfc } from './catalog'
import type { CategoryIcon, CategoryNode, Invoice } from './types'

export const CATEGORY_ICONS: CategoryIcon[] = [
  'cart',
  'store',
  'bag',
  'truck',
  'pin',
  'fuel',
  'wrench',
  'car',
  'cog',
  'users',
  'box',
  'building',
  'bank',
  'tag',
]

export const DEMO_CATEGORY_NODES: CategoryNode[] = [
  { id: 'ing-ventas', name: 'Ventas', side: 'ingreso', parentId: null, icon: 'cart' },
  { id: 'ing-mayoreo', name: 'Mayoreo', side: 'ingreso', parentId: 'ing-ventas', icon: 'store' },
  { id: 'ing-menudeo', name: 'Menudeo', side: 'ingreso', parentId: 'ing-ventas', icon: 'bag' },
  { id: 'ing-fletes', name: 'Fletes', side: 'ingreso', parentId: null, icon: 'truck' },
  { id: 'ing-locales', name: 'Locales', side: 'ingreso', parentId: 'ing-fletes', icon: 'pin' },
  { id: 'ing-foraneos', name: 'Foráneos', side: 'ingreso', parentId: 'ing-fletes', icon: 'truck' },
  { id: 'gas-operacion', name: 'Operación', side: 'gasto', parentId: null, icon: 'cog' },
  { id: 'gas-gasolina', name: 'Gasolina', side: 'gasto', parentId: 'gas-operacion', icon: 'fuel' },
  { id: 'gas-reparaciones', name: 'Reparaciones', side: 'gasto', parentId: 'gas-operacion', icon: 'wrench' },
  { id: 'gas-vehiculos', name: 'Vehículos', side: 'gasto', parentId: 'gas-reparaciones', icon: 'car' },
  { id: 'gas-maquinaria', name: 'Maquinaria', side: 'gasto', parentId: 'gas-reparaciones', icon: 'cog' },
  { id: 'gas-nomina', name: 'Nómina', side: 'gasto', parentId: null, icon: 'users' },
  { id: 'gas-mercancia', name: 'Mercancía', side: 'gasto', parentId: null, icon: 'box' },
  { id: 'gas-admin', name: 'Administración', side: 'gasto', parentId: null, icon: 'building' },
  { id: 'gas-finanzas', name: 'Gastos financieros', side: 'gasto', parentId: null, icon: 'bank' },
]

const MAYOREO = new Set(['Tiendas del Centro', 'Abarrotes El Portal', 'Abarrotes San Juan'])

export function demoInvoiceCategory(invoice: Pick<Invoice, 'direction' | 'rfc' | 'name'>): string | undefined {
  const party = partyByRfc(invoice.rfc) ?? partyByName(invoice.name)
  if (!party) return undefined
  if (invoice.direction === 'emitida') {
    if (party.name === 'Mini Super La Paz' || party.name === 'Cremería La Rosa') return 'ing-menudeo'
    if (MAYOREO.has(party.name)) return 'ing-mayoreo'
    return 'ing-mayoreo'
  }
  if (party.name === 'Combustibles del Valle') return 'gas-gasolina'
  if (party.name === 'Lubricantes Occidente') return 'gas-vehiculos'
  if (party.name === 'Refacciones Industriales GDL') return 'gas-maquinaria'
  if (party.category === 'mercancía' || party.category === 'empaques') return 'gas-mercancia'
  return undefined
}

export function categoryNode(nodes: CategoryNode[], id: string | null | undefined): CategoryNode | undefined {
  if (!id) return undefined
  return nodes.find((node) => node.id === id)
}

export function categoryDepth(nodes: CategoryNode[], id: string): number {
  let depth = 1
  let parent = categoryNode(nodes, id)?.parentId ?? null
  while (parent) {
    depth += 1
    parent = categoryNode(nodes, parent)?.parentId ?? null
    if (depth > 4) break
  }
  return depth
}

export function subtreeIds(nodes: CategoryNode[], id: string): string[] {
  const ids = [id]
  for (const child of nodes) {
    if (child.parentId === id) ids.push(...subtreeIds(nodes, child.id))
  }
  return ids
}

export function subtreeHeight(nodes: CategoryNode[], id: string): number {
  const children = nodes.filter((node) => node.parentId === id)
  if (children.length === 0) return 1
  return 1 + Math.max(...children.map((child) => subtreeHeight(nodes, child.id)))
}

export function categoryPath(nodes: CategoryNode[], id: string): string {
  const names: string[] = []
  let current = categoryNode(nodes, id)
  while (current) {
    names.unshift(current.name)
    current = categoryNode(nodes, current.parentId)
  }
  return names.join(' · ')
}

export function categoryByValue(nodes: CategoryNode[], value: string): CategoryNode | undefined {
  return nodes.find((node) => node.id === value) ?? nodes.find((node) => node.name === value)
}

export function invoiceCount(nodes: CategoryNode[], invoices: Pick<Invoice, 'categoryId'>[], id: string): number {
  const ids = new Set(subtreeIds(nodes, id))
  return invoices.filter((invoice) => invoice.categoryId && ids.has(invoice.categoryId)).length
}

export function moveTargets(nodes: CategoryNode[], id: string): { id: string | null; label: string }[] {
  const node = categoryNode(nodes, id)
  if (!node) return []
  const banned = new Set(subtreeIds(nodes, id))
  const height = subtreeHeight(nodes, id)
  const targets: { id: string | null; label: string }[] = []
  if (node.parentId && height <= 3) targets.push({ id: null, label: 'Sin categoría padre' })
  for (const candidate of nodes) {
    if (candidate.side !== node.side || banned.has(candidate.id)) continue
    if (categoryDepth(nodes, candidate.id) + height > 3) continue
    targets.push({ id: candidate.id, label: categoryPath(nodes, candidate.id) })
  }
  return targets
}

export function canHaveChild(nodes: CategoryNode[], id: string): boolean {
  return categoryDepth(nodes, id) < 3
}

export function placeCategoryNodes(nodes: CategoryNode[], id: string, parentId: string | null, beforeId: string | null): CategoryNode[] {
  const node = categoryNode(nodes, id)
  if (!node || beforeId === id) return nodes
  if (parentId) {
    const parent = categoryNode(nodes, parentId)
    if (!parent || parent.side !== node.side) return nodes
    if (subtreeIds(nodes, id).includes(parentId)) return nodes
    if (categoryDepth(nodes, parentId) + subtreeHeight(nodes, id) > 3) return nodes
  }
  if (beforeId) {
    const before = categoryNode(nodes, beforeId)
    if (!before || before.side !== node.side || before.parentId !== parentId) return nodes
    if (subtreeIds(nodes, id).includes(beforeId)) return nodes
  }
  const updated = { ...node, parentId }
  const rest = nodes.filter((item) => item.id !== id)
  if (!beforeId) {
    const siblings = rest.filter((item) => item.parentId === parentId && item.side === node.side)
    const last = siblings[siblings.length - 1]
    if (!last) return [...rest, updated]
    const index = rest.findIndex((item) => item.id === last.id)
    const next = rest.slice()
    next.splice(index + 1, 0, updated)
    return next
  }
  const index = rest.findIndex((item) => item.id === beforeId)
  const next = rest.slice()
  next.splice(index, 0, updated)
  return next
}
