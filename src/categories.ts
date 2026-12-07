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
  { id: 'ing-mayoreo-abarrotes', name: 'Abarrotes', side: 'ingreso', parentId: 'ing-mayoreo', icon: 'box' },
  { id: 'ing-mayoreo-despensa', name: 'Despensa', side: 'ingreso', parentId: 'ing-mayoreo', icon: 'bag' },
  { id: 'ing-menudeo', name: 'Menudeo', side: 'ingreso', parentId: 'ing-ventas', icon: 'bag' },
  { id: 'ing-menudeo-mostrador', name: 'Mostrador', side: 'ingreso', parentId: 'ing-menudeo', icon: 'store' },
  { id: 'ing-menudeo-ruta', name: 'Ruta', side: 'ingreso', parentId: 'ing-menudeo', icon: 'truck' },
  { id: 'ing-linea', name: 'En línea', side: 'ingreso', parentId: 'ing-ventas', icon: 'cart' },
  { id: 'ing-linea-market', name: 'Marketplace', side: 'ingreso', parentId: 'ing-linea', icon: 'tag' },
  { id: 'ing-linea-pagina', name: 'Página propia', side: 'ingreso', parentId: 'ing-linea', icon: 'pin' },
  { id: 'ing-fletes', name: 'Fletes cobrados', side: 'ingreso', parentId: null, icon: 'truck' },
  { id: 'ing-locales', name: 'Locales', side: 'ingreso', parentId: 'ing-fletes', icon: 'pin' },
  { id: 'ing-foraneos', name: 'Foráneos', side: 'ingreso', parentId: 'ing-fletes', icon: 'truck' },
  { id: 'ing-otros', name: 'Otros ingresos', side: 'ingreso', parentId: null, icon: 'bank' },
  { id: 'ing-intereses', name: 'Intereses bancarios', side: 'ingreso', parentId: 'ing-otros', icon: 'bank' },
  { id: 'ing-activo', name: 'Venta de activo fijo', side: 'ingreso', parentId: 'ing-otros', icon: 'building' },
  { id: 'ing-recup', name: 'Recuperaciones', side: 'ingreso', parentId: 'ing-otros', icon: 'tag' },
  { id: 'ing-dev', name: 'Devoluciones y descuentos sobre ventas', side: 'ingreso', parentId: null, icon: 'tag' },
  { id: 'ing-devoluciones', name: 'Devoluciones', side: 'ingreso', parentId: 'ing-dev', icon: 'cart' },
  { id: 'ing-dev-mayoreo', name: 'Mayoreo', side: 'ingreso', parentId: 'ing-devoluciones', icon: 'store' },
  { id: 'ing-dev-menudeo', name: 'Menudeo', side: 'ingreso', parentId: 'ing-devoluciones', icon: 'bag' },
  { id: 'ing-descuentos', name: 'Descuentos', side: 'ingreso', parentId: 'ing-dev', icon: 'tag' },
  { id: 'ing-desc-pronto', name: 'Pronto pago', side: 'ingreso', parentId: 'ing-descuentos', icon: 'bank' },
  { id: 'ing-desc-vol', name: 'Por volumen', side: 'ingreso', parentId: 'ing-descuentos', icon: 'box' },
  { id: 'ing-servicios', name: 'Servicios cobrados', side: 'ingreso', parentId: null, icon: 'cog' },
  { id: 'ing-maniobras', name: 'Maniobras', side: 'ingreso', parentId: 'ing-servicios', icon: 'wrench' },
  { id: 'ing-almacen', name: 'Almacenaje', side: 'ingreso', parentId: 'ing-servicios', icon: 'building' },

  { id: 'gas-costo', name: 'Costo de ventas', side: 'gasto', parentId: null, icon: 'box' },
  { id: 'gas-compras-nac', name: 'Compras nacionales', side: 'gasto', parentId: 'gas-costo', icon: 'cart' },
  { id: 'gas-abarrotes-nac', name: 'Abarrotes', side: 'gasto', parentId: 'gas-compras-nac', icon: 'box' },
  { id: 'gas-harinas', name: 'Harinas y granos', side: 'gasto', parentId: 'gas-compras-nac', icon: 'bag' },
  { id: 'gas-compras-imp', name: 'Compras de importación', side: 'gasto', parentId: 'gas-costo', icon: 'truck' },
  { id: 'gas-abarrotes-imp', name: 'Abarrotes importados', side: 'gasto', parentId: 'gas-compras-imp', icon: 'box' },
  { id: 'gas-fletes-compra', name: 'Fletes de compra', side: 'gasto', parentId: 'gas-costo', icon: 'truck' },
  { id: 'gas-flete-foraneo', name: 'Foráneos', side: 'gasto', parentId: 'gas-fletes-compra', icon: 'truck' },
  { id: 'gas-flete-local', name: 'Zona metropolitana', side: 'gasto', parentId: 'gas-fletes-compra', icon: 'pin' },
  { id: 'gas-operacion', name: 'Gastos de operación', side: 'gasto', parentId: null, icon: 'cog' },
  { id: 'gas-nomina', name: 'Nómina', side: 'gasto', parentId: 'gas-operacion', icon: 'users' },
  { id: 'gas-sueldos', name: 'Sueldos', side: 'gasto', parentId: 'gas-nomina', icon: 'users' },
  { id: 'gas-imss', name: 'IMSS', side: 'gasto', parentId: 'gas-nomina', icon: 'building' },
  { id: 'gas-infonavit', name: 'INFONAVIT', side: 'gasto', parentId: 'gas-nomina', icon: 'building' },
  { id: 'gas-isn', name: 'ISN', side: 'gasto', parentId: 'gas-nomina', icon: 'bank' },
  { id: 'gas-renta', name: 'Renta', side: 'gasto', parentId: 'gas-operacion', icon: 'building' },
  { id: 'gas-bodega', name: 'Bodega', side: 'gasto', parentId: 'gas-renta', icon: 'building' },
  { id: 'gas-oficina', name: 'Oficina', side: 'gasto', parentId: 'gas-renta', icon: 'building' },
  { id: 'gas-servicios', name: 'Servicios', side: 'gasto', parentId: 'gas-operacion', icon: 'cog' },
  { id: 'gas-luz', name: 'Luz', side: 'gasto', parentId: 'gas-servicios', icon: 'cog' },
  { id: 'gas-agua', name: 'Agua', side: 'gasto', parentId: 'gas-servicios', icon: 'pin' },
  { id: 'gas-internet', name: 'Internet', side: 'gasto', parentId: 'gas-servicios', icon: 'pin' },
  { id: 'gas-telefono', name: 'Teléfono', side: 'gasto', parentId: 'gas-servicios', icon: 'pin' },
  { id: 'gas-flotilla', name: 'Combustibles y mantenimiento de flotilla', side: 'gasto', parentId: 'gas-operacion', icon: 'car' },
  { id: 'gas-gasolina', name: 'Gasolina', side: 'gasto', parentId: 'gas-flotilla', icon: 'fuel' },
  { id: 'gas-diesel', name: 'Diésel', side: 'gasto', parentId: 'gas-flotilla', icon: 'fuel' },
  { id: 'gas-refacciones', name: 'Refacciones', side: 'gasto', parentId: 'gas-flotilla', icon: 'wrench' },
  { id: 'gas-verificacion', name: 'Verificación', side: 'gasto', parentId: 'gas-flotilla', icon: 'car' },
  { id: 'gas-venta', name: 'Gastos de venta', side: 'gasto', parentId: null, icon: 'cart' },
  { id: 'gas-comisiones', name: 'Comisiones', side: 'gasto', parentId: 'gas-venta', icon: 'users' },
  { id: 'gas-publicidad', name: 'Publicidad', side: 'gasto', parentId: 'gas-venta', icon: 'tag' },
  { id: 'gas-empaque', name: 'Empaque', side: 'gasto', parentId: 'gas-venta', icon: 'box' },
  { id: 'gas-admin', name: 'Gastos administrativos', side: 'gasto', parentId: null, icon: 'building' },
  { id: 'gas-hon-cont', name: 'Honorarios contables', side: 'gasto', parentId: 'gas-admin', icon: 'users' },
  { id: 'gas-hon-leg', name: 'Honorarios legales', side: 'gasto', parentId: 'gas-admin', icon: 'users' },
  { id: 'gas-papeleria', name: 'Papelería', side: 'gasto', parentId: 'gas-admin', icon: 'bag' },
  { id: 'gas-software', name: 'Software y suscripciones', side: 'gasto', parentId: 'gas-admin', icon: 'cog' },
  { id: 'gas-seguros', name: 'Seguros', side: 'gasto', parentId: 'gas-admin', icon: 'building' },
  { id: 'gas-finanzas', name: 'Gastos financieros', side: 'gasto', parentId: null, icon: 'bank' },
  { id: 'gas-comisiones-banco', name: 'Comisiones bancarias', side: 'gasto', parentId: 'gas-finanzas', icon: 'bank' },
  { id: 'gas-intereses-pag', name: 'Intereses', side: 'gasto', parentId: 'gas-finanzas', icon: 'bank' },
  { id: 'gas-impuestos', name: 'Impuestos y derechos', side: 'gasto', parentId: null, icon: 'bank' },
  { id: 'gas-isr', name: 'ISR', side: 'gasto', parentId: 'gas-impuestos', icon: 'bank' },
  { id: 'gas-iva', name: 'IVA', side: 'gasto', parentId: 'gas-impuestos', icon: 'bank' },
  { id: 'gas-derechos', name: 'Derechos y tenencias', side: 'gasto', parentId: 'gas-impuestos', icon: 'building' },
  { id: 'gas-viaticos', name: 'Viáticos y casetas', side: 'gasto', parentId: null, icon: 'pin' },
  { id: 'gas-alimentos', name: 'Alimentos en ruta', side: 'gasto', parentId: 'gas-viaticos', icon: 'bag' },
  { id: 'gas-hospedaje', name: 'Hospedaje', side: 'gasto', parentId: 'gas-viaticos', icon: 'building' },
  { id: 'gas-casetas', name: 'Casetas', side: 'gasto', parentId: 'gas-viaticos', icon: 'car' },
  { id: 'gas-mantenimiento', name: 'Mantenimiento de bodega y equipo', side: 'gasto', parentId: null, icon: 'wrench' },
  { id: 'gas-montacargas', name: 'Montacargas', side: 'gasto', parentId: 'gas-mantenimiento', icon: 'wrench' },
  { id: 'gas-lubricantes', name: 'Lubricantes', side: 'gasto', parentId: 'gas-mantenimiento', icon: 'fuel' },
  { id: 'gas-importacion', name: 'Gastos de importación', side: 'gasto', parentId: null, icon: 'truck' },
  { id: 'gas-aduanal', name: 'Agente aduanal', side: 'gasto', parentId: 'gas-importacion', icon: 'building' },
  { id: 'gas-pedimento', name: 'Pedimento y maniobras', side: 'gasto', parentId: 'gas-importacion', icon: 'truck' },
]

const MAYOREO_ABARROTES = new Set(['Abarrotes El Portal', 'Abarrotes San Juan', 'Distribuciones Norte'])
const MENUDEO_MOSTRADOR = new Set(['Mini Super La Paz', 'Cremería La Rosa'])

export function demoInvoiceCategory(invoice: Pick<Invoice, 'direction' | 'rfc' | 'name'>): string | undefined {
  const party = partyByRfc(invoice.rfc) ?? partyByName(invoice.name)
  if (!party) return undefined
  if (invoice.direction === 'emitida') {
    if (MENUDEO_MOSTRADOR.has(party.name)) return 'ing-menudeo-mostrador'
    if (party.name === 'Tiendas del Centro') return 'ing-mayoreo-despensa'
    if (MAYOREO_ABARROTES.has(party.name)) return 'ing-mayoreo-abarrotes'
    return 'ing-mayoreo-abarrotes'
  }
  if (party.name === 'Combustibles del Valle') return 'gas-diesel'
  if (party.name === 'Lubricantes Occidente') return 'gas-lubricantes'
  if (party.name === 'Refacciones Industriales GDL') return 'gas-montacargas'
  if (party.name === 'Transportes Sierra Madre' || party.name === 'Fletes del Pacífico') return 'gas-flete-foraneo'
  if (party.name === 'Harinera de Atemajac') return 'gas-harinas'
  if (party.name === 'Comercializadora Altos') return 'gas-abarrotes-nac'
  if (party.name === 'Papelera del Bajío' || party.name === 'Empaques de Occidente' || party.name === 'Empaques y Cajas del Sur') return 'gas-empaque'
  if (party.category === 'empaques') return 'gas-empaque'
  if (party.category === 'fletes') return 'gas-flete-foraneo'
  if (party.category === 'combustible') return 'gas-diesel'
  if (party.category === 'mercancía') return 'gas-abarrotes-nac'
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
