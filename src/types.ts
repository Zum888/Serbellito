export type Direction = 'recibida' | 'emitida'
export type Metodo = 'PUE' | 'PPD'
export type Vigencia = 'vigente' | 'cancelado'
export type CancelMotivo = '01' | '02' | '03' | '04'
export type ComplementoStatus = 'no_aplica' | 'pendiente' | 'recibido'
export type Reconciliation = 'sin_coincidencia' | 'por_revisar' | 'confirmada' | 'no_requiere'
export type PaymentStatus = 'sin_pago' | 'parcial' | 'pagada'

export type KnownCategory =
  | 'mercancía'
  | 'empaques'
  | 'fletes'
  | 'combustible'
  | 'cobros de clientes'
  | 'comisiones'
  | 'traspasos entre cuentas propias'

export type Category = KnownCategory | (string & {})

export type CategoryRule = {
  rfc: string
  side: 'gasto' | 'ingreso'
  category: string
}

export type CustomCategory = {
  name: string
  side: 'gasto' | 'ingreso'
}

export type CategoryIcon =
  | 'tag'
  | 'cart'
  | 'store'
  | 'bag'
  | 'truck'
  | 'pin'
  | 'fuel'
  | 'wrench'
  | 'car'
  | 'cog'
  | 'users'
  | 'box'
  | 'building'
  | 'bank'

export type CategoryNode = {
  id: string
  name: string
  side: 'gasto' | 'ingreso'
  parentId: string | null
  icon: CategoryIcon
}

export type PartyProfile = {
  rfc: string
  razonSocial: string
  nombreComercial: string
  subnombre: string
}

export type PartyNickname = {
  rfc: string
  apodo: string
  skipped: boolean
}

export type Invoice = {
  id: string
  direction: Direction
  folio: string
  uuid: string
  rfc: string
  name: string
  issueDate: string
  total: number
  metodo: Metodo
  vigencia: Vigencia
  complemento: ComplementoStatus
  concept: string
  usoCfdi: string
  formaPago: string
  cancelDate?: string
  cancelMotivo?: CancelMotivo
  categoryId?: string
}

export type Movement = {
  id: string
  date: string
  concept: string
  accountId: string
  cargo: number
  abono: number
  category: Category
  reconciliation: Reconciliation
  suggestionIds: string[]
  relatedMovementId?: string
  reference?: string
  origin: 'seed' | 'ejemplo' | 'csv'
  sourceName?: string
}

export type Application = {
  id: string
  movementId: string
  invoiceId: string
  amount: number
  complemento?: 'pendiente' | 'recibido'
}

export type Complemento = {
  id: string
  invoiceId: string
  folio: string
  uuid: string
  fecha: string
  amount: number
}

export type RouteName = 'inicio' | 'bancos' | 'facturas' | 'categorias' | 'personas' | 'graficas'

export type Detail = { type: 'invoice' | 'movement' | 'party'; id: string }

export type BankFilters = {
  query: string
  account: string
  category: string
  reconciliation: string
  from: string
  to: string
}

export type InvoiceTab = 'todas' | 'recibidas' | 'emitidas'

export type InvoiceFilters = {
  query: string
  party: string
  vigencia: string
  pago: string
  complemento: string
  metodo: string
  uso: string
  monto: string
  estado: string
  from: string
  to: string
}

export type FiscalDoc = 'constancia' | 'opinion'

export type ChatAction =
  | { type: 'ask'; text: string }
  | { type: 'banks-unbilled' }
  | { type: 'upload' }
  | { type: 'reconcile'; movementId: string }
  | { type: 'invoice'; invoiceId: string }
  | { type: 'party-invoices'; direction: Direction; name: string }

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  kind:
    | 'text'
    | 'debt'
    | 'unbilled'
    | 'pending'
    | 'fiscal'
    | 'sat-loading'
    | 'upload'
    | 'import'
  text: string
  supplier?: string
  fiscal?: { doc: FiscalDoc; consultedAt: string }
  actions?: { label: string; action: ChatAction }[]
}

export type GuidedFlow = {
  phase: 'drop' | 'checklist' | 'running' | 'done'
  order: string[]
  checks: number
  step: number
}

export type OnboardingStep = 'gate' | 'account' | 'company' | 'sat' | 'bank' | 'summary' | 'done'

export type OnboardingProfile = {
  name: string
  email: string
  phone: string
  rfc: string
  razon: string
  comercial: string
  tipo: '' | 'fisica' | 'moral'
  web: string
  companyEmail: string
  companyPhone: string
}

export type OnboardingState = {
  step: OnboardingStep
  sat: 'pending' | 'connected' | 'skipped'
  bank: 'pending' | 'example' | 'file' | 'skipped'
  bankFile: string
  bankAdded: number
  profile: OnboardingProfile
}

export type AttentionRun = {
  place: 'facturas' | 'bancos'
  status: string
  total: number
  focusId: string | null
}

export type AppState = {
  version: 3
  onboarding: OnboardingState
  guided: GuidedFlow | null
  categoryRules: CategoryRule[]
  customCategories: CustomCategory[]
  hiddenCategories: string[]
  categoryNodes: CategoryNode[]
  partyProfiles: PartyProfile[]
  nicknames: PartyNickname[]
  messages: ChatMessage[]
  movements: Movement[]
  invoices: Invoice[]
  complementos: Complemento[]
  applications: Application[]
  sidebarCollapsed: boolean
  route: RouteName
  detail: Detail | null
  detailBack: { route: RouteName; detail: Detail | null } | null
  reconcileId: string | null
  attentionExpanded: boolean
  bankFilters: BankFilters
  invoiceTab: InvoiceTab
  invoiceFilters: InvoiceFilters
  attentionRun: AttentionRun | null
  recentCategoryIds: string[]
}

export type AttentionItem = {
  id: string
  title: string
  line: string
  action: string
  tone: 'review'
  kind: 'reconcile' | 'complemento'
  movementId?: string
  invoiceId?: string
}
