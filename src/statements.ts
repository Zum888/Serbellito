import { ACCOUNTS } from './catalog'
import { categoryNode } from './categories'
import { addDays, daysBetween } from './format'
import type { Application, CategoryNode, Invoice, Movement } from './types'

export type Span = 'mes' | 'trimestre' | 'anio' | 'periodo'
export type Sense = 'more' | 'less'

export type PeriodWindow = {
  id: string
  from: string
  to: string
  label: string
  short: string
  previous: { from: string; to: string; label: string; short: string }
}

export type MoneyLine = {
  id: string
  label: string
  depth: number
  current: number
  prior: number
  sense: Sense
  tone: 'in' | 'out' | 'result' | 'plain'
  strong?: boolean
  final?: boolean
  estimated?: boolean
  margin?: number | null
  children: MoneyLine[]
}

export type Kpi = {
  id: string
  label: string
  kind: 'money' | 'margin'
  current: number | null
  prior: number | null
}

export type Statement = {
  lines: MoneyLine[]
  kpis: Kpi[]
  net: { current: number; prior: number }
}

export type BalanceSheet = {
  activo: MoneyLine[]
  pasivo: MoneyLine[]
  assets: { current: number; prior: number }
  liabilities: { current: number; prior: number }
  equity: { current: number; prior: number }
  squares: boolean
  ratios: {
    liquidity: { current: number | null; prior: number | null }
    acid: { current: number | null; prior: number | null }
    debt: { current: number | null; prior: number | null }
  }
  composition: { label: string; amount: number; color: string }[]
  funding: { label: string; amount: number; color: string }[]
}

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

// Activo fijo, inventario, crédito y capital no están en la demo.
// Quedan fijos, en centavos, para una distribuidora de este volumen.
const ESTIMATE = {
  inventory: 31_248_000,
  transport: 86_400_000,
  furniture: 12_850_000,
  depreciation: 18_640_000,
  credits: 20_000_000,
  capital: 50_000_000,
}

const OPERATING = ['gas-operacion', 'gas-venta', 'gas-admin', 'gas-mantenimiento', 'gas-viaticos', 'gas-importacion']
const ALWAYS = new Set(['gas-operacion', 'gas-venta', 'gas-admin', 'gas-costo'])

function endOfMonth(year: number, month: number): string {
  const day = new Date(year, month, 0).getDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function quarterName(quarter: number, year: number, short: boolean): string {
  const ord = quarter === 1 ? '1er' : quarter === 3 ? '3er' : `${quarter}º`
  return short ? `${ord} trim. ${year}` : `${ord} trimestre ${year}`
}

export function periodWindows(span: Span, monthKeys: string[]): PeriodWindow[] {
  const years = [...new Set(monthKeys.map((key) => Number(key.slice(0, 4))).filter((year) => year > 1900))].sort((a, b) => a - b)
  if (!years.length) years.push(2026)
  if (span === 'anio') {
    return years.map((year) => ({
      id: `y-${year}`,
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      label: String(year),
      short: String(year),
      previous: { from: `${year - 1}-01-01`, to: `${year - 1}-12-31`, label: String(year - 1), short: String(year - 1) },
    }))
  }
  if (span === 'trimestre') {
    const windows: PeriodWindow[] = []
    for (const year of years) {
      for (let quarter = 1; quarter <= 4; quarter += 1) {
        const start = (quarter - 1) * 3 + 1
        const prevQuarter = quarter === 1 ? 4 : quarter - 1
        const prevYear = quarter === 1 ? year - 1 : year
        const prevStart = (prevQuarter - 1) * 3 + 1
        windows.push({
          id: `q-${year}-${quarter}`,
          from: `${year}-${String(start).padStart(2, '0')}-01`,
          to: endOfMonth(year, start + 2),
          label: quarterName(quarter, year, false),
          short: quarterName(quarter, year, true),
          previous: {
            from: `${prevYear}-${String(prevStart).padStart(2, '0')}-01`,
            to: endOfMonth(prevYear, prevStart + 2),
            label: quarterName(prevQuarter, prevYear, false),
            short: quarterName(prevQuarter, prevYear, true),
          },
        })
      }
    }
    return windows
  }
  return monthKeys.map((key) => {
    const year = Number(key.slice(0, 4))
    const month = Number(key.slice(5, 7))
    const prev = new Date(year, month - 2, 1)
    const prevYear = prev.getFullYear()
    const prevMonth = prev.getMonth() + 1
    return {
      id: `m-${key}`,
      from: `${key}-01`,
      to: endOfMonth(year, month),
      label: `${MONTHS[month - 1]} ${year}`,
      short: `${MONTHS[month - 1].slice(0, 3)} ${year}`,
      previous: {
        from: `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`,
        to: endOfMonth(prevYear, prevMonth),
        label: `${MONTHS[prevMonth - 1]} ${prevYear}`,
        short: `${MONTHS[prevMonth - 1].slice(0, 3)} ${prevYear}`,
      },
    }
  })
}

const RANGE_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function rangePart(iso: string): { day: number; month: string; year: number; key: string } {
  const [year, month, day] = iso.split('-').map(Number)
  return { day, month: RANGE_MONTHS[month - 1] ?? iso, year, key: `${year}-${month}` }
}

export function rangeLabel(from: string, to: string): string {
  const start = from <= to ? from : to
  const end = from <= to ? to : from
  const a = rangePart(start)
  const b = rangePart(end)
  if (start === end) return `${a.day} ${a.month} ${a.year}`
  if (a.key === b.key) return `${a.day}–${b.day} ${a.month} ${a.year}`
  if (a.year === b.year) return `${a.day} ${a.month} – ${b.day} ${b.month} ${a.year}`
  return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`
}

export function rangeWindow(from: string, to: string): PeriodWindow {
  const start = from <= to ? from : to
  const end = from <= to ? to : from
  const length = daysBetween(end, start) + 1
  const prevTo = addDays(start, -1)
  const prevFrom = addDays(prevTo, 1 - length)
  const label = rangeLabel(start, end)
  const previous = rangeLabel(prevFrom, prevTo)
  return {
    id: `p-${start}-${end}`,
    from: start,
    to: end,
    label,
    short: label,
    previous: { from: prevFrom, to: prevTo, label: previous, short: previous },
  }
}

export function shiftRange(from: string, to: string, direction: -1 | 1): { from: string; to: string } {
  const start = from <= to ? from : to
  const end = from <= to ? to : from
  const length = daysBetween(end, start) + 1
  return { from: addDays(start, direction * length), to: addDays(end, direction * length) }
}

export function versus(span: Span): string {
  if (span === 'mes') return 'vs. mes anterior'
  if (span === 'trimestre') return 'vs. trimestre anterior'
  if (span === 'periodo') return 'vs. periodo anterior'
  return 'vs. año anterior'
}

const QUARTER_WEIGHTS = [
  [98, 100, 102],
  [101, 97, 102],
  [96, 102, 102],
  [98, 103, 99],
]

function splitCents(total: number, weights: number[]): number[] {
  const sum = weights.reduce((part, weight) => part + weight, 0)
  if (!sum) return weights.map(() => 0)
  const exact = weights.map((weight) => (total * weight) / sum)
  const parts = exact.map((value) => Math.trunc(value))
  let drift = total - parts.reduce((part, value) => part + value, 0)
  const order = exact
    .map((value, index) => ({ index, frac: Math.abs(value - Math.trunc(value)) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index)
  const step = drift < 0 ? -1 : 1
  let cursor = 0
  while (drift !== 0 && order.length) {
    parts[order[cursor % order.length].index] += step
    drift -= step
    cursor += 1
  }
  return parts
}

function monthCategoryMap(invoices: Invoice[], year: number, month: number): Map<string, number> {
  const quarter = Math.floor((month - 1) / 3)
  const start = quarter * 3 + 1
  const source = totals(invoices, `${year}-${String(start).padStart(2, '0')}-01`, endOfMonth(year, start + 2))
  const offset = month - start
  const map = new Map<string, number>()
  for (const [id, amount] of source) map.set(id, splitCents(amount, QUARTER_WEIGHTS[quarter])[offset])
  return map
}

function findLine(lines: MoneyLine[], id: string): MoneyLine | undefined {
  for (const line of lines) {
    if (line.id === id) return line
    const child = findLine(line.children, id)
    if (child) return child
  }
  return undefined
}

function applyIsrGap(statement: Statement, gap: number) {
  if (!gap) return
  const isr = findLine(statement.lines, 'isr')
  const neta = findLine(statement.lines, 'neta')
  const income = findLine(statement.lines, 'ingresos')
  if (!isr || !neta) return
  isr.current += gap
  neta.current -= gap
  neta.margin = margin(neta.current, income?.current ?? 0)
  statement.net.current = neta.current
  const netKpi = statement.kpis.find((item) => item.id === 'neta')
  const marginKpi = statement.kpis.find((item) => item.id === 'margen')
  if (netKpi) netKpi.current = neta.current
  if (marginKpi) marginKpi.current = neta.margin
}

function paintPrior(statement: Statement, previous: Statement) {
  const amounts = indexLines(previous.lines)
  const walk = (lines: MoneyLine[]) => {
    for (const line of lines) {
      line.prior = amounts.get(line.id) ?? 0
      walk(line.children)
    }
  }
  walk(statement.lines)
  statement.net.prior = previous.net.current
  for (const kpi of statement.kpis) kpi.prior = previous.kpis.find((item) => item.id === kpi.id)?.current ?? null
}

type MonthDraft = { key: string; month: number; statement: Statement }

function monthDrafts(nodes: CategoryNode[], invoices: Invoice[], year: number): MonthDraft[] {
  const drafts: MonthDraft[] = []
  for (let quarter = 0; quarter < 4; quarter += 1) {
    const start = quarter * 3 + 1
    const from = `${year}-${String(start).padStart(2, '0')}-01`
    const to = endOfMonth(year, start + 2)
    const official = buildStatement(nodes, invoices, {
      id: `q-${year}-${quarter + 1}`,
      from,
      to,
      label: '',
      short: '',
      previous: { from: '0000-01-01', to: '0000-01-01', label: '', short: '' },
    })
    const slice: MonthDraft[] = []
    for (let offset = 0; offset < 3; offset += 1) {
      const month = start + offset
      const statement = statementFromMaps(nodes, monthCategoryMap(invoices, year, month), new Map())
      slice.push({ key: `${year}-${String(month).padStart(2, '0')}`, month, statement })
    }
    const isr = (statement: Statement) => findLine(statement.lines, 'isr')?.current ?? 0
    applyIsrGap(slice[2].statement, (findLine(official.lines, 'isr')?.current ?? 0) - slice.reduce((sum, item) => sum + isr(item.statement), 0))
    drafts.push(...slice)
  }
  for (let index = 1; index < drafts.length; index += 1) paintPrior(drafts[index].statement, drafts[index - 1].statement)
  return drafts
}

function monthStatement(nodes: CategoryNode[], invoices: Invoice[], key: string): Statement {
  const year = Number(key.slice(0, 4))
  const month = Number(key.slice(5, 7))
  const drafts = monthDrafts(nodes, invoices, year)
  const found = drafts.find((item) => item.key === key) ?? { statement: statementFromMaps(nodes, new Map(), new Map()) }
  if (month === 1) {
    const december = monthDrafts(nodes, invoices, year - 1).find((item) => item.month === 12)
    if (december) paintPrior(found.statement, december.statement)
  }
  return found.statement
}

function fullMonthKey(from: string, to: string): string | null {
  if (!/^\d{4}-\d{2}-01$/.test(from)) return null
  const year = Number(from.slice(0, 4))
  const month = Number(from.slice(5, 7))
  return to === endOfMonth(year, month) ? from.slice(0, 7) : null
}

function rangeMap(invoices: Invoice[], from: string, to: string): Map<string, number> {
  const map = new Map<string, number>()
  if (from > to) return map
  let year = Number(from.slice(0, 4))
  let month = Number(from.slice(5, 7))
  const endKey = to.slice(0, 7)
  while (`${year}-${String(month).padStart(2, '0')}` <= endKey) {
    const key = `${year}-${String(month).padStart(2, '0')}`
    const monthTo = endOfMonth(year, month)
    const overlapFrom = from > `${key}-01` ? from : `${key}-01`
    const overlapTo = to < monthTo ? to : monthTo
    const days = daysBetween(overlapTo, overlapFrom) + 1
    const dim = Number(monthTo.slice(8, 10))
    for (const [id, amount] of monthCategoryMap(invoices, year, month)) {
      const share = days === dim ? amount : Math.round((amount * days) / dim)
      if (share) map.set(id, (map.get(id) ?? 0) + share)
    }
    month += 1
    if (month === 13) {
      month = 1
      year += 1
    }
  }
  return map
}

function rangedStatement(nodes: CategoryNode[], invoices: Invoice[], window: PeriodWindow): Statement {
  const currentKey = fullMonthKey(window.from, window.to)
  const priorKey = fullMonthKey(window.previous.from, window.previous.to)
  const current = currentKey ? monthStatement(nodes, invoices, currentKey) : statementFromMaps(nodes, rangeMap(invoices, window.from, window.to), new Map())
  const prior = priorKey ? monthStatement(nodes, invoices, priorKey) : statementFromMaps(nodes, rangeMap(invoices, window.previous.from, window.previous.to), new Map())
  paintPrior(current, prior)
  return current
}

export function statementFor(nodes: CategoryNode[], invoices: Invoice[], window: PeriodWindow): Statement {
  if (window.id.startsWith('m-')) return monthStatement(nodes, invoices, window.from.slice(0, 7))
  if (window.id.startsWith('p-')) return rangedStatement(nodes, invoices, window)
  return buildStatement(nodes, invoices, window)
}

function inWindow(map: Map<string, number>, ids: string[]): number {
  return ids.reduce((sum, id) => sum + (map.get(id) ?? 0), 0)
}

function totals(invoices: Invoice[], from: string, to: string): Map<string, number> {
  const map = new Map<string, number>()
  for (const invoice of invoices) {
    if (invoice.vigencia === 'cancelado' || invoice.issueDate < from || invoice.issueDate > to) continue
    const id = invoice.categoryId ?? 'sin'
    map.set(id, (map.get(id) ?? 0) + invoice.total)
  }
  return map
}

function covered(nodes: CategoryNode[], id: string, skip: Set<string>): string[] {
  if (skip.has(id)) return []
  const ids = [id]
  for (const node of nodes) {
    if (node.parentId === id) ids.push(...covered(nodes, node.id, skip))
  }
  return ids
}

function branch(
  nodes: CategoryNode[],
  currentMap: Map<string, number>,
  priorMap: Map<string, number>,
  id: string,
  depth: number,
  tone: MoneyLine['tone'],
  sense: Sense,
  skip: Set<string>,
  force: boolean,
): MoneyLine | null {
  const node = categoryNode(nodes, id)
  if (!node || skip.has(id)) return null
  const children = nodes
    .filter((item) => item.parentId === id)
    .map((item) => branch(nodes, currentMap, priorMap, item.id, depth + 1, tone, sense, skip, false))
    .filter((item): item is MoneyLine => Boolean(item))
  const current = inWindow(currentMap, covered(nodes, id, skip))
  const prior = inWindow(priorMap, covered(nodes, id, skip))
  if (!force && current === 0 && prior === 0) return null
  return { id, label: node.name, depth, current, prior, sense, tone, strong: depth === 0, children }
}

function negate(line: MoneyLine): MoneyLine {
  return { ...line, current: -line.current, prior: -line.prior, children: line.children.map(negate) }
}

function result(id: string, label: string, current: number, prior: number, margin?: number | null, final?: boolean): MoneyLine {
  return { id, label, depth: 0, current, prior, sense: 'more', tone: 'result', strong: true, final, margin, children: [] }
}

function line(partial: Omit<MoneyLine, 'children'> & { children?: MoneyLine[] }): MoneyLine {
  return { children: [], ...partial }
}

function margin(profit: number, income: number): number | null {
  if (income === 0) return null
  return profit / income
}

type Column = {
  income: number
  cogs: number
  operating: number
  financialExpense: number
  financialIncome: number
  gross: number
  operatingIncome: number
  pretax: number
  isr: number
  net: number
}

function columnOf(income: number, cogs: number, operating: number, financialExpense: number, financialIncome: number): Column {
  const gross = income - cogs
  const operatingIncome = gross - operating
  const pretax = operatingIncome - financialExpense + financialIncome
  const isr = Math.round(Math.max(0, pretax) * 0.3)
  return { income, cogs, operating, financialExpense, financialIncome, gross, operatingIncome, pretax, isr, net: pretax - isr }
}

export function buildStatement(nodes: CategoryNode[], invoices: Invoice[], window: PeriodWindow): Statement {
  return statementFromMaps(nodes, totals(invoices, window.from, window.to), totals(invoices, window.previous.from, window.previous.to))
}

function statementFromMaps(nodes: CategoryNode[], currentMap: Map<string, number>, priorMap: Map<string, number>): Statement {
  const skip = new Set(['ing-intereses'])
  const incomeChildren = ['ing-ventas', 'ing-fletes', 'ing-servicios', 'ing-otros']
    .map((id) => branch(nodes, currentMap, priorMap, id, 1, 'in', 'more', skip, false))
    .filter((item): item is MoneyLine => Boolean(item))
  const contra = branch(nodes, currentMap, priorMap, 'ing-dev', 1, 'out', 'more', new Set(), false)
  if (contra) incomeChildren.push(negate(contra))
  const income = incomeChildren.reduce((sum, item) => sum + item.current, 0)
  const incomePrior = incomeChildren.reduce((sum, item) => sum + item.prior, 0)
  const ingresos = line({
    id: 'ingresos',
    label: 'Ingresos',
    depth: 0,
    current: income,
    prior: incomePrior,
    sense: 'more',
    tone: 'in',
    strong: true,
    children: incomeChildren,
  })
  const cogsLine = branch(nodes, currentMap, priorMap, 'gas-costo', 0, 'out', 'less', new Set(), true) ?? line({
    id: 'gas-costo',
    label: 'Costo de ventas',
    depth: 0,
    current: 0,
    prior: 0,
    sense: 'less',
    tone: 'out',
    strong: true,
  })
  const operatingLines = OPERATING.map((id) => branch(nodes, currentMap, priorMap, id, 0, 'out', 'less', new Set(), ALWAYS.has(id))).filter(
    (item): item is MoneyLine => Boolean(item),
  )
  const operating = operatingLines.reduce((sum, item) => sum + item.current, 0)
  const operatingPrior = operatingLines.reduce((sum, item) => sum + item.prior, 0)
  const finExpense = branch(nodes, currentMap, priorMap, 'gas-finanzas', 0, 'out', 'less', new Set(), true) ?? line({
    id: 'gas-finanzas',
    label: 'Gastos financieros',
    depth: 0,
    current: 0,
    prior: 0,
    sense: 'less',
    tone: 'out',
    strong: true,
  })
  finExpense.label = 'Gastos financieros'
  const finIncome = branch(nodes, currentMap, priorMap, 'ing-intereses', 0, 'in', 'more', new Set(), true) ?? line({
    id: 'ing-intereses',
    label: 'Productos financieros',
    depth: 0,
    current: 0,
    prior: 0,
    sense: 'more',
    tone: 'in',
    strong: true,
  })
  finIncome.label = 'Productos financieros'
  finIncome.depth = 0
  finIncome.strong = true
  const now = columnOf(income, cogsLine.current, operating, finExpense.current, finIncome.current)
  const before = columnOf(incomePrior, cogsLine.prior, operatingPrior, finExpense.prior, finIncome.prior)
  const grossMargin = margin(now.gross, now.income)
  const netMargin = margin(now.net, now.income)
  const lines: MoneyLine[] = [
    ingresos,
    cogsLine,
    result('bruta', 'Utilidad bruta', now.gross, before.gross, grossMargin),
    ...operatingLines,
    result('operacion', 'Utilidad de operación', now.operatingIncome, before.operatingIncome, margin(now.operatingIncome, now.income)),
    finExpense,
    finIncome,
    result('uai', 'Utilidad antes de impuestos', now.pretax, before.pretax, margin(now.pretax, now.income)),
    line({
      id: 'isr',
      label: 'ISR',
      depth: 0,
      current: now.isr,
      prior: before.isr,
      sense: 'less',
      tone: 'out',
      estimated: true,
    }),
    result('neta', 'Utilidad neta', now.net, before.net, netMargin, true),
  ]
  return {
    lines,
    net: { current: now.net, prior: before.net },
    kpis: [
      { id: 'ingresos', label: 'Ingresos', kind: 'money', current: now.income, prior: before.income },
      { id: 'bruta', label: 'Utilidad bruta', kind: 'money', current: now.gross, prior: before.gross },
      { id: 'neta', label: 'Utilidad neta', kind: 'money', current: now.net, prior: before.net },
      { id: 'margen', label: 'Margen neto', kind: 'margin', current: netMargin, prior: margin(before.net, before.income) },
    ],
  }
}

const MONTH_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

export type MonthColumn = { key: string; label: string; values: Map<string, number> }

function indexLines(lines: MoneyLine[], map = new Map<string, number>()) {
  for (const line of lines) {
    map.set(line.id, line.current)
    indexLines(line.children, map)
  }
  return map
}

function alignMonths(lines: MoneyLine[], columns: MonthColumn[]) {
  if (!columns.length) return
  const last = columns[columns.length - 1]
  for (const line of lines) {
    const sum = columns.reduce((total, column) => total + (column.values.get(line.id) ?? 0), 0)
    const gap = line.current - sum
    if (gap !== 0) last.values.set(line.id, (last.values.get(line.id) ?? 0) + gap)
    alignMonths(line.children, columns)
  }
}

export function monthColumns(nodes: CategoryNode[], invoices: Invoice[], window: PeriodWindow, lines: MoneyLine[]): MonthColumn[] {
  const columns: MonthColumn[] = []
  const cache = new Map<number, MonthDraft[]>()
  let year = Number(window.from.slice(0, 4))
  let month = Number(window.from.slice(5, 7))
  const endKey = window.to.slice(0, 7)
  while (`${year}-${String(month).padStart(2, '0')}` <= endKey) {
    const key = `${year}-${String(month).padStart(2, '0')}`
    let drafts = cache.get(year)
    if (!drafts) {
      drafts = monthDrafts(nodes, invoices, year)
      cache.set(year, drafts)
    }
    const draft = drafts.find((item) => item.key === key)
    columns.push({ key, label: MONTH_LABELS[month - 1], values: draft ? indexLines(draft.statement.lines) : new Map() })
    month += 1
    if (month === 13) {
      month = 1
      year += 1
    }
  }
  alignMonths(lines, columns)
  return columns
}

function pending(invoices: Invoice[], applications: Application[], movements: Movement[], direction: 'emitida' | 'recibida', asOf: string): number {
  const dates = new Map(movements.map((movement) => [movement.id, movement.date]))
  const paid = new Map<string, number>()
  for (const application of applications) {
    const date = dates.get(application.movementId)
    if (!date || date > asOf) continue
    paid.set(application.invoiceId, (paid.get(application.invoiceId) ?? 0) + application.amount)
  }
  let sum = 0
  for (const invoice of invoices) {
    if (invoice.vigencia === 'cancelado' || invoice.direction !== direction || invoice.issueDate > asOf) continue
    sum += Math.max(0, invoice.total - (paid.get(invoice.id) ?? 0))
  }
  return sum
}

function banksOf(movements: Movement[]): { id: string; label: string; amount: number }[] {
  return ACCOUNTS.map((account) => ({
    id: account.id,
    label: `${account.bank} ${account.mask}`,
    amount: movements.filter((movement) => movement.accountId === account.id).reduce((sum, movement) => sum + movement.abono - movement.cargo, 0),
  }))
}

type Side = {
  cash: number
  ar: number
  ap: number
  isr: number
  net: number
  assets: number
  liabilities: number
  retained: number
  equity: number
}

function sideOf(cash: number, ar: number, ap: number, isr: number, net: number): Side {
  const assets = cash + ar + ESTIMATE.inventory + ESTIMATE.transport + ESTIMATE.furniture - ESTIMATE.depreciation
  const liabilities = ap + isr + ESTIMATE.credits
  const retained = assets - liabilities - ESTIMATE.capital - net
  return { cash, ar, ap, isr, net, assets, liabilities, retained, equity: ESTIMATE.capital + retained + net }
}

function pair(id: string, label: string, depth: number, current: number, prior: number, extra: Partial<MoneyLine> = {}): MoneyLine {
  return { id, label, depth, current, prior, sense: 'more', tone: 'plain', children: [], ...extra }
}

function ratio(part: number, whole: number): number | null {
  if (whole === 0) return null
  return part / whole
}

export function buildBalance(invoices: Invoice[], applications: Application[], movements: Movement[], window: PeriodWindow, net: { current: number; prior: number }, isr: { current: number; prior: number }): BalanceSheet {
  const banks = banksOf(movements)
  const cash = banks.reduce((sum, bank) => sum + bank.amount, 0)
  const now = sideOf(cash, pending(invoices, applications, movements, 'emitida', window.to), pending(invoices, applications, movements, 'recibida', window.to), isr.current, net.current)
  const then = sideOf(cash, pending(invoices, applications, movements, 'emitida', window.previous.to), pending(invoices, applications, movements, 'recibida', window.previous.to), isr.prior, net.prior)
  const activo: MoneyLine[] = [
    pair('bancos', 'Bancos', 0, now.cash, then.cash, {
      strong: true,
      children: banks.map((bank) => pair(bank.id, bank.label, 1, bank.amount, bank.amount)),
    }),
    pair('clientes', 'Clientes por cobrar', 0, now.ar, then.ar),
    pair('inventario', 'Inventario', 0, ESTIMATE.inventory, ESTIMATE.inventory, { estimated: true }),
    pair('circulante', 'Total activo circulante', 0, now.cash + now.ar + ESTIMATE.inventory, then.cash + then.ar + ESTIMATE.inventory, { strong: true }),
    pair('transporte', 'Equipo de transporte', 0, ESTIMATE.transport, ESTIMATE.transport, { estimated: true }),
    pair('mobiliario', 'Mobiliario y equipo', 0, ESTIMATE.furniture, ESTIMATE.furniture, { estimated: true }),
    pair('depreciacion', 'Depreciación acumulada', 0, -ESTIMATE.depreciation, -ESTIMATE.depreciation, { estimated: true, tone: 'plain' }),
    pair('fijo', 'Total activo no circulante', 0, ESTIMATE.transport + ESTIMATE.furniture - ESTIMATE.depreciation, ESTIMATE.transport + ESTIMATE.furniture - ESTIMATE.depreciation, { strong: true }),
    pair('activo', 'Total activo', 0, now.assets, then.assets, { strong: true, final: true }),
  ]
  const pasivo: MoneyLine[] = [
    pair('proveedores', 'Proveedores por pagar', 0, now.ap, then.ap),
    pair('impuestos', 'Impuestos por pagar', 0, now.isr, then.isr, { estimated: true }),
    pair('creditos', 'Créditos bancarios', 0, ESTIMATE.credits, ESTIMATE.credits, { estimated: true }),
    pair('pasivo', 'Total pasivo', 0, now.liabilities, then.liabilities, { strong: true }),
    pair('capital', 'Capital social', 0, ESTIMATE.capital, ESTIMATE.capital, { estimated: true }),
    pair('acumulados', 'Resultados acumulados', 0, now.retained, then.retained, { estimated: true }),
    pair('ejercicio', 'Resultado del ejercicio', 0, now.net, then.net, { tone: 'result' }),
    pair('capital-total', 'Total capital', 0, now.equity, then.equity, { strong: true }),
    pair('pasivo-capital', 'Total pasivo + capital', 0, now.liabilities + now.equity, then.liabilities + then.equity, { strong: true, final: true }),
  ]
  const currentAssets = (side: Side) => side.cash + side.ar + ESTIMATE.inventory
  const currentLiabilities = (side: Side) => side.ap + side.isr + ESTIMATE.credits
  const netFixed = ESTIMATE.transport + ESTIMATE.furniture - ESTIMATE.depreciation
  return {
    activo,
    pasivo,
    assets: { current: now.assets, prior: then.assets },
    liabilities: { current: now.liabilities, prior: then.liabilities },
    equity: { current: now.equity, prior: then.equity },
    squares: now.assets === now.liabilities + now.equity && then.assets === then.liabilities + then.equity,
    ratios: {
      liquidity: { current: ratio(currentAssets(now), currentLiabilities(now)), prior: ratio(currentAssets(then), currentLiabilities(then)) },
      acid: { current: ratio(currentAssets(now) - ESTIMATE.inventory, currentLiabilities(now)), prior: ratio(currentAssets(then) - ESTIMATE.inventory, currentLiabilities(then)) },
      debt: { current: ratio(now.liabilities, now.assets), prior: ratio(then.liabilities, then.assets) },
    },
    composition: [
      { label: 'Bancos', amount: now.cash, color: '#7BB4F1' },
      { label: 'Clientes', amount: now.ar, color: '#3B8BE6' },
      { label: 'Inventario', amount: ESTIMATE.inventory, color: '#5BA0EC' },
      { label: 'Activo fijo', amount: netFixed, color: '#D5E4F6' },
    ],
    funding: [
      { label: 'Pasivo', amount: now.liabilities, color: '#D7C4B8' },
      { label: 'Capital', amount: now.equity, color: '#3ead69' },
    ],
  }
}

export function isrOf(lines: MoneyLine[]): { current: number; prior: number } {
  const isr = lines.find((item) => item.id === 'isr')
  return { current: isr?.current ?? 0, prior: isr?.prior ?? 0 }
}
