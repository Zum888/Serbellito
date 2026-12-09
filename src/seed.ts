import { DEMO_CATEGORY_NODES, demoInvoiceCategory } from './categories'
import { CUSTOMERS, PUE_FORMAS, SERVICE_PROVIDERS, SUPPLIERS } from './catalog'
import {
  attentionItems,
  findParty,
  guidedOrder,
  exactPaymentIds,
  invoiceCandidates,
  invoiceFlow,
  movementRemaining,
  partyMovements,
  unreconciledPartyPayments,
  invoicesWithoutRelation,
  movementsWithoutRelation,
  invoiceReconciliation,
  isChoiceCase,
  listStatus,
  paymentStatus,
  paymentsWithoutInvoice,
  pendingBalance,
  reconcileQuestion,
  suggestMovement,
  supplierDebt,
} from './domain'
import { addDays, makeUuid } from './format'
import type { Application, Complemento, Invoice, Movement } from './types'

function cents(pesos: number): number {
  return Math.round(pesos * 100)
}

let uuidN = 20

function nextUuid(): string {
  uuidN += 1
  return makeUuid(uuidN)
}

function invoice(partial: Omit<Invoice, 'usoCfdi' | 'formaPago'> & Partial<Pick<Invoice, 'usoCfdi' | 'formaPago'>>): Invoice {
  const party = [...SUPPLIERS, ...CUSTOMERS, ...SERVICE_PROVIDERS].find((item) => item.name === partial.name)
  const usoCfdi =
    partial.usoCfdi ??
    (partial.vigencia === 'cancelado' ? 'S01' : party?.category === 'mercancía' || partial.direction === 'emitida' ? 'G01' : 'G03')
  const formaPago = partial.formaPago ?? (partial.metodo === 'PUE' ? '03' : '99')
  return { ...partial, usoCfdi, formaPago }
}

export type SeedData = {
  invoices: Invoice[]
  movements: Movement[]
  applications: Application[]
  complementos: Complemento[]
}

function build(): SeedData {
  const invoices: Invoice[] = []
  const movements: Movement[] = []
  const applications: Application[] = []
  const complementos: Complemento[] = []

  const add = (entry: Invoice) => {
    invoices.push(entry)
    return entry
  }

  add(invoice({
    id: 'inv-a102',
    direction: 'recibida',
    folio: 'A-102',
    uuid: nextUuid(),
    rfc: 'EOC920614H72',
    name: 'Empaques de Occidente',
    issueDate: '2026-06-15',
    total: cents(12000),
    metodo: 'PPD',
    vigencia: 'cancelado',
    complemento: 'no_aplica',
    concept: 'Cajas corrugadas canceladas',
    cancelDate: '2026-06-22',
    cancelMotivo: '02',
  }))

  add(invoice({
    id: 'inv-a184',
    direction: 'recibida',
    folio: 'A-184',
    uuid: nextUuid(),
    rfc: 'EOC920614H72',
    name: 'Empaques de Occidente',
    issueDate: '2026-10-20',
    total: cents(12000),
    metodo: 'PPD',
    vigencia: 'vigente',
    complemento: 'recibido',
    concept: 'Cajas de cartón corrugado',
  }))
  complementos.push({
    id: 'comp-a184',
    invoiceId: 'inv-a184',
    folio: 'CP-184',
    uuid: nextUuid(),
    fecha: '2026-11-01',
    amount: cents(12000),
  })

  add(invoice({
    id: 'inv-a191',
    direction: 'recibida',
    folio: 'A-191',
    uuid: nextUuid(),
    rfc: 'EOC920614H72',
    name: 'Empaques de Occidente',
    issueDate: '2026-10-28',
    total: cents(6560),
    metodo: 'PPD',
    vigencia: 'vigente',
    complemento: 'pendiente',
    concept: 'Cajas y separadores',
  }))

  add(invoice({
    id: 'inv-p220',
    direction: 'recibida',
    folio: 'P-220',
    uuid: nextUuid(),
    rfc: 'PBA880201K31',
    name: 'Papelera del Bajío',
    issueDate: '2026-09-18',
    total: cents(20000),
    metodo: 'PPD',
    vigencia: 'vigente',
    complemento: 'pendiente',
    concept: 'Papel kraft y bolsas',
  }))

  add(invoice({
    id: 'inv-t088',
    direction: 'recibida',
    folio: 'T-088',
    uuid: nextUuid(),
    rfc: 'TSM010815Q44',
    name: 'Transportes Sierra Madre',
    issueDate: '2026-10-06',
    total: cents(7250),
    metodo: 'PUE',
    vigencia: 'vigente',
    complemento: 'no_aplica',
    concept: 'Flete Guadalajara–Tepic',
  }))

  add(invoice({
    id: 'inv-t091',
    direction: 'recibida',
    folio: 'T-091',
    uuid: nextUuid(),
    rfc: 'TSM010815Q44',
    name: 'Transportes Sierra Madre',
    issueDate: '2026-10-22',
    total: cents(7250),
    metodo: 'PUE',
    vigencia: 'vigente',
    complemento: 'no_aplica',
    concept: 'Flete Guadalajara–Mazatlán',
  }))

  add(invoice({
    id: 'inv-r055',
    direction: 'recibida',
    folio: 'R-055',
    uuid: nextUuid(),
    rfc: 'RIG950330M18',
    name: 'Refacciones Industriales GDL',
    issueDate: '2026-08-12',
    total: cents(4800),
    metodo: 'PPD',
    vigencia: 'vigente',
    complemento: 'pendiente',
    concept: 'Refacciones para montacargas',
  }))

  add(invoice({
    id: 'inv-f310',
    direction: 'recibida',
    folio: 'F-310',
    uuid: nextUuid(),
    rfc: '2437328834',
    name: 'Fletes del Pacífico',
    formaPago: '03',
    issueDate: '2026-10-30',
    total: cents(6480),
    metodo: 'PUE',
    vigencia: 'vigente',
    complemento: 'no_aplica',
    concept: 'Flete Guadalajara–Colima',
  }))

  add(invoice({
    id: 'inv-h118',
    direction: 'recibida',
    folio: 'H-118',
    uuid: nextUuid(),
    rfc: 'HAT870505L22',
    name: 'Harinera de Atemajac',
    issueDate: '2026-11-01',
    total: cents(15430),
    metodo: 'PUE',
    vigencia: 'vigente',
    complemento: 'no_aplica',
    concept: 'Harina de trigo a granel',
  }))

  add(invoice({
    id: 'inv-e014',
    direction: 'emitida',
    folio: 'E-014',
    uuid: nextUuid(),
    rfc: 'AEP150310D44',
    name: 'Abarrotes El Portal',
    issueDate: '2026-10-10',
    total: cents(15400),
    metodo: 'PUE',
    vigencia: 'vigente',
    complemento: 'no_aplica',
    concept: 'Venta de abarrotes',
  }))

  add(invoice({
    id: 'inv-e221',
    direction: 'emitida',
    folio: 'E-221',
    uuid: nextUuid(),
    rfc: 'MSL180725E21',
    name: 'Mini Super La Paz',
    issueDate: '2026-11-02',
    total: cents(9800),
    metodo: 'PUE',
    vigencia: 'vigente',
    complemento: 'no_aplica',
    concept: 'Venta de abarrotes',
  }))

  add(invoice({
    id: 'inv-e090',
    direction: 'emitida',
    folio: 'E-090',
    uuid: nextUuid(),
    rfc: 'TDC090214F88',
    name: 'Tiendas del Centro',
    issueDate: '2026-05-04',
    total: cents(5600),
    metodo: 'PUE',
    vigencia: 'cancelado',
    complemento: 'no_aplica',
    concept: 'Venta cancelada',
    cancelDate: '2026-05-18',
    cancelMotivo: '03',
  }))

  const linkPaid = (entry: Invoice, movement: Movement, amount = entry.total) => {
    movements.push(movement)
    applications.push({ id: `app-${movement.id}`, movementId: movement.id, invoiceId: entry.id, amount })
    if (entry.metodo === 'PPD' && entry.complemento === 'recibido') {
      complementos.push({
        id: `comp-${entry.id}`,
        invoiceId: entry.id,
        folio: `CP-${entry.folio}`,
        uuid: nextUuid(),
        fecha: movement.date,
        amount,
      })
    }
  }

  for (let i = 0; i < 61; i += 1) {
    const supplier = SUPPLIERS[i % SUPPLIERS.length]
    const canceled = i === 0
    const metodo = !canceled && i % 4 === 0 ? 'PPD' : 'PUE'
    let pesos = 2800 + ((i * 1300) % 15000)
    pesos = Math.round(pesos / 100) * 100
    if (pesos === 12000 || pesos === 7250 || pesos === 20000) pesos += 300
    const entry = add(invoice({
      id: `inv-rgen-${i}`,
      direction: 'recibida',
      folio: `RG-${1000 + i}`,
      uuid: nextUuid(),
      rfc: supplier.rfc,
      name: supplier.name,
      issueDate: `2026-${String((i % 9) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
      total: cents(pesos),
      metodo,
      vigencia: canceled ? 'cancelado' : 'vigente',
      ...(canceled ? { cancelDate: '2026-01-09', cancelMotivo: '01' as const } : {}),
      complemento: canceled || metodo === 'PUE' ? 'no_aplica' : 'recibido',
      concept: supplier.concept,
      formaPago: metodo === 'PUE' ? PUE_FORMAS[i % PUE_FORMAS.length] : '99',
    }))
    if (canceled) continue
    if (i === 4) {
      if (entry.total !== cents(8000)) throw new Error('RG-1004 total changed')
      const dates = [3, 10, 18].map((days) => addDays(entry.issueDate, days))
      const parts = [cents(3000), cents(2000), cents(3000)]
      parts.forEach((amount, index) => {
        const movement: Movement = {
          id: `mov-rgen-4-${index + 1}`,
          date: dates[index],
          concept: `SPEI COMBUSTIBLES DEL VALLE PAGO ${index + 1}`,
          accountId: index === 1 ? 'acc-banorte' : 'acc-bbva',
          cargo: amount,
          abono: 0,
          category: supplier.category,
          reconciliation: 'confirmada',
          suggestionIds: [entry.id],
          reference: `REF-R-1004-${index + 1}`,
          origin: 'seed',
        }
        movements.push(movement)
        applications.push({
          id: `app-${movement.id}`,
          movementId: movement.id,
          invoiceId: entry.id,
          amount,
          complemento: 'recibido',
        })
      })
      complementos.push(
        {
          id: 'comp-rgen-4-a',
          invoiceId: entry.id,
          folio: 'CP-1004',
          uuid: nextUuid(),
          fecha: dates[1],
          amount: cents(5000),
        },
        {
          id: 'comp-rgen-4-b',
          invoiceId: entry.id,
          folio: 'CP-1005',
          uuid: nextUuid(),
          fecha: dates[2],
          amount: cents(3000),
        },
      )
      continue
    }
    linkPaid(entry, {
      id: `mov-rgen-${i}`,
      date: addDays(entry.issueDate, 6),
      concept: `SPEI ${supplier.name.toUpperCase()}`,
      accountId: i % 3 === 0 ? 'acc-banorte' : 'acc-bbva',
      cargo: entry.total,
      abono: 0,
      category: supplier.category,
      reconciliation: 'confirmada',
      suggestionIds: [entry.id],
      reference: `REF-R-${1000 + i}`,
      origin: 'seed',
    })
  }

  for (let i = 0; i < 27; i += 1) {
    const customer = CUSTOMERS[i % CUSTOMERS.length]
    const canceled = i === 0
    let pesos = 3600 + ((i * 900) % 12000)
    pesos = Math.round(pesos / 100) * 100
    const entry = add(invoice({
      id: `inv-egen-${i}`,
      direction: 'emitida',
      folio: `EG-${1000 + i}`,
      uuid: nextUuid(),
      rfc: customer.rfc,
      name: customer.name,
      issueDate: `2026-${String((i % 9) + 1).padStart(2, '0')}-${String((i % 26) + 1).padStart(2, '0')}`,
      total: cents(pesos),
      metodo: 'PUE',
      vigencia: canceled ? 'cancelado' : 'vigente',
      ...(canceled ? { cancelDate: '2026-01-16', cancelMotivo: '04' as const } : {}),
      complemento: 'no_aplica',
      concept: customer.concept,
      formaPago: PUE_FORMAS[i % PUE_FORMAS.length],
    }))
    if (canceled) continue
    const withPayment = customer.name === 'Abarrotes San Juan' ? i === 3 : customer.name === 'Cremería La Rosa' ? i === 5 || i === 11 : false
    if (!withPayment) continue
    linkPaid(entry, {
      id: `mov-egen-${i}`,
      date: addDays(entry.issueDate, 5),
      concept: `DEPOSITO SPEI ${customer.name.toUpperCase()}`,
      accountId: i % 2 === 0 ? 'acc-bbva' : 'acc-banorte',
      cargo: 0,
      abono: entry.total,
      category: 'cobros de clientes',
      reconciliation: 'confirmada',
      suggestionIds: [entry.id],
      reference: `REF-E-${1000 + i}`,
      origin: 'seed',
    })
  }

  linkPaid(
    invoices.find((entry) => entry.id === 'inv-p220')!,
    {
      id: 'mov-papelera',
      date: '2026-10-02',
      concept: 'SPEI PAPELERA DEL BAJIO',
      accountId: 'acc-banorte',
      cargo: cents(8000),
      abono: 0,
      category: 'mercancía',
      reconciliation: 'confirmada',
      suggestionIds: ['inv-p220'],
      reference: 'REF-P220',
      origin: 'seed',
    },
    cents(8000),
  )

  linkPaid(invoices.find((entry) => entry.id === 'inv-r055')!, {
    id: 'mov-refacciones',
    date: '2026-08-20',
    concept: 'SPEI REFACCIONES INDUSTRIALES GDL',
    accountId: 'acc-bbva',
    cargo: cents(4800),
    abono: 0,
    category: 'mercancía',
    reconciliation: 'confirmada',
    suggestionIds: ['inv-r055'],
    reference: 'REF-R055',
    origin: 'seed',
  })

  linkPaid(invoices.find((entry) => entry.id === 'inv-e014')!, {
    id: 'mov-portal',
    date: '2026-10-16',
    concept: 'DEPOSITO SPEI ABARROTES EL PORTAL',
    accountId: 'acc-bbva',
    cargo: 0,
    abono: cents(15400),
    category: 'cobros de clientes',
    reconciliation: 'confirmada',
    suggestionIds: ['inv-e014'],
    reference: 'REF-E014',
    origin: 'seed',
  })

  movements.push(
    {
      id: 'mov-empaques',
      date: '2026-11-12',
      concept: 'TRANSFERENCIA SPEI EMPAQUES DE OCCIDENTE',
      accountId: 'acc-bbva',
      cargo: cents(18560),
      abono: 0,
      category: 'empaques',
      reconciliation: 'por_revisar',
      suggestionIds: ['inv-a184', 'inv-a191'],
      reference: 'REF-A184191',
      origin: 'seed',
    },
    {
      id: 'mov-sierra',
      date: '2026-11-08',
      concept: 'TRANSFERENCIA SPEI TRANSPORTES SIERRA MADRE',
      accountId: 'acc-bbva',
      cargo: cents(7250),
      abono: 0,
      category: 'fletes',
      reconciliation: 'por_revisar',
      suggestionIds: ['inv-t088', 'inv-t091'],
      reference: 'REF-T088091',
      origin: 'seed',
    },
    {
      id: 'mov-traspaso-out',
      date: '2026-11-05',
      concept: 'TRASPASO A CUENTA PROPIA BANORTE',
      accountId: 'acc-bbva',
      cargo: cents(45000),
      abono: 0,
      category: 'traspasos entre cuentas propias',
      reconciliation: 'no_requiere',
      suggestionIds: [],
      relatedMovementId: 'mov-traspaso-in',
      reference: 'REF-TR-45',
      origin: 'seed',
    },
    {
      id: 'mov-traspaso-in',
      date: '2026-11-05',
      concept: 'TRASPASO DE CUENTA PROPIA BBVA',
      accountId: 'acc-banorte',
      cargo: 0,
      abono: cents(45000),
      category: 'traspasos entre cuentas propias',
      reconciliation: 'no_requiere',
      suggestionIds: [],
      relatedMovementId: 'mov-traspaso-out',
      reference: 'REF-TR-45',
      origin: 'seed',
    },
    {
      id: 'mov-comision-bbva',
      date: '2026-11-03',
      concept: 'COMISION MANEJO DE CUENTA',
      accountId: 'acc-bbva',
      cargo: cents(145),
      abono: 0,
      category: 'comisiones',
      reconciliation: 'no_requiere',
      suggestionIds: [],
      reference: 'REF-COM-145',
      origin: 'seed',
    },
    {
      id: 'mov-comision-banorte',
      date: '2026-10-15',
      concept: 'COMISION MANEJO DE CUENTA',
      accountId: 'acc-banorte',
      cargo: cents(87),
      abono: 0,
      category: 'comisiones',
      reconciliation: 'no_requiere',
      suggestionIds: [],
      reference: 'REF-COM-87',
      origin: 'seed',
    },
    {
      id: 'mov-sin-factura',
      date: '2026-11-01',
      concept: 'CARGO TARJETA PROVEEDOR VARIOS',
      accountId: 'acc-bbva',
      cargo: cents(2340),
      abono: 0,
      category: 'mercancía',
      reconciliation: 'sin_coincidencia',
      suggestionIds: [],
      reference: 'REF-VAR-2340',
      origin: 'seed',
    },
    {
      id: 'mov-harinera',
      date: '2026-11-08',
      concept: 'SPEI HARINERA DE ATEMAJAC REF 88421',
      accountId: 'acc-banorte',
      cargo: cents(15430),
      abono: 0,
      category: 'mercancía',
      reconciliation: 'sin_coincidencia',
      suggestionIds: [],
      reference: 'REF-H118',
      origin: 'seed',
    },
    {
      id: 'mov-papelera-2',
      date: '2026-11-18',
      concept: 'SPEI PAPELERA DEL BAJIO PAGO PARCIAL',
      accountId: 'acc-bbva',
      cargo: cents(5000),
      abono: 0,
      category: 'mercancía',
      reconciliation: 'sin_coincidencia',
      suggestionIds: [],
      reference: 'REF-P220B',
      origin: 'seed',
    },
  )

  const demos: Array<{
    id: string
    folio: string
    direction: 'recibida' | 'emitida'
    name: string
    total: number
    metodo: 'PUE' | 'PPD'
    date: string
    uso: 'G01' | 'G03'
    kind: 'pue' | 'ppd' | 'revisar' | 'suelta' | 'sincomp'
    parts?: number[]
    strips?: number[]
    concept: string
  }> = [
    { id: '01', folio: 'D-501', direction: 'recibida', name: 'Harinera de Atemajac', total: 4180, metodo: 'PUE', date: '2026-11-28', uso: 'G01', kind: 'pue', concept: 'Harina de trigo en costal' },
    { id: '02', folio: 'D-502', direction: 'recibida', name: 'Fletes del Pacífico', total: 2640, metodo: 'PUE', date: '2026-11-27', uso: 'G03', kind: 'pue', concept: 'Flete Guadalajara–Puerto Vallarta' },
    { id: '03', folio: 'D-503', direction: 'recibida', name: 'Transportes Sierra Madre', total: 9150, metodo: 'PUE', date: '2026-11-26', uso: 'G03', kind: 'pue', concept: 'Flete Guadalajara–León' },
    { id: '04', folio: 'D-504', direction: 'recibida', name: 'Papelera del Bajío', total: 6400, metodo: 'PPD', date: '2026-11-25', uso: 'G01', kind: 'ppd', parts: [4000, 2400], strips: [6400], concept: 'Papel kraft y cajas' },
    { id: '05', folio: 'D-505', direction: 'recibida', name: 'Combustibles del Valle', total: 11250, metodo: 'PPD', date: '2026-11-24', uso: 'G03', kind: 'ppd', parts: [4000, 4000, 3250], strips: [8000, 3250], concept: 'Diésel para reparto' },
    { id: '06', folio: 'D-506', direction: 'recibida', name: 'Refacciones Industriales GDL', total: 5430, metodo: 'PPD', date: '2026-11-22', uso: 'G01', kind: 'ppd', parts: [5430], strips: [5430], concept: 'Baleros y bandas' },
    { id: '07', folio: 'D-507', direction: 'recibida', name: 'Comercializadora Altos', total: 3275, metodo: 'PUE', date: '2026-11-21', uso: 'G01', kind: 'revisar', concept: 'Botanas y dulces' },
    { id: '08', folio: 'D-508', direction: 'recibida', name: 'Lubricantes Occidente', total: 7860, metodo: 'PUE', date: '2026-11-19', uso: 'G03', kind: 'revisar', concept: 'Aceite para montacargas' },
    { id: '09', folio: 'D-509', direction: 'recibida', name: 'Empaques y Cajas del Sur', total: 2210, metodo: 'PUE', date: '2026-11-16', uso: 'G01', kind: 'suelta', concept: 'Cajas de cartón chicas' },
    { id: '10', folio: 'D-510', direction: 'recibida', name: 'Papelera del Bajío', total: 1540, metodo: 'PUE', date: '2026-11-14', uso: 'G01', kind: 'suelta', concept: 'Bolsas de papel' },
    { id: '11', folio: 'D-511', direction: 'recibida', name: 'Refacciones Industriales GDL', total: 4590, metodo: 'PPD', date: '2026-11-12', uso: 'G01', kind: 'sincomp', concept: 'Refacciones de banda' },
    { id: '12', folio: 'D-512', direction: 'emitida', name: 'Abarrotes El Portal', total: 6720, metodo: 'PUE', date: '2026-11-28', uso: 'G01', kind: 'pue', concept: 'Venta de abarrotes' },
    { id: '13', folio: 'D-513', direction: 'emitida', name: 'Mini Super La Paz', total: 3980, metodo: 'PUE', date: '2026-11-23', uso: 'G01', kind: 'pue', concept: 'Venta de abarrotes' },
    { id: '14', folio: 'D-514', direction: 'emitida', name: 'Tiendas del Centro', total: 8640, metodo: 'PPD', date: '2026-11-18', uso: 'G01', kind: 'ppd', parts: [5000, 3640], strips: [8640], concept: 'Pedido semanal' },
    { id: '15', folio: 'D-515', direction: 'emitida', name: 'Abarrotes San Juan', total: 5150, metodo: 'PPD', date: '2026-11-15', uso: 'G03', kind: 'ppd', parts: [5150], strips: [5150], concept: 'Surtido de tienda' },
    { id: '16', folio: 'D-516', direction: 'emitida', name: 'Distribuciones Norte', total: 2980, metodo: 'PUE', date: '2026-11-13', uso: 'G01', kind: 'revisar', concept: 'Pedido de mostrador' },
    { id: '17', folio: 'D-517', direction: 'emitida', name: 'Cremería La Rosa', total: 4410, metodo: 'PUE', date: '2026-11-11', uso: 'G01', kind: 'revisar', concept: 'Lácteos y embutidos' },
    { id: '18', folio: 'D-518', direction: 'emitida', name: 'Abarrotes El Portal', total: 1875, metodo: 'PUE', date: '2026-11-09', uso: 'G03', kind: 'suelta', concept: 'Pedido menor' },
    { id: '19', folio: 'D-519', direction: 'emitida', name: 'Mini Super La Paz', total: 7230, metodo: 'PPD', date: '2026-11-07', uso: 'G01', kind: 'sincomp', concept: 'Surtido quincenal' },
    { id: '20', folio: 'D-520', direction: 'emitida', name: 'Distribuciones Norte', total: 12480, metodo: 'PUE', date: '2026-11-05', uso: 'G01', kind: 'pue', concept: 'Pedido de sucursal' },
  ]

  demos.forEach((demo, index) => {
    const party = [...SUPPLIERS, ...CUSTOMERS].find((item) => item.name === demo.name)
    if (!party) throw new Error(`Demo party missing ${demo.name}`)
    const received = demo.direction === 'recibida'
    const entry = add(invoice({
      id: `inv-demo-${demo.id}`,
      direction: demo.direction,
      folio: demo.folio,
      uuid: nextUuid(),
      rfc: party.rfc,
      name: party.name,
      issueDate: demo.date,
      total: cents(demo.total),
      metodo: demo.metodo,
      usoCfdi: demo.uso,
      vigencia: 'vigente',
      complemento: demo.kind === 'ppd' ? 'recibido' : demo.kind === 'sincomp' ? 'pendiente' : 'no_aplica',
      concept: demo.concept,
      formaPago: demo.metodo === 'PUE' ? '03' : '99',
    }))
    if (demo.kind === 'suelta') return
    const accountId = index % 2 === 0 ? 'acc-bbva' : 'acc-banorte'
    const parts = demo.parts ?? [demo.total]
    if (parts.reduce((sum, part) => sum + part, 0) !== demo.total) throw new Error(`${demo.folio} payments`)
    if (demo.kind === 'ppd') {
      const strips = demo.strips ?? [demo.total]
      if (strips.reduce((sum, part) => sum + part, 0) !== demo.total) throw new Error(`${demo.folio} complements`)
      let cursor = 0
      strips.forEach((strip, stripIndex) => {
        complementos.push({
          id: `comp-demo-${demo.id}-${stripIndex + 1}`,
          invoiceId: entry.id,
          folio: `CP-${demo.folio}-${stripIndex + 1}`,
          uuid: nextUuid(),
          fecha: addDays(entry.issueDate, 4 + stripIndex * 5),
          amount: cents(strip),
        })
      })
      parts.forEach((part, partIndex) => {
        cursor += 1
        const movement: Movement = {
          id: `mov-demo-${demo.id}-${partIndex + 1}`,
          date: addDays(entry.issueDate, 2 + partIndex * 4),
          concept: received ? `SPEI ${party.name.toUpperCase()} PAGO ${partIndex + 1}` : `DEPOSITO SPEI ${party.name.toUpperCase()} PAGO ${partIndex + 1}`,
          accountId: partIndex % 2 === 0 ? accountId : accountId === 'acc-bbva' ? 'acc-banorte' : 'acc-bbva',
          cargo: received ? cents(part) : 0,
          abono: received ? 0 : cents(part),
          category: received ? party.category : 'cobros de clientes',
          reconciliation: 'confirmada',
          suggestionIds: [entry.id],
          reference: `REF-${demo.folio}-${partIndex + 1}`,
          origin: 'seed',
        }
        movements.push(movement)
        applications.push({
          id: `app-${movement.id}`,
          movementId: movement.id,
          invoiceId: entry.id,
          amount: cents(part),
          complemento: 'recibido',
        })
      })
      if (cursor !== parts.length) throw new Error(`${demo.folio} payment count`)
      return
    }
    const movement: Movement = {
      id: `mov-demo-${demo.id}`,
      date: addDays(entry.issueDate, demo.kind === 'revisar' ? 3 : 2),
      concept: received ? `SPEI ${party.name.toUpperCase()}` : `DEPOSITO SPEI ${party.name.toUpperCase()}`,
      accountId,
      cargo: received ? entry.total : 0,
      abono: received ? 0 : entry.total,
      category: received ? party.category : 'cobros de clientes',
      reconciliation: demo.kind === 'revisar' ? 'por_revisar' : 'confirmada',
      suggestionIds: [entry.id],
      reference: demo.kind === 'revisar'
        ? ({ '07': 'CLAVE RASTREO 2026112408', '08': 'CLAVE RASTREO 2026112185', '16': 'AUT 441902', '17': 'REF 0066104' } as Record<string, string>)[demo.id]
        : `REF-${demo.folio}`,
      origin: 'seed',
    }
    movements.push(movement)
    if (demo.kind === 'revisar') return
    applications.push({
      id: `app-${movement.id}`,
      movementId: movement.id,
      invoiceId: entry.id,
      amount: entry.total,
      complemento: demo.kind === 'sincomp' ? 'pendiente' : undefined,
    })
  })

  const alternatives: Record<string, Array<{ days: number; pesosOff: number; accountId: 'acc-bbva' | 'acc-banorte'; concept: string; reference: string }>> = {
    'inv-demo-07': [
      { days: 1, pesosOff: 0, accountId: 'acc-banorte', concept: 'TRANSFERENCIA PROVEEDOR REF 7721', reference: 'REF 0048213' },
      { days: 6, pesosOff: -15, accountId: 'acc-bbva', concept: 'SPEI COMERCIALIZADORA ALTOS', reference: 'CLAVE RASTREO 2026112106' },
      { days: 5, pesosOff: -1175, accountId: 'acc-banorte', concept: 'PAGO RFC CAL990101A11', reference: 'AUT 554210' },
      { days: 14, pesosOff: -1475, accountId: 'acc-bbva', concept: 'TARJETA COMERCIALIZADORA ALTOS', reference: 'REF 0048290' },
    ],
    'inv-demo-08': [
      { days: 1, pesosOff: 0, accountId: 'acc-bbva', concept: 'CHEQUE NOMINATIVO PROVEEDOR 3301', reference: 'CLAVE RASTREO 2026112001' },
      { days: 4, pesosOff: -12, accountId: 'acc-bbva', concept: 'SPEI LUBRICANTES OCCIDENTE', reference: 'REF 0091442' },
      { days: 2, pesosOff: -1660, accountId: 'acc-banorte', concept: 'SPEI RFC LOC110708B33', reference: 'AUT 661903' },
      { days: 11, pesosOff: -3360, accountId: 'acc-bbva', concept: 'TARJETA LUBRICANTES OCCIDENTE', reference: 'CLAVE RASTREO 2026113017' },
    ],
    'inv-demo-09': [
      { days: 2, pesosOff: 0, accountId: 'acc-bbva', concept: 'SPEI EMPAQUES Y CAJAS DEL SUR', reference: 'REF 0033184' },
      { days: 4, pesosOff: 0, accountId: 'acc-banorte', concept: 'TRANSFERENCIA PROVEEDOR REF 1904', reference: 'AUT 220194' },
      { days: 6, pesosOff: -15, accountId: 'acc-bbva', concept: 'TARJETA EMPAQUES Y CAJAS DEL SUR', reference: 'CLAVE RASTREO 2026112208' },
    ],
    'inv-demo-10': [
      { days: 2, pesosOff: 0, accountId: 'acc-banorte', concept: 'SPEI PAPELERA DEL BAJIO', reference: 'AUT 778421' },
      { days: 8, pesosOff: -140, accountId: 'acc-bbva', concept: 'TARJETA PAPELERA DEL BAJIO', reference: 'REF 0015602' },
    ],
    'inv-demo-16': [
      { days: 1, pesosOff: 0, accountId: 'acc-bbva', concept: 'DEPOSITO CLIENTE REF 8821', reference: 'CLAVE RASTREO 2026111409' },
      { days: 5, pesosOff: -15, accountId: 'acc-banorte', concept: 'DEPOSITO SPEI DISTRIBUCIONES NORTE', reference: 'REF 0088216' },
    ],
    'inv-demo-17': [
      { days: 2, pesosOff: 0, accountId: 'acc-banorte', concept: 'TRANSFERENCIA CLIENTE REF 2208', reference: 'AUT 330517' },
    ],
    'inv-demo-18': [
      { days: 2, pesosOff: 0, accountId: 'acc-bbva', concept: 'DEPOSITO SPEI ABARROTES EL PORTAL', reference: 'REF 0044190' },
      { days: 1, pesosOff: 0, accountId: 'acc-banorte', concept: 'TRANSFERENCIA CLIENTE REF 4419', reference: 'CLAVE RASTREO 2026111002' },
      { days: 4, pesosOff: -15, accountId: 'acc-bbva', concept: 'SPEI ABARROTES EL PORTAL', reference: 'AUT 918334' },
      { days: 10, pesosOff: -895, accountId: 'acc-banorte', concept: 'TARJETA ABARROTES EL PORTAL', reference: 'REF 0027751' },
    ],
  }
  for (const id of Object.keys(alternatives)) {
    const entry = invoices.find((item) => item.id === id)
    const party = entry && [...SUPPLIERS, ...CUSTOMERS].find((item) => item.name === entry.name)
    const rows = alternatives[id]
    if (!entry || !party || !rows?.length) throw new Error(`Candidates for ${id}`)
    const received = entry.direction === 'recibida'
    rows.forEach((row, index) => {
      const pesos = entry.total / 100 + row.pesosOff
      movements.push({
        id: `mov-demo-${id}-alt-${index + 1}`,
        date: addDays(entry.issueDate, row.days),
        concept: row.concept,
        accountId: row.accountId,
        cargo: received ? cents(pesos) : 0,
        abono: received ? 0 : cents(pesos),
        category: received ? party.category : 'cobros de clientes',
        reconciliation: 'sin_coincidencia',
        suggestionIds: [],
        reference: row.reference,
        origin: 'seed',
      })
    })
  }

  const tiendas = CUSTOMERS.find((item) => item.name === 'Tiendas del Centro')
  const rosa = CUSTOMERS.find((item) => item.name === 'Cremería La Rosa')
  if (!tiendas || !rosa) throw new Error('Split demo parties')
  add(invoice({
    id: 'inv-partes-20',
    direction: 'emitida',
    folio: 'D-521',
    uuid: nextUuid(),
    rfc: tiendas.rfc,
    name: tiendas.name,
    issueDate: '2026-11-02',
    total: cents(20000),
    metodo: 'PUE',
    usoCfdi: 'G01',
    vigencia: 'vigente',
    complemento: 'no_aplica',
    concept: 'Pedido de tienda',
    formaPago: '03',
  }))
  ;[
    { date: '2026-11-03', accountId: 'acc-bbva' as const, reference: 'CLAVE RASTREO 2026110304' },
    { date: '2026-11-06', accountId: 'acc-banorte' as const, reference: 'REF 0052001' },
    { date: '2026-11-10', accountId: 'acc-bbva' as const, reference: 'AUT 774120' },
    { date: '2026-11-12', accountId: 'acc-banorte' as const, reference: 'CLAVE RASTREO 2026111218' },
  ].forEach((row, index) => {
    movements.push({
      id: `mov-partes-20-${index + 1}`,
      date: row.date,
      concept: 'DEPOSITO SPEI TIENDAS DEL CENTRO',
      accountId: row.accountId,
      cargo: 0,
      abono: cents(5000),
      category: 'cobros de clientes',
      reconciliation: 'sin_coincidencia',
      suggestionIds: [],
      reference: row.reference,
      origin: 'seed',
    })
  })
  add(invoice({
    id: 'inv-parcial-12',
    direction: 'emitida',
    folio: 'D-522',
    uuid: nextUuid(),
    rfc: rosa.rfc,
    name: rosa.name,
    issueDate: '2026-11-01',
    total: cents(12000),
    metodo: 'PUE',
    usoCfdi: 'G01',
    vigencia: 'vigente',
    complemento: 'no_aplica',
    concept: 'Pedido de mostrador',
    formaPago: '03',
  }))
  ;[
    { date: '2026-11-04', amount: 3200, accountId: 'acc-bbva' as const, reference: 'REF 0066108' },
    { date: '2026-11-08', amount: 4500, accountId: 'acc-banorte' as const, reference: 'CLAVE RASTREO 2026110815' },
  ].forEach((row, index) => {
    movements.push({
      id: `mov-parcial-12-${index + 1}`,
      date: row.date,
      concept: 'DEPOSITO SPEI CREMERÍA LA ROSA',
      accountId: row.accountId,
      cargo: 0,
      abono: cents(row.amount),
      category: 'cobros de clientes',
      reconciliation: 'sin_coincidencia',
      suggestionIds: [],
      reference: row.reference,
      origin: 'seed',
    })
  })

  recentDays()
  balanceYear()

  for (const entry of invoices) entry.categoryId = demoInvoiceCategory(entry)
  credibleBooks()

  return { invoices, movements, applications, complementos }

  function categoryRoot(id: string | undefined): string | undefined {
    let current = id
    const seen = new Set<string>()
    while (current && !seen.has(current)) {
      seen.add(current)
      const node = DEMO_CATEGORY_NODES.find((item) => item.id === current)
      if (!node?.parentId) return current
      current = node.parentId
    }
    return current
  }

  function credibleBooks() {
    const merchandise = [
      { name: 'Harinera de Atemajac', rfc: 'HAT870505L22', categoryId: 'gas-harinas', concept: 'Harina de trigo' },
      { name: 'Comercializadora Altos', rfc: 'CAL990101A11', categoryId: 'gas-abarrotes-nac', concept: 'Abarrotes de mayoreo' },
    ]
    let turn = 0
    for (const entry of invoices) {
      if (entry.vigencia === 'cancelado' || entry.direction !== 'recibida') continue
      if (entry.id === 'inv-rgen-4') continue
      if (!entry.id.startsWith('inv-rgen-') && !entry.id.startsWith('inv-ruta-c-')) continue
      if (categoryRoot(entry.categoryId) === 'gas-costo') continue
      const party = merchandise[turn % merchandise.length]
      turn += 1
      entry.name = party.name
      entry.rfc = party.rfc
      entry.concept = party.concept
      entry.categoryId = party.categoryId
      entry.usoCfdi = 'G01'
      for (const application of applications) {
        if (application.invoiceId !== entry.id) continue
        const movement = movements.find((item) => item.id === application.movementId)
        if (!movement) continue
        movement.concept = `SPEI ${party.name.toUpperCase()}`
        movement.category = 'mercancía'
      }
    }

    let folio = 100
    const book = (row: {
      direction: 'emitida' | 'recibida'
      name: string
      rfc: string
      categoryId: string
      concept: string
      usoCfdi: 'G01' | 'G03'
      total: number
      issueDate: string
    }) => {
      if (row.total <= 0) return
      folio += 1
      const entry = add(invoice({
        id: `inv-libro-${folio}`,
        direction: row.direction,
        folio: `LB-${folio}`,
        uuid: nextUuid(),
        rfc: row.rfc,
        name: row.name,
        issueDate: row.issueDate,
        total: row.total,
        metodo: 'PUE',
        vigencia: 'vigente',
        complemento: 'no_aplica',
        concept: row.concept,
        usoCfdi: row.usoCfdi,
        formaPago: '03',
      }))
      entry.categoryId = row.categoryId
    }

    const portal = CUSTOMERS.find((item) => item.name === 'Abarrotes El Portal')
    if (!portal) throw new Error('Portal customer missing')
    book({
      direction: 'emitida',
      name: portal.name,
      rfc: portal.rfc,
      categoryId: 'ing-mayoreo-abarrotes',
      concept: 'Pedido de abarrotes',
      usoCfdi: 'G01',
      total: cents(8000),
      issueDate: '2026-01-22',
    })

    const quarterOf = (date: string) => Math.floor((Number(date.slice(5, 7)) - 1) / 3)
    const sumRoot = (root: string) => {
      const totals = [0, 0, 0, 0]
      for (const entry of invoices) {
        if (entry.vigencia !== 'vigente' || !entry.issueDate.startsWith('2026-')) continue
        if (categoryRoot(entry.categoryId) !== root) continue
        totals[quarterOf(entry.issueDate)] += entry.total
      }
      return totals
    }
    const incomeNow = [0, 0, 0, 0]
    const incomeRoots = new Set(['ing-ventas', 'ing-fletes', 'ing-servicios', 'ing-otros'])
    for (const entry of invoices) {
      if (entry.vigencia !== 'vigente' || !entry.issueDate.startsWith('2026-')) continue
      const root = categoryRoot(entry.categoryId)
      const quarter = quarterOf(entry.issueDate)
      if (incomeRoots.has(root ?? '')) incomeNow[quarter] += entry.total
      if (root === 'ing-dev') incomeNow[quarter] -= entry.total
    }

    const rates = [0.757, 0.774, 0.7795, 0.736]
    const cogsTarget = incomeNow.map((value, index) => Math.round(value * rates[index]))
    cogsTarget[1] += cents(150)
    const opTarget = [16000, 18500, 21000, 20250].map((pesos) => cents(pesos))
    const ventaTarget = [19000, 22000, 23925, 28710].map((pesos) => cents(pesos))
    const adminTarget = [11000, 12500, 14000, 13200].map((pesos) => cents(pesos))
    const mantTarget = [11000, 12800, 15000, 17880].map((pesos) => cents(pesos))
    const cogsNow = sumRoot('gas-costo')
    const opNow = sumRoot('gas-operacion')
    const ventaNow = sumRoot('gas-venta')
    const adminNow = sumRoot('gas-admin')
    const mantNow = sumRoot('gas-mantenimiento')

    const weighted = (total: number, weights: number[]) => {
      const safe = Math.max(0, total)
      const sum = weights.reduce((acc, weight) => acc + weight, 0)
      const parts = weights.map((weight) => Math.floor((safe * weight) / sum))
      parts[parts.length - 1] += safe - parts.reduce((acc, part) => acc + part, 0)
      return parts
    }
    const across = (
      quarter: number,
      total: number,
      spec: { direction: 'emitida' | 'recibida'; name: string; rfc: string; categoryId: string; concept: string; usoCfdi: 'G01' | 'G03' },
    ) => {
      if (total <= 0) return
      const base = Math.floor(total / 3)
      const extra = total - base * 3
      const days = ['11', '18', '25']
      for (let index = 0; index < 3; index += 1) {
        const month = quarter * 3 + index + 1
        book({
          ...spec,
          total: base + (index === 2 ? extra : 0),
          issueDate: `2026-${String(month).padStart(2, '0')}-${days[index]}`,
        })
      }
    }

    const harina = { direction: 'recibida' as const, name: 'Harinera de Atemajac', rfc: 'HAT870505L22', categoryId: 'gas-harinas', concept: 'Harina de trigo', usoCfdi: 'G01' as const }
    const altos = { direction: 'recibida' as const, name: 'Comercializadora Altos', rfc: 'CAL990101A11', categoryId: 'gas-abarrotes-nac', concept: 'Abarrotes de mayoreo', usoCfdi: 'G01' as const }
    const bodega = { direction: 'recibida' as const, name: 'Bodegas Industriales GDL', rfc: 'BIG9802141A3', categoryId: 'gas-bodega', concept: 'Renta de bodega', usoCfdi: 'G03' as const }
    const energia = { direction: 'recibida' as const, name: 'Energía de Occidente', rfc: 'EDO0506182B4', categoryId: 'gas-luz', concept: 'Energía eléctrica de bodega', usoCfdi: 'G03' as const }
    const cajas = { direction: 'recibida' as const, name: 'Empaques y Cajas del Sur', rfc: 'ECS060412C77', categoryId: 'gas-empaque', concept: 'Cajas para surtido', usoCfdi: 'G01' as const }
    const honorarios = { direction: 'recibida' as const, name: 'Contaduría Hernández y Asociados', rfc: 'CHA0309113C5', categoryId: 'gas-hon-cont', concept: 'Honorarios contables del mes', usoCfdi: 'G03' as const }
    const software = { direction: 'recibida' as const, name: 'Nube del Bajío', rfc: 'NDB1602044D6', categoryId: 'gas-software', concept: 'Suscripción de software', usoCfdi: 'G03' as const }
    const papeleria = { direction: 'recibida' as const, name: 'Papelería La Moderna', rfc: 'PLM1107255E7', categoryId: 'gas-papeleria', concept: 'Papelería de oficina', usoCfdi: 'G03' as const }
    const taller = { direction: 'recibida' as const, name: 'Taller Mecánico Guadalajara', rfc: 'TMG0903036F8', categoryId: 'gas-montacargas', concept: 'Mantenimiento de montacargas', usoCfdi: 'G03' as const }

    for (let quarter = 0; quarter < 4; quarter += 1) {
      const [harinaGap, altosGap] = weighted(cogsTarget[quarter] - cogsNow[quarter], [1, 1])
      across(quarter, harinaGap, harina)
      across(quarter, altosGap, altos)
      const [rentaGap, luzGap] = weighted(opTarget[quarter] - opNow[quarter], [7, 3])
      across(quarter, rentaGap, bodega)
      across(quarter, luzGap, energia)
      across(quarter, ventaTarget[quarter] - ventaNow[quarter], cajas)
      const [honGap, softGap, papelGap] = weighted(adminTarget[quarter] - adminNow[quarter], [5, 3, 2])
      across(quarter, honGap, honorarios)
      across(quarter, softGap, software)
      across(quarter, papelGap, papeleria)
      across(quarter, mantTarget[quarter] - mantNow[quarter], taller)
    }
  }

  function recentDays() {
    const rows = [
      { date: '2026-12-07', customer: 'Abarrotes El Portal', supplier: 'Harinera de Atemajac', pesos: 4200 },
      { date: '2026-12-08', customer: 'Mini Super La Paz', supplier: 'Comercializadora Altos', pesos: 3150 },
      { date: '2026-12-09', customer: 'Tiendas del Centro', supplier: 'Harinera de Atemajac', pesos: 4875 },
    ]
    rows.forEach((row, index) => {
      const customer = CUSTOMERS.find((item) => item.name === row.customer)
      const supplier = SUPPLIERS.find((item) => item.name === row.supplier)
      if (!customer || !supplier) throw new Error('Recent demo party missing')
      const total = cents(row.pesos)
      const sale = add(invoice({
        id: `inv-hoy-v-${index + 1}`,
        direction: 'emitida',
        folio: `HY-V${index + 1}`,
        uuid: nextUuid(),
        rfc: customer.rfc,
        name: customer.name,
        issueDate: row.date,
        total,
        metodo: 'PUE',
        vigencia: 'vigente',
        complemento: 'no_aplica',
        concept: customer.concept,
      }))
      linkPaid(sale, {
        id: `mov-hoy-v-${index + 1}`,
        date: row.date,
        concept: `DEPOSITO SPEI ${customer.name.toUpperCase()}`,
        accountId: index % 2 === 0 ? 'acc-bbva' : 'acc-banorte',
        cargo: 0,
        abono: total,
        category: 'cobros de clientes',
        reconciliation: 'confirmada',
        suggestionIds: [sale.id],
        reference: `HOY-V-${index + 1}`,
        origin: 'seed',
      })
      const buy = add(invoice({
        id: `inv-hoy-c-${index + 1}`,
        direction: 'recibida',
        folio: `HY-C${index + 1}`,
        uuid: nextUuid(),
        rfc: supplier.rfc,
        name: supplier.name,
        issueDate: row.date,
        total,
        metodo: 'PUE',
        vigencia: 'vigente',
        complemento: 'no_aplica',
        concept: supplier.concept,
      }))
      linkPaid(buy, {
        id: `mov-hoy-c-${index + 1}`,
        date: row.date,
        concept: `SPEI ${supplier.name.toUpperCase()}`,
        accountId: index % 2 === 0 ? 'acc-banorte' : 'acc-bbva',
        cargo: total,
        abono: 0,
        category: supplier.category,
        reconciliation: 'confirmada',
        suggestionIds: [buy.id],
        reference: `HOY-C-${index + 1}`,
        origin: 'seed',
      })
    })
  }

  function balanceYear() {
    const counted = (movement: Movement) => movement.reconciliation !== 'no_requiere' && movement.category !== 'traspasos entre cuentas propias'
    const keys = Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`)
    const expense = new Map(keys.map((key) => [key, 0]))
    const income = new Map(keys.map((key) => [key, 0]))
    for (const movement of movements) {
      if (!counted(movement)) continue
      const key = movement.date.slice(0, 7)
      if (movement.cargo) expense.set(key, (expense.get(key) ?? 0) + movement.cargo)
      if (movement.abono) income.set(key, (income.get(key) ?? 0) + movement.abono)
    }
    const november = expense.get('2026-11') ?? 0
    const expenseTarget = keys.map((_, index) => {
      if (index === 10) return november
      if (index === 11) return Math.round(november * 0.96)
      return Math.round(november / 1.06 ** (10 - index))
    })
    const incomeTarget = expenseTarget.map((value) => Math.round(value * 1.08))
    const sellers = [
      'Harinera de Atemajac',
      'Combustibles del Valle',
      'Fletes del Pacífico',
      'Refacciones Industriales GDL',
      'Lubricantes Occidente',
      'Papelera del Bajío',
      'Comercializadora Altos',
      'Empaques y Cajas del Sur',
    ].map((name) => {
      const party = SUPPLIERS.find((item) => item.name === name)
      if (!party) throw new Error(`Missing supplier ${name}`)
      return party
    })
    keys.forEach((key, index) => {
      const supplier = sellers[index % sellers.length]
      const customer = CUSTOMERS[index % CUSTOMERS.length]
      const expenseGap = expenseTarget[index] - (expense.get(key) ?? 0)
      const incomeGap = incomeTarget[index] - (income.get(key) ?? 0)
      const month = key.slice(5)
      if (expenseGap > 0) {
        const entry = add(invoice({
          id: `inv-ruta-c-${month}`,
          direction: 'recibida',
          folio: `RC-${month}`,
          uuid: nextUuid(),
          rfc: supplier.rfc,
          name: supplier.name,
          issueDate: `${key}-04`,
          total: expenseGap,
          metodo: 'PUE',
          vigencia: 'vigente',
          complemento: 'no_aplica',
          concept: supplier.concept,
        }))
        linkPaid(entry, {
          id: `mov-ruta-c-${month}`,
          date: `${key}-12`,
          concept: `SPEI ${supplier.name.toUpperCase()}`,
          accountId: index % 2 === 0 ? 'acc-bbva' : 'acc-banorte',
          cargo: expenseGap,
          abono: 0,
          category: supplier.category,
          reconciliation: 'confirmada',
          suggestionIds: [entry.id],
          reference: `RUTA-C-${month}`,
          origin: 'seed',
        })
      }
      if (incomeGap > 0) {
        const entry = add(invoice({
          id: `inv-ruta-v-${month}`,
          direction: 'emitida',
          folio: `RV-${month}`,
          uuid: nextUuid(),
          rfc: customer.rfc,
          name: customer.name,
          issueDate: `${key}-06`,
          total: incomeGap,
          metodo: 'PUE',
          vigencia: 'vigente',
          complemento: 'no_aplica',
          concept: customer.concept,
        }))
        linkPaid(entry, {
          id: `mov-ruta-v-${month}`,
          date: `${key}-16`,
          concept: `DEPOSITO SPEI ${customer.name.toUpperCase()}`,
          accountId: index % 2 === 0 ? 'acc-banorte' : 'acc-bbva',
          cargo: 0,
          abono: incomeGap,
          category: 'cobros de clientes',
          reconciliation: 'confirmada',
          suggestionIds: [entry.id],
          reference: `RUTA-V-${month}`,
          origin: 'seed',
        })
      }
    })
  }
}

function assertSeed(data: SeedData) {
  const received = data.invoices.filter((item) => item.direction === 'recibida')
  const issued = data.invoices.filter((item) => item.direction === 'emitida')
  const demos = data.invoices.filter((item) => item.id.startsWith('inv-demo-'))
  if (demos.length !== 20) throw new Error(`Demo invoices ${demos.length}`)
  const routeIn = data.invoices.filter((item) => item.id.startsWith('inv-ruta-c-')).length
  const routeOut = data.invoices.filter((item) => item.id.startsWith('inv-ruta-v-')).length
  const libroIn = data.invoices.filter((item) => item.id.startsWith('inv-libro-') && item.direction === 'recibida').length
  const libroOut = data.invoices.filter((item) => item.id.startsWith('inv-libro-') && item.direction === 'emitida').length
  const hoyIn = data.invoices.filter((item) => item.id.startsWith('inv-hoy-c-')).length
  const hoyOut = data.invoices.filter((item) => item.id.startsWith('inv-hoy-v-')).length
  if (received.length !== 70 + demos.filter((item) => item.direction === 'recibida').length + routeIn + libroIn + hoyIn) {
    throw new Error(`CFDI counts ${received.length}/${issued.length}`)
  }
  const splitIssued = data.invoices.filter((item) => item.id === 'inv-partes-20' || item.id === 'inv-parcial-12')
  if (splitIssued.length !== 2) throw new Error('Split demo invoices')
  const withCategory = data.invoices.filter((item) => item.categoryId)
  if (withCategory.length < 20) throw new Error('Invoice categories')
  const catalogIds = new Set(DEMO_CATEGORY_NODES.map((node) => node.id))
  if (data.invoices.some((item) => item.categoryId && !catalogIds.has(item.categoryId))) throw new Error('Unknown invoice category')
  if (!data.invoices.some((item) => item.categoryId === 'gas-diesel')) throw new Error('Fuel invoices')
  if (!data.invoices.some((item) => item.categoryId === 'ing-mayoreo-abarrotes')) throw new Error('Wholesale invoices')
  if (!data.invoices.some((item) => item.categoryId === 'gas-empaque')) throw new Error('Packaging invoices')
  if (!data.invoices.some((item) => item.categoryId === 'ing-menudeo-mostrador')) throw new Error('Retail invoices')
  if (issued.length !== 30 + demos.filter((item) => item.direction === 'emitida').length + splitIssued.length + routeOut + libroOut + hoyOut) {
    throw new Error(`CFDI counts ${received.length}/${issued.length}`)
  }
  assertChartShape(data)
  const partes = data.invoices.find((item) => item.id === 'inv-partes-20')!
  const partesMoves = unreconciledPartyPayments(partes, data.movements, data.applications)
  if (partes.folio !== 'D-521' || partes.total !== cents(20000) || partesMoves.length !== 4 || partesMoves.some((item) => item.abono !== cents(5000))) {
    throw new Error(`D-521 deposits ${partesMoves.length}`)
  }
  const partesIds = exactPaymentIds(
    [...partesMoves]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({ id: item.id, amount: movementRemaining(item, data.applications) })),
    partes.total,
  )
  if (partesIds.length !== 4) throw new Error('D-521 should suggest four deposits')
  const parcial = data.invoices.find((item) => item.id === 'inv-parcial-12')!
  const parcialMoves = unreconciledPartyPayments(parcial, data.movements, data.applications)
  const parcialIds = exactPaymentIds(
    parcialMoves.map((item) => ({ id: item.id, amount: movementRemaining(item, data.applications) })),
    parcial.total,
  )
  if (parcial.folio !== 'D-522' || parcialMoves.length < 2 || parcialIds.length !== 0) {
    throw new Error(`D-522 deposits ${parcialMoves.length} cover ${parcialIds.length}`)
  }
  const tiendasMoves = partyMovements(partes.rfc, data.movements, data.invoices, data.applications)
  if (!partesMoves.every((item) => tiendasMoves.some((row) => row.id === item.id))) throw new Error('Directory misses D-521 deposits')
  if (!data.invoices.some((item) => item.rfc === partes.rfc && item.folio === 'D-521')) throw new Error('Directory invoice D-521')
  const folios = new Set(data.invoices.map((item) => item.folio))
  const uuids = new Set(data.invoices.map((item) => item.uuid))
  if (folios.size !== data.invoices.length || uuids.size !== data.invoices.length) throw new Error('Duplicated folio or UUID')
  const expectStatus = (id: string, status: ReturnType<typeof listStatus>) => {
    const invoice = data.invoices.find((item) => item.id === id)
    if (!invoice || listStatus(invoice, data.movements, data.applications) !== status) {
      throw new Error(`${id} should be ${status}`)
    }
  }
  expectStatus('inv-demo-01', 'conciliada')
  expectStatus('inv-demo-04', 'conciliada')
  expectStatus('inv-demo-05', 'conciliada')
  expectStatus('inv-demo-07', 'por_confirmar')
  expectStatus('inv-demo-09', 'sin_vincular')
  expectStatus('inv-demo-11', 'sin_complemento')
  expectStatus('inv-demo-12', 'conciliada')
  expectStatus('inv-demo-16', 'por_confirmar')
  expectStatus('inv-demo-18', 'sin_vincular')
  expectStatus('inv-demo-19', 'sin_complemento')
  const openWithOptions = ['inv-demo-07', 'inv-demo-08', 'inv-demo-09', 'inv-demo-10', 'inv-demo-16', 'inv-demo-17', 'inv-demo-18']
  const optionCounts = openWithOptions.map((id) => {
    const invoice = data.invoices.find((item) => item.id === id)!
    const rows = invoiceCandidates(invoice, data.movements, data.invoices, data.applications)
    if (rows.length < 2 || rows.length > 5) throw new Error(`${invoice.folio} options ${rows.length}`)
    if (!rows[0]?.selectable || rows.some((row) => row.reasons.length === 0)) throw new Error(`${invoice.folio} options unmarked`)
    const accounts = new Set(rows.map((row) => row.movement.accountId))
    if (accounts.size < 2) throw new Error(`${invoice.folio} options share a bank`)
    if (rows.some((row) => !row.movement.reference || row.movement.reference.includes('ALT') || row.movement.reference.includes(invoice.folio))) {
      throw new Error(`${invoice.folio} reference`)
    }
    return rows.length
  })
  if (openWithOptions.length < 6 || !optionCounts.some((count) => count >= 4)) throw new Error('Not enough invoices with several movements')
  const withStrips = ['inv-demo-04', 'inv-demo-05', 'inv-demo-06', 'inv-demo-14', 'inv-demo-15']
  for (const id of withStrips) {
    const docs = data.complementos.filter((item) => item.invoiceId === id)
    const pays = data.applications.filter((item) => item.invoiceId === id)
    if (docs.length < 1 || docs.length > 3 || pays.length < 1 || pays.length > 3) throw new Error(`${id} strips`)
    const invoice = data.invoices.find((item) => item.id === id)!
    if (docs.reduce((sum, item) => sum + item.amount, 0) !== invoice.total) throw new Error(`${id} strip total`)
    if (pays.reduce((sum, item) => sum + item.amount, 0) !== invoice.total) throw new Error(`${id} pay total`)
  }
  if (data.complementos.some((item) => item.invoiceId === 'inv-demo-11' || item.invoiceId === 'inv-demo-19')) {
    throw new Error('Paid PPD without complemento should not have a document')
  }
  if (data.complementos.some((item) => data.invoices.some((invoice) => invoice.id === item.id))) {
    throw new Error('A complemento was counted as a CFDI')
  }
  if (supplierDebt('Empaques de Occidente', data.invoices, data.applications) !== cents(18560)) {
    throw new Error('Empaques debt is not $18,560')
  }
  const empaquesOpen = data.invoices.filter(
    (item) => item.name === 'Empaques de Occidente' && item.vigencia === 'vigente' && pendingBalance(item, data.applications) > 0,
  )
  if (empaquesOpen.map((item) => item.folio).sort().join() !== 'A-184,A-191') throw new Error('Unexpected Empaques balances')
  const sierraOpen = data.invoices.filter(
    (item) => item.name === 'Transportes Sierra Madre' && item.vigencia === 'vigente' && pendingBalance(item, data.applications) > 0,
  )
  if (sierraOpen.length !== 2 || sierraOpen.some((item) => item.total !== cents(7250))) throw new Error('Sierra choice is not ready')
  const papelera = data.invoices.find((item) => item.id === 'inv-p220')!
  if (pendingBalance(papelera, data.applications) !== cents(12000) || paymentStatus(papelera, data.applications) !== 'parcial') {
    throw new Error('Partial payment case is wrong')
  }
  const r055 = data.invoices.find((item) => item.id === 'inv-r055')!
  if (paymentStatus(r055, data.applications) !== 'pagada' || r055.complemento !== 'pendiente') throw new Error('R-055 complemento case is wrong')
  const a184 = data.invoices.find((item) => item.id === 'inv-a184')!
  const a191 = data.invoices.find((item) => item.id === 'inv-a191')!
  if (a184.complemento !== 'recibido' || !data.complementos.some((item) => item.invoiceId === 'inv-a184')) throw new Error('A-184 complemento missing')
  if (a191.complemento !== 'pendiente' || data.complementos.some((item) => item.invoiceId === 'inv-a191')) throw new Error('A-191 should not have a complemento')
  if (paymentStatus(a184, data.applications) !== 'sin_pago' || paymentStatus(a191, data.applications) !== 'sin_pago') {
    throw new Error('Empaques invoices should be unapplied')
  }
  const items = attentionItems(data)
  const titles = items.map((item) => item.title)
  if (!titles.includes('Empaques de Occidente · $18,560')) throw new Error(titles.join(' | '))
  if (!titles.includes('Transportes Sierra Madre · $7,250')) throw new Error(titles.join(' | '))
  if (!titles.includes('Falta el complemento de R-055')) throw new Error(titles.join(' | '))
  const demoReview = data.movements.filter((item) => item.id.startsWith('mov-demo-') && item.reconciliation === 'por_revisar')
  const demoComplement = demos.filter(
    (item) => item.direction === 'recibida' && item.complemento === 'pendiente' && paymentStatus(item, data.applications) === 'pagada',
  )
  if (items.length !== 3 + demoReview.length + demoComplement.length) {
    throw new Error(`Attention ${items.length}: ${titles.join(' | ')}`)
  }
  const unbilled = paymentsWithoutInvoice(data.movements, data.applications)
  const unbilledTotal = unbilled.reduce((sum, movement) => sum + movement.cargo, 0)
  const demoCargos = data.movements.filter((item) => item.id.startsWith('mov-demo-') && item.cargo > 0 && !data.applications.some((app) => app.movementId === item.id))
  const demoCargo = demoCargos.reduce((sum, item) => sum + item.cargo, 0)
  if (unbilled.length !== 5 + demoCargos.length || unbilledTotal !== cents(48580) + demoCargo) {
    throw new Error(`Unbilled ${unbilled.length} ${unbilledTotal}`)
  }
  const empaques = data.movements.find((item) => item.id === 'mov-empaques')!
  const sierra = data.movements.find((item) => item.id === 'mov-sierra')!
  if (isChoiceCase(empaques, data.invoices, data.applications) || !isChoiceCase(sierra, data.invoices, data.applications)) {
    throw new Error('Choice detection is wrong')
  }
  if (reconcileQuestion(empaques, data.invoices, data.applications) !== '¿Este pago cubre estas dos facturas?') {
    throw new Error('Primary question changed')
  }
  for (const movement of data.movements) {
    for (const id of movement.suggestionIds) {
      const suggested = data.invoices.find((item) => item.id === id)
      if (!suggested || suggested.vigencia === 'cancelado') throw new Error(`Canceled suggestion ${id}`)
    }
  }
  if (invoiceReconciliation(data.invoices.find((item) => item.id === 'inv-a102')!, data.movements, data.applications) !== 'sin_coincidencia') {
    throw new Error('Canceled invoice looks reconcilable')
  }
  const cancelled = data.invoices.filter((item) => item.vigencia === 'cancelado')
  if (cancelled.length < 3 || cancelled.length > 4) throw new Error(`Cancelled ${cancelled.map((item) => item.folio).join(',')}`)
  if (!cancelled.some((item) => item.folio === 'E-090' && item.direction === 'emitida')) throw new Error('E-090 should stay cancelled')
  if (!cancelled.some((item) => item.direction === 'recibida')) throw new Error('Need a cancelled received invoice')
  if (cancelled.some((item) => !item.cancelDate || !item.cancelMotivo)) throw new Error('Cancelled invoice missing SAT motive')
  if (cancelled.some((item) => listStatus(item, data.movements, data.applications) !== 'cancelada')) throw new Error('Cancelled status')
  if (cancelled.some((item) => pendingBalance(item, data.applications) !== 0)) throw new Error('Cancelled invoice still pending')
  const sample = [
    { date: '2026-11-10', concept: 'SPEI FLETES DEL PACIFICO', accountId: 'acc-bbva', cargo: cents(6480), abono: 0, id: 'x', origin: 'ejemplo' as const },
    { date: '2026-11-09', concept: 'COMPRA GASOLINA PEMEX GDL', accountId: 'acc-bbva', cargo: cents(1860.5), abono: 0, id: 'x', origin: 'ejemplo' as const },
    { date: '2026-11-08', concept: 'SPEI HARINERA DE ATEMAJAC', accountId: 'acc-banorte', cargo: cents(15430), abono: 0, id: 'x', origin: 'ejemplo' as const },
    { date: '2026-11-07', concept: 'COMISION SPEI', accountId: 'acc-bbva', cargo: cents(145), abono: 0, id: 'x', origin: 'ejemplo' as const },
    { date: '2026-11-06', concept: 'DEPOSITO MINI SUPER LA PAZ', accountId: 'acc-bbva', cargo: 0, abono: cents(9800), id: 'x', origin: 'ejemplo' as const },
    { date: '2026-11-04', concept: 'PAGO PROVEEDOR COMERCIALIZADORA ALTOS', accountId: 'acc-banorte', cargo: cents(4320), abono: 0, id: 'x', origin: 'ejemplo' as const },
  ]
  const suggested = sample.map((row) => suggestMovement(row, data.invoices, data.applications))
  const foliosOf = (movement: Movement) => movement.suggestionIds.map((id) => data.invoices.find((item) => item.id === id)?.folio).join(',')
  if (foliosOf(suggested[0]) !== 'F-310') throw new Error(`Fletes match ${foliosOf(suggested[0])}`)
  if (suggested[1].category !== 'combustible' || suggested[1].suggestionIds.length !== 0) throw new Error('Fuel preview match')
  if (foliosOf(suggested[2]) !== 'H-118') throw new Error(`Harinera match ${foliosOf(suggested[2])}`)
  if (suggested[3].reconciliation !== 'no_requiere') throw new Error('Commission should not need an invoice')
  if (foliosOf(suggested[4]) !== 'E-221') throw new Error(`Collection match ${foliosOf(suggested[4])}`)
  if (suggested[5].suggestionIds.length !== 0) throw new Error('Altos should stay unmatched')
  const fletes = SUPPLIERS.find((party) => party.name === 'Fletes del Pacífico')
  if (
    !fletes ||
    fletes.rfc !== '2437328834' ||
    fletes.razonSocial !== 'Transportes Marítimos SA de CV' ||
    fletes.nombreComercial !== 'Transportes Pacífico' ||
    fletes.subnombre !== 'Transportes Vallarta'
  ) {
    throw new Error('Fletes identity changed')
  }
  if (SUPPLIERS.some((party) => party.name !== 'Fletes del Pacífico' && (party.rfc.length < 12 || party.rfc.length > 13))) {
    throw new Error('Supplier RFC length')
  }
  if (findParty('Transportes Vallarta')?.name !== 'Fletes del Pacífico') throw new Error('Subnombre search missed Vallarta')
  if (findParty('Transportes Sierra Madre')?.name !== 'Transportes Sierra Madre') throw new Error('Sierra search collided')
  const f310 = data.invoices.find((item) => item.id === 'inv-f310')!
  if (f310.rfc !== '2437328834' || f310.formaPago !== '03' || f310.usoCfdi !== 'G03') throw new Error('F-310 fiscal fields')
  if (invoiceFlow(f310, data.applications).complete) throw new Error('Unpaid PUE should not be complete')
  const r055flow = invoiceFlow(data.invoices.find((item) => item.id === 'inv-r055')!, data.applications)
  if (r055flow.complete || !r055flow.steps.some((step) => step.review)) throw new Error('R-055 must stay incomplete')
  const paidTransfer = data.invoices.find(
    (item) =>
      item.metodo === 'PUE' &&
      item.formaPago === '03' &&
      item.vigencia === 'vigente' &&
      paymentStatus(item, data.applications) === 'pagada',
  )
  if (!paidTransfer || !invoiceFlow(paidTransfer, data.applications).complete) throw new Error('Paid PUE transfer should be complete')
  if (paidTransfer.complemento !== 'no_aplica') throw new Error('PUE transfer should not require a complemento')
  const order = guidedOrder(data.invoices, data.applications)
  if (order.includes('inv-a184') || order.includes('inv-a191') || order.includes('inv-t088') || order.includes('inv-t091')) {
    throw new Error('The manual choice invoices were auto-matched')
  }
  const looseInvoices = invoicesWithoutRelation(data.invoices, data.applications)
  const looseMovements = movementsWithoutRelation(data.movements, data.applications)
  if (!looseInvoices.some((item) => item.id === 'inv-a184') || !looseMovements.some((item) => item.id === 'mov-empaques')) {
    throw new Error('Empaques should stay available for manual matching')
  }
  if (looseInvoices.length < 3 || looseMovements.length < 3) throw new Error('The guided demo needs several unmatched rows')
}

function assertChartShape(data: SeedData) {
  const counted = (movement: Movement) => movement.reconciliation !== 'no_requiere' && movement.category !== 'traspasos entre cuentas propias'
  const keys = Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`)
  const expense = new Map(keys.map((key) => [key, 0]))
  const income = new Map(keys.map((key) => [key, 0]))
  for (const movement of data.movements) {
    if (!counted(movement) || !movement.date.startsWith('2026-')) continue
    const key = movement.date.slice(0, 7)
    if (movement.cargo) expense.set(key, (expense.get(key) ?? 0) + movement.cargo)
    if (movement.abono) income.set(key, (income.get(key) ?? 0) + movement.abono)
  }
  const within = (current: number, previous: number) => previous > 0 && (current - previous) / previous >= -0.15 && (current - previous) / previous <= 0.2
  for (let index = 1; index < keys.length; index += 1) {
    const prev = keys[index - 1]
    const key = keys[index]
    if (!within(expense.get(key) ?? 0, expense.get(prev) ?? 0) || !within(income.get(key) ?? 0, income.get(prev) ?? 0)) {
      throw new Error(`Mes ${key}: ingresos ${income.get(key)} gastos ${expense.get(key)} · anterior ${income.get(prev)} / ${expense.get(prev)}`)
    }
  }
  let inSum = 0
  let outSum = 0
  for (const key of keys.slice(6)) {
    inSum += income.get(key) ?? 0
    outSum += expense.get(key) ?? 0
  }
  if (inSum < outSum * 0.95 || inSum > outSum * 1.2) throw new Error(`Ingresos ${inSum} frente a gastos ${outSum}`)
}

export const SEED = build()
assertSeed(SEED)
