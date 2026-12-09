import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { DEMO_CATEGORY_NODES, categoryNode, placeCategoryNodes, subtreeIds } from './categories'
import { CATEGORIES, COMPANY, EXAMPLE_RULES, selectedAccountId } from './catalog'
import { interpret } from './chat'
import { complementoForPayment, fingerprint, guidedOrder, listStatus, movementRemaining, paymentsWithoutInvoice, unreconciledPartyPayments } from './domain'
import { todayIso, uid } from './format'
import { SEED } from './seed'
import type {
  AppState,
  BankFilters,
  Category,
  CategoryIcon,
  CategoryNode,
  CategoryRule,
  ChatAction,
  ChatMessage,
  CustomCategory,
  Detail,
  AttentionItem,
  AttentionRun,
  InvoiceFilters,
  InvoiceTab,
  Movement,
  OnboardingProfile,
  OnboardingState,
  PartyNickname,
  PartyProfile,
  RouteName,
} from './types'
import { pendingBalance } from './domain'

const KEY = 'serbellito.demo.v3'

export const EMPTY_PROFILE: OnboardingProfile = {
  name: '',
  email: '',
  phone: '',
  rfc: '',
  razon: '',
  comercial: '',
  tipo: '',
  web: '',
  companyEmail: '',
  companyPhone: '',
}

export function freshOnboarding(): OnboardingState {
  return { step: 'gate', sat: 'pending', bank: 'pending', bankFile: '', bankAdded: 0, profile: { ...EMPTY_PROFILE } }
}

function textField(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function profileFrom(value: Partial<OnboardingProfile> | undefined): OnboardingProfile {
  const source = value ?? {}
  return {
    name: textField(source.name),
    email: textField(source.email),
    phone: textField(source.phone),
    rfc: textField(source.rfc),
    razon: textField(source.razon),
    comercial: textField(source.comercial),
    tipo: source.tipo === 'fisica' || source.tipo === 'moral' ? source.tipo : '',
    web: textField(source.web),
    companyEmail: textField(source.companyEmail),
    companyPhone: textField(source.companyPhone),
  }
}

function normalizeOnboarding(value: OnboardingState | undefined): OnboardingState {
  const base = freshOnboarding()
  if (!value || typeof value !== 'object') return base
  const steps = ['gate', 'account', 'company', 'sat', 'bank', 'summary', 'done']
  return {
    step: steps.includes(value.step) ? value.step : 'gate',
    sat: value.sat === 'connected' || value.sat === 'skipped' ? value.sat : 'pending',
    bank: value.bank === 'example' || value.bank === 'file' || value.bank === 'skipped' ? value.bank : 'pending',
    bankFile: typeof value.bankFile === 'string' ? value.bankFile : '',
    bankAdded: typeof value.bankAdded === 'number' ? value.bankAdded : 0,
    profile: profileFrom(value.profile),
  }
}

export const EMPTY_BANK_FILTERS: BankFilters = {
  query: '',
  account: 'acc-bbva',
  category: 'todas',
  reconciliation: 'todas',
  from: '',
  to: '',
}

export const EMPTY_INVOICE_FILTERS: InvoiceFilters = {
  query: '',
  party: 'todas',
  vigencia: 'todas',
  pago: 'todas',
  complemento: 'todas',
  metodo: 'todas',
  uso: 'todas',
  monto: 'todas',
  estado: 'todas',
  from: '',
  to: '',
}

function categorySide(name: string, state: AppState): 'gasto' | 'ingreso' {
  const custom = state.customCategories.find((item) => item.name === name)
  if (custom) return custom.side
  if (name === 'cobros de clientes') return 'ingreso'
  const rule = state.categoryRules.find((item) => item.category === name)
  return rule?.side ?? 'gasto'
}

function renameCategory(state: AppState, from: string, to: string): AppState {
  const source = from.trim()
  const target = to.trim()
  if (!source || !target || source === target) return state
  const side = categorySide(source, state)
  const builtIn = (CATEGORIES as readonly string[]).includes(source)
  return {
    ...state,
    hiddenCategories: builtIn ? [...new Set([...state.hiddenCategories, source])] : state.hiddenCategories.filter((item) => item !== target),
    customCategories: addCategory(
      state.customCategories.filter((item) => item.name !== source && item.name !== target),
      target,
      side,
    ),
    categoryRules: state.categoryRules.map((rule) => (rule.category === source ? { ...rule, category: target } : rule)),
    movements: state.movements.map((movement) => (movement.category === source ? { ...movement, category: target } : movement)),
  }
}

function deleteCategory(state: AppState, name: string): AppState {
  const side = categorySide(name, state)
  const fallback = side === 'ingreso' ? 'cobros de clientes' : name === 'mercancía' ? 'empaques' : 'mercancía'
  return {
    ...state,
    hiddenCategories: [...new Set([...state.hiddenCategories, name])],
    customCategories: state.customCategories.filter((item) => item.name !== name),
    categoryRules: state.categoryRules.filter((rule) => rule.category !== name),
    movements: state.movements.map((movement) => (movement.category === name ? { ...movement, category: fallback } : movement)),
  }
}

function addCategory(categories: CustomCategory[], name: string, side: 'gasto' | 'ingreso'): CustomCategory[] {
  const trimmed = name.trim()
  if (!trimmed) return categories
  if (categories.some((item) => item.name.localeCompare(trimmed, 'es-MX', { sensitivity: 'accent' }) === 0)) return categories
  return [...categories, { name: trimmed, side }]
}

function cleanProfile(profile: PartyProfile): PartyProfile | null {
  const razonSocial = profile.razonSocial.trim()
  const nombreComercial = profile.nombreComercial.trim()
  const subnombre = profile.subnombre.trim()
  if (!profile.rfc || !razonSocial || !nombreComercial || !subnombre) return null
  return { rfc: profile.rfc, razonSocial, nombreComercial, subnombre }
}

function upsertRule(rules: CategoryRule[], rule: CategoryRule): CategoryRule[] {
  const category = rule.category.trim()
  if (!rule.rfc || !category) return rules
  return [...rules.filter((item) => item.rfc !== rule.rfc), { rfc: rule.rfc, side: rule.side, category }]
}

function seedRecents(invoices: AppState['invoices']): string[] {
  const ids: string[] = []
  const ordered = [...invoices].sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.id.localeCompare(a.id))
  for (const invoice of ordered) {
    if (!invoice.categoryId || ids.includes(invoice.categoryId)) continue
    ids.push(invoice.categoryId)
    if (ids.length === 8) break
  }
  return ids
}

function freshState(): AppState {
  return {
    version: 3,
    onboarding: freshOnboarding(),
    guided: null,
    categoryRules: EXAMPLE_RULES,
    customCategories: [],
    hiddenCategories: [],
    categoryNodes: DEMO_CATEGORY_NODES.map((node) => ({ ...node })),
    partyProfiles: [],
    nicknames: [],
    messages: [],
    movements: SEED.movements,
    invoices: SEED.invoices,
    complementos: SEED.complementos,
    applications: SEED.applications,
    sidebarCollapsed: false,
    route: 'inicio',
    detail: null,
    detailBack: null,
    reconcileId: null,
    attentionExpanded: false,
    bankFilters: EMPTY_BANK_FILTERS,
    invoiceTab: 'todas',
    invoiceFilters: EMPTY_INVOICE_FILTERS,
    attentionRun: null,
    recentCategoryIds: seedRecents(SEED.invoices),
  }
}

function openFromListo(state: AppState): AppState {
  const params = new URLSearchParams(window.location.search)
  if (params.get('listo') !== '1') return state
  params.delete('listo')
  const query = params.toString()
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`)
  return {
    ...state,
    route: 'inicio',
    detail: null,
    detailBack: null,
    reconcileId: null,
    guided: null,
    onboarding: {
      ...state.onboarding,
      step: 'done',
      profile: {
        ...state.onboarding.profile,
        name: COMPANY.user,
        email: 'padrinazo@demo.com',
        phone: '33 0000 0000',
      },
    },
  }
}

function loadState(): AppState {
  return openFromListo(readStoredState())
}

function readStoredState(): AppState {
  try {
    localStorage.removeItem('serbellito.demo.v1')
    localStorage.removeItem('serbellito.demo.v2')
    const raw = localStorage.getItem(KEY)
    if (!raw) return freshState()
    const parsed = JSON.parse(raw) as AppState
    if (
      parsed.version !== 3 ||
      parsed.invoices?.length !== SEED.invoices.length ||
      !Array.isArray(parsed.movements) ||
      parsed.movements.length !== SEED.movements.length ||
      parsed.movements.some((movement) => String(movement.reference ?? '').includes('-ALT-')) ||
      parsed.invoices.filter((invoice) => invoice.vigencia === 'cancelado').map((invoice) => invoice.folio).sort().join() !==
        SEED.invoices.filter((invoice) => invoice.vigencia === 'cancelado').map((invoice) => invoice.folio).sort().join() ||
      parsed.invoices.some((invoice) => invoice.vigencia === 'cancelado' && !invoice.cancelMotivo)
    ) {
      return freshState()
    }
    if (parsed.invoiceTab !== 'todas' && parsed.invoiceTab !== 'recibidas' && parsed.invoiceTab !== 'emitidas') parsed.invoiceTab = 'todas'
    parsed.invoiceFilters = { ...EMPTY_INVOICE_FILTERS, ...(parsed.invoiceFilters ?? {}) }
    if (parsed.invoices.some((invoice) => !invoice.usoCfdi || !invoice.formaPago)) return freshState()
    if (!Array.isArray(parsed.categoryRules)) parsed.categoryRules = EXAMPLE_RULES
    if (!Array.isArray(parsed.customCategories)) parsed.customCategories = []
    if (!Array.isArray(parsed.hiddenCategories)) parsed.hiddenCategories = []
    if (!Array.isArray(parsed.categoryNodes) || parsed.categoryNodes.length === 0) {
      parsed.categoryNodes = DEMO_CATEGORY_NODES.map((node) => ({ ...node }))
      const seeded = new Map(SEED.invoices.map((invoice) => [invoice.id, invoice.categoryId]))
      parsed.invoices = parsed.invoices.map((invoice) => ({ ...invoice, categoryId: invoice.categoryId ?? seeded.get(invoice.id) }))
    }
    if (!Array.isArray(parsed.partyProfiles)) parsed.partyProfiles = []
    if (!Array.isArray(parsed.nicknames)) parsed.nicknames = []
    parsed.attentionRun = null
    if (!Array.isArray(parsed.recentCategoryIds)) parsed.recentCategoryIds = seedRecents(parsed.invoices)
    parsed.onboarding = normalizeOnboarding(parsed.onboarding)
    parsed.messages = []
    parsed.guided = null
    parsed.route = 'inicio'
    parsed.detail = null
    parsed.detailBack = null
    parsed.reconcileId = null
    return parsed
  } catch {
    return freshState()
  }
}

type Action =
  | { type: 'reset' }
  | { type: 'clear-chat' }
  | { type: 'add-message'; message: ChatMessage }
  | { type: 'replace-message'; id: string; message: ChatMessage }
  | { type: 'toggle-sidebar' }
  | { type: 'navigate'; route: RouteName }
  | { type: 'open-detail'; detail: Detail }
  | { type: 'close-detail' }
  | { type: 'open-reconcile'; movementId: string }
  | { type: 'close-reconcile' }
  | { type: 'bank-filters'; filters: BankFilters }
  | { type: 'invoice-filters'; filters: InvoiceFilters }
  | { type: 'invoice-tab'; tab: InvoiceTab }
  | { type: 'toggle-attention' }
  | { type: 'select-account'; accountId: string }
  | { type: 'open-category'; category: Category }
  | { type: 'set-category'; movementId: string; category: Category; always?: { rfc: string; side: 'gasto' | 'ingreso' } }
  | { type: 'save-rule'; rfc: string; side: 'gasto' | 'ingreso'; category: string }
  | { type: 'create-category'; name: string; side: 'gasto' | 'ingreso' }
  | { type: 'rename-category'; from: string; to: string }
  | { type: 'delete-category'; name: string }
  | { type: 'add-category-node'; name: string; side: 'gasto' | 'ingreso'; parentId: string | null; icon: CategoryIcon }
  | { type: 'rename-category-node'; id: string; name: string }
  | { type: 'move-category-node'; id: string; parentId: string | null }
  | { type: 'place-category-node'; id: string; parentId: string | null; beforeId: string | null }
  | { type: 'set-category-icon'; id: string; icon: CategoryIcon }
  | { type: 'remove-category-node'; id: string; moveTo: string | null }
  | { type: 'set-invoice-category'; invoiceId: string; categoryId: string | null; rfcAll?: boolean }
  | { type: 'restore-invoice-categories'; changes: Array<{ invoiceId: string; categoryId: string | null }>; recentCategoryIds: string[]; rule?: { rfc: string; previous: CategoryRule | null } | null }
  | { type: 'delete-rule'; rfc: string }
  | { type: 'save-profile'; profile: PartyProfile }
  | { type: 'nickname'; rfc: string; apodo: string; skipped: boolean }
  | { type: 'confirm'; movementId: string; invoiceIds: string[] }
  | { type: 'undo'; movementId: string }
  | { type: 'complemento'; invoiceId: string }
  | { type: 'import'; movements: Movement[] }
  | { type: 'party'; direction: 'recibida' | 'emitida'; name: string }
  | { type: 'guided-arm'; order: string[] }
  | { type: 'guided-advance' }
  | { type: 'onboarding'; patch: Partial<Omit<OnboardingState, 'profile'>> & { profile?: Partial<OnboardingProfile> } }
  | { type: 'start-attention'; run: AttentionRun; invoiceFilters?: InvoiceFilters; bankFilters?: BankFilters; detail: Detail | null }
  | { type: 'clear-attention-run' }

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'reset':
      return freshState()
    case 'clear-chat':
      return { ...state, messages: [], guided: null, route: 'inicio', reconcileId: null, detail: null, detailBack: null }
    case 'add-message':
      return { ...state, messages: [...state.messages, action.message] }
    case 'replace-message':
      return { ...state, messages: state.messages.map((message) => (message.id === action.id ? action.message : message)) }
    case 'toggle-sidebar':
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed }
    case 'navigate': {
      const keep = (action.route === 'facturas' && state.attentionRun?.place === 'facturas') || (action.route === 'bancos' && state.attentionRun?.place === 'bancos')
      return {
        ...state,
        route: action.route,
        detail: null,
        detailBack: null,
        reconcileId: action.route === 'inicio' ? state.reconcileId : null,
        attentionRun: keep ? state.attentionRun : null,
        invoiceFilters: !keep && state.attentionRun?.place === 'facturas' ? { ...state.invoiceFilters, estado: 'todas' } : state.invoiceFilters,
      }
    }
    case 'start-attention':
      return {
        ...state,
        attentionRun: action.run,
        route: action.run.place,
        reconcileId: null,
        detail: action.detail,
        detailBack: null,
        invoiceTab: action.run.place === 'facturas' ? 'todas' : state.invoiceTab,
        invoiceFilters: action.invoiceFilters ?? state.invoiceFilters,
        bankFilters: action.bankFilters ?? state.bankFilters,
      }
    case 'clear-attention-run':
      return {
        ...state,
        attentionRun: null,
        detail: state.attentionRun?.place === 'bancos' ? null : state.detail,
        invoiceFilters: state.attentionRun?.place === 'facturas' ? { ...state.invoiceFilters, estado: 'todas' } : state.invoiceFilters,
        bankFilters: state.attentionRun?.place === 'bancos' ? { ...state.bankFilters, reconciliation: 'todas' } : state.bankFilters,
      }
    case 'open-detail':
      return {
        ...state,
        detailBack: { route: state.route, detail: state.detail },
        detail: action.detail,
        route: action.detail.type === 'invoice' ? 'facturas' : action.detail.type === 'party' ? 'personas' : 'bancos',
        reconcileId: null,
      }
    case 'close-detail':
      if (!state.detailBack) return { ...state, detail: null }
      return { ...state, route: state.detailBack.route, detail: state.detailBack.detail, detailBack: null }
    case 'open-reconcile':
      return { ...state, route: 'inicio', detail: null, detailBack: null, reconcileId: action.movementId }
    case 'close-reconcile':
      return { ...state, reconcileId: null }
    case 'bank-filters':
      return { ...state, bankFilters: action.filters, route: 'bancos', detail: null, detailBack: null, reconcileId: null }
    case 'select-account':
      return { ...state, bankFilters: { ...state.bankFilters, account: action.accountId } }
    case 'open-category':
      return {
        ...state,
        route: 'bancos',
        detail: null,
        detailBack: null,
        reconcileId: null,
        bankFilters: {
          ...EMPTY_BANK_FILTERS,
          account: selectedAccountId(state.bankFilters.account),
          category: action.category,
        },
      }
    case 'invoice-filters':
      return { ...state, invoiceFilters: action.filters }
    case 'invoice-tab':
      return { ...state, invoiceTab: action.tab, invoiceFilters: { ...state.invoiceFilters, party: 'todas' } }
    case 'toggle-attention':
      return { ...state, attentionExpanded: !state.attentionExpanded }
    case 'set-category':
      return {
        ...state,
        categoryRules: action.always ? upsertRule(state.categoryRules, { ...action.always, category: action.category }) : state.categoryRules,
        movements: state.movements.map((movement) => {
          if (movement.id !== action.movementId) return movement
          let reconciliation = movement.reconciliation
          if (movement.reconciliation !== 'confirmada') {
            if (action.category === 'traspasos entre cuentas propias' || action.category === 'comisiones') reconciliation = 'no_requiere'
            else if (movement.reconciliation === 'no_requiere') {
              reconciliation = movement.suggestionIds.length ? 'por_revisar' : 'sin_coincidencia'
            }
          }
          return { ...movement, category: action.category, reconciliation }
        }),
      }
    case 'save-rule':
      return { ...state, categoryRules: upsertRule(state.categoryRules, action) }
    case 'create-category': {
      const name = action.name.trim()
      const exists = state.categoryNodes.some((node) => node.parentId === null && node.side === action.side && node.name.localeCompare(name, 'es-MX', { sensitivity: 'accent' }) === 0)
      const categoryNodes = exists || !name ? state.categoryNodes : [...state.categoryNodes, { id: uid('cat'), name, side: action.side, parentId: null, icon: 'tag' as const }]
      return {
        ...state,
        customCategories: addCategory(state.customCategories, action.name, action.side),
        hiddenCategories: state.hiddenCategories.filter((item) => item !== name),
        categoryNodes,
      }
    }
    case 'add-category-node': {
      const name = action.name.trim()
      if (!name) return state
      if (action.parentId) {
        const parent = categoryNode(state.categoryNodes, action.parentId)
        if (!parent || parent.side !== action.side) return state
        let depth = 1
        let cursor: CategoryNode | undefined = parent
        while (cursor?.parentId) {
          depth += 1
          cursor = categoryNode(state.categoryNodes, cursor.parentId)
        }
        if (depth >= 3) return state
      }
      return {
        ...state,
        categoryNodes: [...state.categoryNodes, { id: uid('cat'), name, side: action.side, parentId: action.parentId, icon: action.icon }],
      }
    }
    case 'rename-category-node': {
      const name = action.name.trim()
      if (!name) return state
      return { ...state, categoryNodes: state.categoryNodes.map((node) => (node.id === action.id ? { ...node, name } : node)) }
    }
    case 'move-category-node': {
      const node = categoryNode(state.categoryNodes, action.id)
      if (!node) return state
      if (action.parentId) {
        const parent = categoryNode(state.categoryNodes, action.parentId)
        if (!parent || parent.side !== node.side) return state
        if (subtreeIds(state.categoryNodes, node.id).includes(parent.id)) return state
      }
      return { ...state, categoryNodes: state.categoryNodes.map((item) => (item.id === node.id ? { ...item, parentId: action.parentId } : item)) }
    }
    case 'place-category-node':
      return { ...state, categoryNodes: placeCategoryNodes(state.categoryNodes, action.id, action.parentId, action.beforeId) }
    case 'set-category-icon':
      return { ...state, categoryNodes: state.categoryNodes.map((node) => (node.id === action.id ? { ...node, icon: action.icon } : node)) }
    case 'remove-category-node': {
      const doomed = new Set(subtreeIds(state.categoryNodes, action.id))
      if (action.moveTo && doomed.has(action.moveTo)) return state
      const names = new Set(state.categoryNodes.filter((node) => doomed.has(node.id)).map((node) => node.name))
      return {
        ...state,
        categoryNodes: state.categoryNodes.filter((node) => !doomed.has(node.id)),
        invoices: state.invoices.map((invoice) => (invoice.categoryId && doomed.has(invoice.categoryId) ? { ...invoice, categoryId: action.moveTo ?? undefined } : invoice)),
        categoryRules: state.categoryRules.flatMap((rule) => {
          if (!doomed.has(rule.category) && !names.has(rule.category)) return [rule]
          if (!action.moveTo) return []
          return [{ ...rule, category: action.moveTo }]
        }),
      }
    }
    case 'set-invoice-category': {
      const current = state.invoices.find((invoice) => invoice.id === action.invoiceId)
      if (!current) return state
      const recent = action.categoryId
        ? [action.categoryId, ...(state.recentCategoryIds ?? []).filter((id) => id !== action.categoryId)].slice(0, 8)
        : state.recentCategoryIds ?? []
      const side = current.direction === 'emitida' ? 'ingreso' : 'gasto'
      return {
        ...state,
        recentCategoryIds: recent,
        categoryRules: action.rfcAll && action.categoryId
          ? upsertRule(state.categoryRules, { rfc: current.rfc, side, category: action.categoryId })
          : state.categoryRules,
        invoices: state.invoices.map((invoice) => {
          const sameRfc = action.rfcAll && invoice.rfc === current.rfc && invoice.direction === current.direction
          if (invoice.id !== action.invoiceId && !sameRfc) return invoice
          return { ...invoice, categoryId: action.categoryId ?? undefined }
        }),
      }
    }
    case 'restore-invoice-categories': {
      const next = new Map(action.changes.map((change) => [change.invoiceId, change.categoryId]))
      const categoryRules = !action.rule
        ? state.categoryRules
        : action.rule.previous
          ? upsertRule(state.categoryRules, action.rule.previous)
          : state.categoryRules.filter((rule) => rule.rfc !== action.rule?.rfc)
      return {
        ...state,
        recentCategoryIds: action.recentCategoryIds.slice(0, 8),
        categoryRules,
        invoices: state.invoices.map((invoice) => (next.has(invoice.id) ? { ...invoice, categoryId: next.get(invoice.id) ?? undefined } : invoice)),
      }
    }
    case 'rename-category':
      return renameCategory(state, action.from, action.to)
    case 'delete-category':
      return deleteCategory(state, action.name)
    case 'delete-rule':
      return { ...state, categoryRules: state.categoryRules.filter((rule) => rule.rfc !== action.rfc) }
    case 'save-profile': {
      const profile = cleanProfile(action.profile)
      if (!profile) return state
      return { ...state, partyProfiles: [...state.partyProfiles.filter((item) => item.rfc !== profile.rfc), profile] }
    }
    case 'nickname': {
      const apodo = action.apodo.trim()
      const next: PartyNickname = { rfc: action.rfc, apodo, skipped: action.skipped || apodo.length === 0 }
      if (!action.rfc) return state
      return { ...state, nicknames: [...state.nicknames.filter((item) => item.rfc !== action.rfc), next] }
    }
    case 'confirm': {
      const movement = state.movements.find((item) => item.id === action.movementId)
      if (!movement || movement.reconciliation === 'no_requiere') return state
      let remaining = movementRemaining(movement, state.applications)
      if (remaining <= 0) return state
      const direction = movement.cargo > 0 ? 'recibida' : 'emitida'
      const chosen = [...new Set(action.invoiceIds)]
        .map((id) => state.invoices.find((invoice) => invoice.id === id))
        .filter((invoice): invoice is NonNullable<typeof invoice> => Boolean(invoice))
        .filter((invoice) => invoice.vigencia === 'vigente' && invoice.direction === direction)
      const created: AppState['applications'] = []
      let applications = state.applications
      for (const invoice of chosen) {
        if (remaining <= 0) break
        const pending = pendingBalance(invoice, applications)
        const take = Math.min(pending, remaining)
        if (take <= 0) continue
        const prior = applications.filter((item) => item.invoiceId === invoice.id).length
        const complemento = complementoForPayment(invoice, prior)
        const next = {
          id: uid('app'),
          movementId: movement.id,
          invoiceId: invoice.id,
          amount: take,
          ...(complemento ? { complemento } : {}),
        }
        created.push(next)
        applications = [...applications, next]
        remaining -= take
      }
      if (!created.length) return state
      return {
        ...state,
        applications,
        movements: state.movements.map((item) =>
          item.id === movement.id
            ? { ...item, reconciliation: remaining === 0 ? 'confirmada' : item.suggestionIds.length ? 'por_revisar' : 'sin_coincidencia' }
            : item,
        ),
      }
    }
    case 'undo': {
      const movement = state.movements.find((item) => item.id === action.movementId)
      if (!movement || !state.applications.some((item) => item.movementId === movement.id)) return state
      return {
        ...state,
        applications: state.applications.filter((item) => item.movementId !== movement.id),
        movements: state.movements.map((item) =>
          item.id === movement.id
            ? { ...item, reconciliation: item.suggestionIds.length ? 'por_revisar' : 'sin_coincidencia' }
            : item,
        ),
      }
    }
    case 'complemento': {
      const invoice = state.invoices.find((item) => item.id === action.invoiceId)
      if (!invoice || invoice.complemento !== 'pendiente') return state
      const paid = state.applications.filter((item) => item.invoiceId === invoice.id).reduce((sum, item) => sum + item.amount, 0)
      return {
        ...state,
        invoices: state.invoices.map((item) => (item.id === invoice.id ? { ...item, complemento: 'recibido' } : item)),
        complementos: [
          ...state.complementos,
          {
            id: uid('comp'),
            invoiceId: invoice.id,
            folio: `CP-${invoice.folio}`,
            uuid: uid('uuid'),
            fecha: todayIso(),
            amount: paid || invoice.total,
          },
        ],
      }
    }
    case 'import': {
      const known = new Set(state.movements.map((movement) => fingerprint(movement)))
      const fresh = action.movements.filter((movement) => !known.has(fingerprint(movement)))
      if (!fresh.length) return state
      return { ...state, movements: [...state.movements, ...fresh] }
    }
    case 'party':
      return {
        ...state,
        route: 'facturas',
        detail: null,
        detailBack: null,
        reconcileId: null,
        invoiceTab: action.direction === 'recibida' ? 'recibidas' : 'emitidas',
        invoiceFilters: { ...EMPTY_INVOICE_FILTERS, party: action.name },
      }
    case 'onboarding': {
      const next = {
        ...state.onboarding,
        ...action.patch,
        profile: profileFrom({ ...state.onboarding.profile, ...action.patch.profile }),
      }
      const entering = next.step === 'done' && state.onboarding.step !== 'done'
      return {
        ...state,
        onboarding: next,
        route: entering ? 'inicio' : state.route,
        detail: entering ? null : state.detail,
        detailBack: entering ? null : state.detailBack,
        reconcileId: entering ? null : state.reconcileId,
        guided: entering ? null : state.guided,
      }
    }
    case 'guided-arm':
      return {
        ...state,
        route: 'inicio',
        detail: null,
        detailBack: null,
        reconcileId: null,
        guided: { phase: 'drop', order: action.order, checks: 0, step: 0 },
      }
    case 'guided-advance': {
      const guided = state.guided
      if (!guided || guided.phase === 'done') return state
      if (guided.phase === 'drop') {
        return { ...state, guided: { ...guided, phase: 'checklist', checks: 1 } }
      }
      if (guided.phase === 'checklist') {
        if (guided.checks >= 4) {
          return {
            ...state,
            route: 'facturas',
            detail: null,
            detailBack: null,
            reconcileId: null,
            invoiceTab: 'recibidas',
            invoiceFilters: EMPTY_INVOICE_FILTERS,
            guided: { ...guided, phase: 'running', step: 0 },
          }
        }
        return { ...state, guided: { ...guided, checks: guided.checks + 1 } }
      }
      const next = Math.min(guided.order.length, guided.step + 8)
      if (next >= guided.order.length) {
        return { ...state, invoiceTab: 'recibidas', guided: { ...guided, step: next, phase: 'done' } }
      }
      return { ...state, guided: { ...guided, step: next } }
    }
    default:
      return state
  }
}

function openAttention(state: AppState, dispatch: (action: Action) => void, item?: AttentionItem) {
  const canReconcile = (invoice: AppState['invoices'][number]) =>
    pendingBalance(invoice, state.applications) > 0 &&
    invoice.complemento !== 'recibido' &&
    !state.complementos.some((doc) => doc.invoiceId === invoice.id) &&
    unreconciledPartyPayments(invoice, state.movements, state.applications).length > 0
  const matching = (status: string) => state.invoices.filter((invoice) => listStatus(invoice, state.movements, state.applications) === status)
  const unbilled = paymentsWithoutInvoice(state.movements, state.applications).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
  const goInvoices = (status: 'por_confirmar' | 'sin_vincular' | 'sin_complemento', focusId?: string) => {
    const list = matching(status)
    const ready = list.find((invoice) => canReconcile(invoice))
    const focus = focusId && list.some((invoice) => invoice.id === focusId) ? focusId : ready?.id ?? list[0]?.id ?? null
    dispatch({
      type: 'start-attention',
      run: { place: 'facturas', status, total: list.length, focusId: focus },
      invoiceFilters: { ...EMPTY_INVOICE_FILTERS, estado: status },
      detail: null,
    })
  }
  const goBanks = () => {
    const first = unbilled[0]
    dispatch({
      type: 'start-attention',
      run: { place: 'bancos', status: 'sin_factura', total: unbilled.length, focusId: first?.id ?? null },
      bankFilters: { ...EMPTY_BANK_FILTERS, account: first?.accountId ?? selectedAccountId(state.bankFilters.account), reconciliation: 'sin_factura' },
      detail: first ? { type: 'movement', id: first.id } : null,
    })
  }
  if (!item) {
    for (const status of ['por_confirmar', 'sin_vincular', 'sin_complemento'] as const) {
      if (matching(status).length) {
        goInvoices(status)
        return
      }
    }
    if (unbilled.length) goBanks()
    return
  }
  const movement = item.movementId ? state.movements.find((entry) => entry.id === item.movementId) : undefined
  const suggested = (movement?.suggestionIds ?? [])
    .map((id) => state.invoices.find((invoice) => invoice.id === id))
    .filter((invoice): invoice is AppState['invoices'][number] => Boolean(invoice))
  const invoiceId = item.invoiceId ?? suggested.find((invoice) => canReconcile(invoice))?.id ?? suggested[0]?.id
  if (!invoiceId) {
    if (unbilled.length) goBanks()
    else goInvoices('por_confirmar')
    return
  }
  const invoice = state.invoices.find((entry) => entry.id === invoiceId)
  const status = invoice ? listStatus(invoice, state.movements, state.applications) : 'por_confirmar'
  if (status === 'por_confirmar' || status === 'sin_vincular' || status === 'sin_complemento') goInvoices(status, invoiceId)
  else if (unbilled.length) goBanks()
  else goInvoices('por_confirmar')
}

type PdfView = { url: string; filename: string; title: string }

type StoreValue = {
  state: AppState
  ask: (text: string) => void
  runAction: (action: ChatAction) => void
  toggleSidebar: () => void
  navigate: (route: RouteName) => void
  openDetail: (detail: Detail) => void
  closeDetail: () => void
  openReconcile: (movementId: string) => void
  closeReconcile: () => void
  setBankFilters: (filters: BankFilters) => void
  selectAccount: (accountId: string) => void
  openCategory: (category: Category) => void
  setInvoiceFilters: (filters: InvoiceFilters) => void
  setInvoiceTab: (tab: InvoiceTab) => void
  toggleAttention: () => void
  openAttention: (item?: AttentionItem) => void
  clearAttentionRun: () => void
  setCategory: (movementId: string, category: Category, always?: { rfc: string; side: 'gasto' | 'ingreso' }) => void
  saveRule: (rule: { rfc: string; side: 'gasto' | 'ingreso'; category: string }) => void
  createCategory: (name: string, side: 'gasto' | 'ingreso') => void
  renameCategory: (from: string, to: string) => void
  deleteCategory: (name: string) => void
  addCategoryNode: (name: string, side: 'gasto' | 'ingreso', parentId: string | null, icon: CategoryIcon) => void
  renameCategoryNode: (id: string, name: string) => void
  moveCategoryNode: (id: string, parentId: string | null) => void
  placeCategoryNode: (id: string, parentId: string | null, beforeId: string | null) => void
  setCategoryIcon: (id: string, icon: CategoryIcon) => void
  removeCategoryNode: (id: string, moveTo: string | null) => void
  setInvoiceCategory: (invoiceId: string, categoryId: string | null, rfcAll?: boolean) => void
  restoreInvoiceCategories: (changes: Array<{ invoiceId: string; categoryId: string | null }>, recentCategoryIds: string[], rule?: { rfc: string; previous: CategoryRule | null } | null) => void
  deleteRule: (rfc: string) => void
  saveProfile: (profile: PartyProfile) => void
  saveNickname: (rfc: string, apodo: string, skipped?: boolean) => void
  openParty: (direction: 'recibida' | 'emitida', name: string) => void
  confirmReconcile: (movementId: string, invoiceIds: string[]) => void
  undoReconcile: (movementId: string) => void
  simulateComplemento: (invoiceId: string) => void
  importMovements: (movements: Movement[]) => void
  reset: () => void
  newChat: () => void
  patchOnboarding: (patch: Partial<Omit<OnboardingState, 'profile'>> & { profile?: Partial<OnboardingProfile> }) => void
  startGuidedFlow: () => void
  uploadOpen: boolean
  uploadFile: File | null
  uploadToken: number
  openUpload: (file?: File) => void
  closeUpload: () => void
  pdf: PdfView | null
  openPdf: (file: { blob: Blob; filename: string }, title: string) => void
  closePdf: () => void
  downloadFile: (file: { blob: Blob; filename: string }) => void
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadToken, setUploadToken] = useState(0)
  const [pdf, setPdf] = useState<PdfView | null>(null)
  const epoch = useRef(0)

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state))
  }, [state])

  useEffect(() => {
    const guided = state.guided
    if (!guided || guided.phase === 'done') return
    const delay = guided.phase === 'drop' ? 1100 : guided.phase === 'checklist' ? 650 : 420
    const timer = window.setTimeout(() => dispatch({ type: 'guided-advance' }), delay)
    return () => window.clearTimeout(timer)
  }, [state.guided])

  const api = useMemo<StoreValue>(() => {
    const openUpload = (file?: File) => {
      setUploadFile(file ?? null)
      setUploadToken((token) => token + 1)
      setUploadOpen(true)
    }
    const ask = (text: string) => {
      const reply = interpret(text)
      const currentEpoch = epoch.current
      dispatch({ type: 'add-message', message: { id: uid('msg'), role: 'user', kind: 'text', text } })
      if (reply.openUpload) openUpload()
      if (reply.fiscal) {
        const loadingId = uid('msg')
        dispatch({
          type: 'add-message',
          message: { id: loadingId, role: 'assistant', kind: 'sat-loading', text: 'Consultando al SAT · simulación' },
        })
        const consultedAt = new Date().toISOString()
        window.setTimeout(() => {
          if (epoch.current !== currentEpoch) return
          dispatch({
            type: 'replace-message',
            id: loadingId,
            message: {
              id: loadingId,
              role: 'assistant',
              kind: 'fiscal',
              text: reply.text,
              fiscal: { doc: reply.fiscal!, consultedAt },
            },
          })
        }, 700)
        return
      }
      dispatch({
        type: 'add-message',
        message: {
          id: uid('msg'),
          role: 'assistant',
          kind: reply.kind,
          text: reply.text,
          supplier: reply.supplier,
          actions: reply.actions,
        },
      })
    }
    const runAction = (action: ChatAction) => {
      if (action.type === 'ask') ask(action.text)
      else if (action.type === 'upload') openUpload()
      else if (action.type === 'banks-unbilled') {
        dispatch({ type: 'bank-filters', filters: { ...EMPTY_BANK_FILTERS, reconciliation: 'sin_factura' } })
      } else if (action.type === 'reconcile') dispatch({ type: 'open-reconcile', movementId: action.movementId })
      else if (action.type === 'invoice') dispatch({ type: 'open-detail', detail: { type: 'invoice', id: action.invoiceId } })
      else if (action.type === 'party-invoices') dispatch({ type: 'party', direction: action.direction, name: action.name })
    }
    return {
      state,
      ask,
      runAction,
      toggleSidebar: () => dispatch({ type: 'toggle-sidebar' }),
      navigate: (route) => dispatch({ type: 'navigate', route }),
      openDetail: (detail) => dispatch({ type: 'open-detail', detail }),
      closeDetail: () => dispatch({ type: 'close-detail' }),
      openReconcile: (movementId) => dispatch({ type: 'open-reconcile', movementId }),
      closeReconcile: () => dispatch({ type: 'close-reconcile' }),
      setBankFilters: (filters) => dispatch({ type: 'bank-filters', filters }),
      selectAccount: (accountId) => dispatch({ type: 'select-account', accountId }),
      openCategory: (category) => dispatch({ type: 'open-category', category }),
      setInvoiceFilters: (filters) => dispatch({ type: 'invoice-filters', filters }),
      setInvoiceTab: (tab) => dispatch({ type: 'invoice-tab', tab }),
      toggleAttention: () => dispatch({ type: 'toggle-attention' }),
      openAttention: (item) => openAttention(state, dispatch, item),
      clearAttentionRun: () => dispatch({ type: 'clear-attention-run' }),
      setCategory: (movementId, category, always) => dispatch({ type: 'set-category', movementId, category, always }),
      saveRule: (rule) => dispatch({ type: 'save-rule', ...rule }),
      createCategory: (name, side) => dispatch({ type: 'create-category', name, side }),
      renameCategory: (from, to) => dispatch({ type: 'rename-category', from, to }),
      deleteCategory: (name) => dispatch({ type: 'delete-category', name }),
      addCategoryNode: (name, side, parentId, icon) => dispatch({ type: 'add-category-node', name, side, parentId, icon }),
      renameCategoryNode: (id, name) => dispatch({ type: 'rename-category-node', id, name }),
      moveCategoryNode: (id, parentId) => dispatch({ type: 'move-category-node', id, parentId }),
      placeCategoryNode: (id, parentId, beforeId) => dispatch({ type: 'place-category-node', id, parentId, beforeId }),
      setCategoryIcon: (id, icon) => dispatch({ type: 'set-category-icon', id, icon }),
      removeCategoryNode: (id, moveTo) => dispatch({ type: 'remove-category-node', id, moveTo }),
      setInvoiceCategory: (invoiceId, categoryId, rfcAll) => dispatch({ type: 'set-invoice-category', invoiceId, categoryId, rfcAll }),
      restoreInvoiceCategories: (changes, recentCategoryIds, rule) => dispatch({ type: 'restore-invoice-categories', changes, recentCategoryIds, rule }),
      deleteRule: (rfc) => dispatch({ type: 'delete-rule', rfc }),
      saveProfile: (profile) => dispatch({ type: 'save-profile', profile }),
      saveNickname: (rfc, apodo, skipped = false) => dispatch({ type: 'nickname', rfc, apodo, skipped }),
      openParty: (direction, name) => dispatch({ type: 'party', direction, name }),
      confirmReconcile: (movementId, invoiceIds) => dispatch({ type: 'confirm', movementId, invoiceIds }),
      undoReconcile: (movementId) => dispatch({ type: 'undo', movementId }),
      simulateComplemento: (invoiceId) => dispatch({ type: 'complemento', invoiceId }),
      importMovements: (movements) => dispatch({ type: 'import', movements }),
      reset: () => {
        epoch.current += 1
        localStorage.removeItem(KEY)
        dispatch({ type: 'reset' })
      },
      newChat: () => {
        epoch.current += 1
        dispatch({ type: 'clear-chat' })
      },
      patchOnboarding: (patch) => dispatch({ type: 'onboarding', patch }),
      startGuidedFlow: () => {
        const phase = state.guided?.phase
        if (phase === 'drop' || phase === 'checklist' || phase === 'running') return
        dispatch({ type: 'guided-arm', order: guidedOrder(state.invoices, state.applications) })
      },
      uploadOpen,
      uploadFile,
      uploadToken,
      openUpload,
      closeUpload: () => setUploadOpen(false),
      pdf,
      openPdf: (file, title) => {
        const url = URL.createObjectURL(file.blob)
        setPdf((current) => {
          if (current) URL.revokeObjectURL(current.url)
          return { url, filename: file.filename, title }
        })
      },
      closePdf: () => {
        setPdf((current) => {
          if (current) URL.revokeObjectURL(current.url)
          return null
        })
      },
      downloadFile: (file) => {
        const url = URL.createObjectURL(file.blob)
        const link = document.createElement('a')
        link.href = url
        link.download = file.filename
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      },
    }
  }, [pdf, state, uploadFile, uploadOpen, uploadToken])

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext)
  if (!value) throw new Error('Store missing')
  return value
}
