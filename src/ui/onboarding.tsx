import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { COMPANY, SAMPLE_CSV_NAME, SAMPLE_CSV_PATH } from '../catalog'
import { draftsToMovements, parseCsv, toPreviewRows } from '../csv'
import { fingerprint, paymentsWithoutInvoice } from '../domain'
import { money } from '../format'
import { EMPTY_PROFILE, useStore } from '../store'
import { Landing } from './landing'

const DEMO_COMPANY = {
  rfc: COMPANY.rfc,
  razon: COMPANY.name,
  comercial: COMPANY.name,
  tipo: 'moral' as const,
  web: 'www.distribuidoralacentral.mx',
  companyEmail: 'hola@distribuidoralacentral.mx',
  companyPhone: '33 3614 2200',
}

export function onboardingQuery(): boolean {
  return new URLSearchParams(window.location.search).get('onboarding') === '1'
}

const OSCAR = {
  name: 'Óscar',
  email: 'oscar@distribuidoralacentral.mx',
  phone: '33 1555 0140',
  password: 'Central2026',
  ciec: 'CiecDemo2026',
}

type Stage = 'gate' | 'account' | 'company' | 'sat' | 'bank' | 'summary'

function useTyper() {
  const timers = useRef<number[]>([])
  useEffect(() => {
    return () => timers.current.forEach((id) => window.clearTimeout(id))
  }, [])
  return (fields: { write: (value: string) => void; value: string }[]) => {
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
    fields.forEach((field) => field.write(''))
    let delay = 80
    fields.forEach((field) => {
      for (let index = 1; index <= field.value.length; index += 1) {
        const next = field.value.slice(0, index)
        delay += 32
        timers.current.push(window.setTimeout(() => field.write(next), delay))
      }
      delay += 220
    })
  }
}

function useContinueOnEnter(action: () => void, enabled = true) {
  const actionRef = useRef(action)
  actionRef.current = action
  useEffect(() => {
    if (!enabled) return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest('textarea, button, a, select, input')) return
      event.preventDefault()
      actionRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}

function cleanRfc(value: string) {
  return value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '').slice(0, 13)
}

function personaFromRfc(rfc: string): '' | 'fisica' | 'moral' {
  if (rfc.length === 12) return 'moral'
  if (rfc.length === 13) return 'fisica'
  return ''
}

function rfcValid(rfc: string) {
  if (rfc.length === 12) return /^[A-ZÑ&]{3}\d{6}[A-Z0-9]{3}$/.test(rfc)
  if (rfc.length === 13) return /^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/.test(rfc)
  return false
}

function emailValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

function phoneValid(value: string) {
  return value.replace(/\D/g, '').length >= 10
}

function clearOnboardingQuery() {
  if (!onboardingQuery()) return
  const url = new URL(window.location.href)
  url.searchParams.delete('onboarding')
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.replaceState(null, '', next || '/')
}

export function Onboarding() {
  const { state } = useStore()
  const stored = state.onboarding.step
  const forced = onboardingQuery()
  const step: Stage = forced || stored === 'done' ? 'gate' : stored
  const [door, setDoor] = useState<'login' | 'signup' | null>(null)
  if (!forced && stored === 'gate' && !door) return <Landing onEnter={setDoor} />
  if (step === 'gate' || step === 'account') return <Account initial={door === 'login' ? 'login' : 'signup'} />
  return <Flow step={step} />
}

const FLOW_STEPS = [
  { id: 'account', label: 'Cuenta' },
  { id: 'company', label: 'Tu empresa' },
  { id: 'sat', label: 'SAT' },
  { id: 'bank', label: 'Bancos' },
  { id: 'summary', label: 'Listo' },
] as const

function Flow({ step }: { step: Exclude<Stage, 'gate' | 'account'> }) {
  const n = step === 'company' ? 2 : step === 'sat' ? 3 : step === 'bank' ? 4 : 5
  const current = FLOW_STEPS.findIndex((item) => item.id === step)
  return (
    <div className="sky">
      <aside className="sky-side">
        <div className="sky-art" aria-hidden="true">
          <svg className="sky-scene" viewBox="0 0 600 900" preserveAspectRatio="xMidYMid slice">
            <defs>
              <radialGradient id="panelGlass" cx="38%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="42%" stopColor="#c5dff6" stopOpacity="0.62" />
                <stop offset="100%" stopColor="#c5dff6" stopOpacity="0.05" />
              </radialGradient>
              <linearGradient id="panelCurve" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#e7f3fc" />
                <stop offset="100%" stopColor="#d4e7f6" />
              </linearGradient>
            </defs>
            <path className="curve" d="M-40 760C80 680 180 820 340 750s200-40 280 16v180H-40Z" fill="url(#panelCurve)" />
            <path className="ring" d="M-40 742C90 660 190 800 350 730s190-30 270 20" />
            <circle className="glass" cx="400" cy="460" r="132" fill="url(#panelGlass)" />
            <circle className="ring" cx="400" cy="460" r="158" />
            <circle className="ring far" cx="400" cy="460" r="184" />
            <path className="shine" d="M300 410a132 132 0 0 1 150-18" />
          </svg>
        </div>
        <p className="sky-brand">Serbell</p>
        <ol className="sky-steps" aria-label="Progreso">
          {FLOW_STEPS.map((item, index) => {
            const place = index < current ? 'done' : index === current ? 'on' : 'wait'
            return (
              <li key={item.id} className={place}>
                <span className="mark" aria-hidden="true">
                  {place === 'done' ? '✓' : ''}
                </span>
                {item.label}
              </li>
            )
          })}
        </ol>
        <ul className="sky-chips">
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 3h7l4 4v14H7z" />
              <path d="M14 3v4h4M9 12h6M9 16h6" />
            </svg>
            100 CFDIs
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 10 12 5l8 5" />
              <path d="M6 10v7M10 10v7M14 10v7M18 10v7M4 17h16" />
            </svg>
            Bancos conectados
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="8" />
              <path d="M8.5 12.2 11 14.5 15.5 9.5" />
            </svg>
            Conciliado
            <i className="live" />
          </li>
        </ul>
      </aside>
      <section className="sky-main">
        <div className="sky-sheet" key={step}>
          <p className="sky-kicker">Paso {n} de 5</p>
          {step === 'company' && <Company />}
          {step === 'sat' && <Sat />}
          {step === 'bank' && <Bank />}
          {step === 'summary' && <Summary />}
        </div>
      </section>
    </div>
  )
}

type Job = { title: string; state: string; detail: string }

function WorkList({ jobs, beat, testId }: { jobs: Job[]; beat: number; testId: string }) {
  return (
    <ol className="work" data-testid={testId}>
      {jobs.map((job, index) => {
        const place = index + 1 < beat ? 'done' : index + 1 === beat ? 'active' : 'wait'
        return (
          <li key={job.title} className={place}>
            <span className="mark" aria-hidden="true">
              {place === 'done' ? '✓' : place === 'active' ? <i /> : ''}
            </span>
            <div>
              <strong>{job.title}</strong>
              <em>{place === 'done' ? 'Listo' : place === 'active' ? job.state : 'En espera'}</em>
              {place !== 'wait' && <p>{job.detail}</p>}
              {place === 'active' && (
                <span className="bar">
                  <i />
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function FillButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn fill-user" data-testid="fill-as-user" onClick={onClick}>
      Rellenar como el usuario
    </button>
  )
}

function Panel({ title, lede, skip, children }: { title: string; lede?: string; skip?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="board-head">
        <h1>{title}</h1>
        {skip}
      </div>
      {lede && <p className="lede">{lede}</p>}
      {children}
    </>
  )
}

function Account({ initial }: { initial: 'login' | 'signup' }) {
  const { state, patchOnboarding } = useStore()
  const [email, setEmail] = useState(state.onboarding.profile.email)
  const [mode, setMode] = useState(initial)
  const type = useTyper()
  const login = mode === 'login'

  function continueAccount() {
    clearOnboardingQuery()
    if (login) {
      patchOnboarding({ step: 'done', profile: { email: email.trim() } })
      return
    }
    patchOnboarding({ step: 'company', profile: { email: email.trim() } })
  }

  return (
    <div className="entry">
      <div className="entry-bg" aria-hidden="true">
        <svg className="entry-scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id="entryGlass" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="42%" stopColor="#c5dff6" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#c5dff6" stopOpacity="0.05" />
            </radialGradient>
            <linearGradient id="entryCurve" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e7f3fc" />
              <stop offset="100%" stopColor="#d4e7f6" />
            </linearGradient>
          </defs>
          <path className="curve" d="M-60 790C220 680 420 860 720 750s340-80 500 10 240 30 340 10v180H-60Z" fill="url(#entryCurve)" />
          <path className="ring" d="M-60 770C240 660 460 840 760 730s360-70 520 20 200 40 280 16" />
          <circle className="glass" cx="1080" cy="420" r="210" fill="url(#entryGlass)" />
          <circle className="ring" cx="1080" cy="420" r="248" />
          <circle className="ring far" cx="1080" cy="420" r="286" />
          <path className="shine" d="M910 330a210 210 0 0 1 240-16" />
        </svg>
      </div>
      <div className="entry-layout">
        <h2>
          Conciliación de
          <br />
          facturas y pagos,
          <br />
          sin esfuerzo.
        </h2>
        <div className="entry-card">
          <svg className="entry-mark" viewBox="0 0 64 28" aria-hidden="true">
            <path d="M32 14c0-6-5.2-10-11.5-10S8 8 8 14s5.2 10 12.5 10S32 20 32 14zm0 0c0 6 5.2 10 11.5 10S56 20 56 14 50.8 4 43.5 4 32 8 32 14z" />
          </svg>
          <h1>{login ? 'Bienvenido de nuevo' : 'Crea tu cuenta en Serbell'}</h1>
          <p>{login ? 'Entra con el correo de tu cuenta.' : 'Empieza a conciliar en minutos.'}</p>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              continueAccount()
            }}
          >
            <label className="entry-mail">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M3 7l9 7 9-7" />
              </svg>
              <input
                type="email"
                value={email}
                autoComplete="email"
                placeholder="Correo electrónico"
                aria-label="Correo electrónico"
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <button type="submit" className="entry-go" data-testid="account-next">
              Continuar
            </button>
          </form>
          <p className="entry-switch">
            {login ? '¿No tienes cuenta? ' : '¿Ya tienes cuenta? '}
            <button type="button" data-testid="gate-login" onClick={() => setMode(login ? 'signup' : 'login')}>
              {login ? 'Crea una' : 'Inicia sesión'}
            </button>
          </p>
          <button
            type="button"
            className="fill-user"
            data-testid="fill-as-user"
            onClick={() => type([{ write: setEmail, value: OSCAR.email }])}
          >
            Rellenar como el usuario
          </button>
        </div>
      </div>
    </div>
  )
}

function Company() {
  const { state, patchOnboarding } = useStore()
  const saved = state.onboarding.profile
  const [rfc, setRfc] = useState(cleanRfc(saved.rfc))
  const [razon, setRazon] = useState(saved.razon)
  const [comercial, setComercial] = useState(saved.comercial)
  const [web, setWeb] = useState(saved.web)
  const [email, setEmail] = useState(saved.companyEmail)
  const [phone, setPhone] = useState(saved.companyPhone)
  const [manual, setManual] = useState<'' | 'fisica' | 'moral' | null>(null)
  const type = useTyper()
  const detected = personaFromRfc(rfc)
  const tipo = manual ?? detected
  const rfcReady = rfcValid(rfc)
  const [openKnown, setOpenKnown] = useState(false)
  const [openContact, setOpenContact] = useState(false)

  useEffect(() => {
    setManual(null)
  }, [detected])

  function fillCompany() {
    type([
      { write: (value) => setRfc(cleanRfc(value)), value: DEMO_COMPANY.rfc },
      { write: setRazon, value: DEMO_COMPANY.razon },
      { write: setComercial, value: DEMO_COMPANY.comercial },
      { write: setWeb, value: DEMO_COMPANY.web },
      { write: setEmail, value: DEMO_COMPANY.companyEmail },
      { write: setPhone, value: DEMO_COMPANY.companyPhone },
    ])
  }

  function continueCompany() {
    patchOnboarding({
      step: 'sat',
      profile: {
        rfc: rfc.trim(),
        razon: razon.trim(),
        comercial: comercial.trim(),
        tipo,
        web: web.trim(),
        companyEmail: email.trim(),
        companyPhone: phone.trim(),
      },
    })
  }

  useContinueOnEnter(continueCompany)

  return (
    <form
      className="sky-form"
      onSubmit={(event) => {
        event.preventDefault()
        continueCompany()
      }}
    >
      <h1>Cuéntanos de tu empresa</h1>
      <p className="lede">Con tu RFC armamos lo demás.</p>
      <section className="identity">
        <h2>Identidad fiscal</h2>
        <label className="cream-field">
          <span>RFC</span>
          <input
            value={rfc}
            autoComplete="off"
            spellCheck={false}
            aria-label="RFC"
            onChange={(event) => setRfc(cleanRfc(event.target.value))}
          />
          {rfcReady && (
            <i className="tick" aria-label="RFC correcto">
              ✓
            </i>
          )}
        </label>
        {rfc.length >= 12 && !rfcReady && <p className="field-hint">Revisa el formato del RFC.</p>}
        <label className="cream-field">
          <span>Razón social</span>
          <input value={razon} aria-label="Razón social" onChange={(event) => setRazon(event.target.value)} />
        </label>
        <div className="segment" role="group" aria-label="Tipo de persona">
          <button type="button" className={tipo === 'moral' ? 'on' : ''} onClick={() => setManual('moral')}>
            Persona moral
          </button>
          <button type="button" className={tipo === 'fisica' ? 'on' : ''} onClick={() => setManual('fisica')}>
            Persona física
          </button>
        </div>
      </section>
      <section className={openKnown ? 'fold open' : 'fold'}>
        <button type="button" className="fold-hit" aria-expanded={openKnown} onClick={() => setOpenKnown((value) => !value)}>
          <span>
            <strong>Cómo te conocen</strong>
            <em>Nombre comercial y página web</em>
          </span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
        {openKnown && (
          <div className="fold-body">
            <label className="cream-field">
              <span>Nombre comercial</span>
              <input value={comercial} aria-label="Nombre comercial" onChange={(event) => setComercial(event.target.value)} />
            </label>
            <label className="cream-field">
              <span>Página web (opcional)</span>
              <input value={web} aria-label="Página web (opcional)" onChange={(event) => setWeb(event.target.value)} />
            </label>
          </div>
        )}
      </section>
      <section className={openContact ? 'fold open' : 'fold'}>
        <button type="button" className="fold-hit" aria-expanded={openContact} onClick={() => setOpenContact((value) => !value)}>
          <span>
            <strong>Contacto</strong>
            <em>Correo y teléfono</em>
          </span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
        {openContact && (
          <div className="fold-body">
            <label className="cream-field">
              <span>Correo</span>
              <input type="email" value={email} aria-label="Correo" onChange={(event) => setEmail(event.target.value)} />
            </label>
            {email.length > 0 && !emailValid(email) && <p className="field-hint">Revisa el correo.</p>}
            <label className="cream-field">
              <span>Teléfono</span>
              <input value={phone} aria-label="Teléfono" onChange={(event) => setPhone(event.target.value)} />
            </label>
            {phone.length > 0 && !phoneValid(phone) && <p className="field-hint">Faltan dígitos.</p>}
          </div>
        )}
      </section>
      <button type="submit" className="btn primary" data-testid="company-next">
        Continuar
      </button>
      <button type="button" className="btn quiet later" data-testid="skip-company" onClick={() => patchOnboarding({ step: 'sat' })}>
        Lo agrego después
      </button>
      <FillButton onClick={fillCompany} />
    </form>
  )
}

function Sat() {
  const { state, patchOnboarding } = useStore()
  const [rfc, setRfc] = useState(state.onboarding.profile.rfc)
  const [password, setPassword] = useState('')
  const [running, setRunning] = useState(false)
  const [beat, setBeat] = useState(0)
  const [hint, setHint] = useState('')
  const type = useTyper()
  const stop = useRef(false)
  const received = state.invoices.filter((invoice) => invoice.direction === 'recibida').length
  const issued = state.invoices.filter((invoice) => invoice.direction === 'emitida').length
  const jobs: Job[] = [
    { title: 'Conectar', state: 'conectando', detail: 'Entrando al SAT con el RFC. Simulación: la CIEC no se envía.' },
    { title: 'Bajar facturas', state: 'descargando', detail: `100 CFDIs · ${received} recibidas · ${issued} emitidas` },
    { title: 'Verificar', state: 'verificando', detail: 'Vigencias, complementos y lo que todavía no cierra.' },
    {
      title: 'Analizar',
      state: 'analizando',
      detail: 'Empaques de Occidente · $18,560 puede cubrir A-184 y A-191. Falta el complemento de A-191.',
    },
  ]

  useEffect(() => {
    if (!running || stop.current) return
    if (beat > jobs.length) {
      const timer = window.setTimeout(() => {
        if (stop.current) return
        patchOnboarding({ step: 'bank', sat: 'connected' })
      }, 700)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => setBeat((current) => current + 1), 1100)
    return () => window.clearTimeout(timer)
  }, [running, beat, jobs.length, patchOnboarding])

  function start() {
    if (!rfc.trim() || !password) {
      setHint('Escribe el RFC y la contraseña CIEC para simular la consulta. También puedes saltar.')
      return
    }
    setHint('')
    setBeat(1)
    setRunning(true)
  }

  useContinueOnEnter(start, !running)

  return (
    <Panel
      title="Hola, bienvenido. Conectemos el SAT."
      lede="Esto es una simulación. La contraseña no se envía al SAT."
      skip={
        <button
          type="button"
          className="btn quiet"
          data-testid="skip-sat"
          onClick={() => {
            stop.current = true
            patchOnboarding({ step: 'bank', sat: 'skipped' })
          }}
        >
          Saltar
        </button>
      }
    >
      {!running ? (
        <form
          className="pill-form"
          onSubmit={(event) => {
            event.preventDefault()
            start()
          }}
        >
          <label className="field">
            RFC
            <input value={rfc} onChange={(event) => setRfc(event.target.value)} />
          </label>
          <label className="field">
            Contraseña CIEC
            <input type="password" value={password} autoComplete="off" onChange={(event) => setPassword(event.target.value)} />
          </label>
          {hint && <p className="field-error">{hint}</p>}
          <FillButton
            onClick={() =>
              type([
                { write: setRfc, value: state.onboarding.profile.rfc || DEMO_COMPANY.rfc },
                { write: setPassword, value: OSCAR.ciec },
              ])
            }
          />
          <button type="submit" className="btn primary" data-testid="sat-next">
            Continuar
          </button>
        </form>
      ) : (
        <WorkList jobs={jobs} beat={beat} testId="sat-run" />
      )}
    </Panel>
  )
}

function Bank() {
  const { state, patchOnboarding, importMovements } = useStore()
  const [running, setRunning] = useState(false)
  const [beat, setBeat] = useState(0)
  const [jobs, setJobs] = useState<Job[]>([])
  const [error, setError] = useState('')
  const pending = useRef<ReturnType<typeof draftsToMovements>>([])
  const outcome = useRef({ origin: 'ejemplo' as 'ejemplo' | 'csv', fileName: '', added: 0 })
  const finished = useRef(false)

  useEffect(() => {
    if (!running || finished.current) return
    if (beat > jobs.length) {
      const timer = window.setTimeout(() => {
        if (finished.current) return
        finished.current = true
        importMovements(pending.current)
        patchOnboarding({
          step: 'summary',
          bank: outcome.current.origin === 'ejemplo' ? 'example' : 'file',
          bankFile: outcome.current.fileName,
          bankAdded: outcome.current.added,
        })
      }, 700)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => setBeat((current) => current + 1), 1100)
    return () => window.clearTimeout(timer)
  }, [running, beat, jobs.length, importMovements, patchOnboarding])

  function skip() {
    finished.current = true
    patchOnboarding({ step: 'summary', bank: 'skipped', bankFile: '', bankAdded: 0 })
  }

  async function begin(text: string, fileName: string, origin: 'ejemplo' | 'csv') {
    setError('')
    const parsed = parseCsv(text)
    if ('error' in parsed) {
      setError(parsed.error)
      return
    }
    const rows = toPreviewRows(parsed.rows, state.movements)
    const drafted = draftsToMovements(rows, state.invoices, state.applications, origin, fileName, state.categoryRules)
    const known = new Set(state.movements.map((movement) => fingerprint(movement)))
    const fresh = drafted.filter((movement) => !known.has(fingerprint(movement)))
    const pictured = draftsToMovements(
      rows.map((row) => ({ ...row, include: true, status: row.status === 'duplicado' ? 'nuevo' : row.status })),
      state.invoices,
      state.applications,
      origin,
      fileName,
      state.categoryRules,
    )
    const cargos = pictured.filter((movement) => movement.cargo > 0).length
    const abonos = pictured.filter((movement) => movement.abono > 0).length
    const crossed = pictured.filter((movement) => movement.suggestionIds.length > 0).length
    const unmatched = pictured.filter((movement) => movement.suggestionIds.length === 0 && movement.reconciliation !== 'no_requiere').length
    pending.current = fresh
    outcome.current = { origin, fileName, added: fresh.length }
    finished.current = false
    setJobs([
      {
        title: 'Leer el estado',
        state: 'leyendo',
        detail: `${origin === 'ejemplo' ? 'Estado de cuenta de ejemplo' : fileName} · ${rows.length} movimientos`,
      },
      {
        title: 'Clasificar movimientos',
        state: 'clasificando',
        detail: `${cargos} ${cargos === 1 ? 'cargo' : 'cargos'} · ${abonos} ${abonos === 1 ? 'abono' : 'abonos'}`,
      },
      {
        title: 'Cruzar con facturas',
        state: 'cruzando',
        detail: crossed ? `${crossed} con una factura posible` : 'Ningún movimiento nuevo trae una factura posible',
      },
      {
        title: 'Dejar los que no coinciden',
        state: 'analizando',
        detail: fresh.length
          ? `${unmatched} sin coincidencia. ${fresh.length} movimientos nuevos; el resto ya estaba en la demo.`
          : 'Esos movimientos ya estaban en la demo. No los volví a cargar ni los atribuí a este archivo.',
      },
    ])
    setBeat(1)
    setRunning(true)
  }

  useContinueOnEnter(() => void useSample(), !running)

  async function useSample() {
    setError('')
    try {
      const response = await fetch(SAMPLE_CSV_PATH)
      if (!response.ok) throw new Error('No pude abrir el archivo de ejemplo.')
      await begin(await response.text(), SAMPLE_CSV_NAME, 'ejemplo')
    } catch {
      setError('No pude abrir el archivo de ejemplo.')
    }
  }

  async function takeFile(file: File) {
    const name = file.name.toLowerCase()
    const csv = name.endsWith('.csv') || file.type === 'text/csv'
    if (!csv) {
      setError('No leí este archivo. El estado de cuenta de ejemplo sí se puede usar.')
      return
    }
    await begin(await file.text(), file.name, 'csv')
  }

  return (
    <Panel
      title="Sube tus movimientos"
      lede="Estado de cuenta del banco. También es una simulación: nada sale de este navegador."
      skip={
        <button type="button" className="btn quiet" data-testid="skip-bank" onClick={skip}>
          Saltar
        </button>
      }
    >
      {!running ? (
        <div
          className="gate-drop"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            const file = event.dataTransfer.files?.[0]
            if (file) void takeFile(file)
          }}
        >
          <p>Suelta un CSV aquí, o usa el archivo de ejemplo.</p>
          <div className="gate-actions">
            <button type="button" className="btn primary" data-testid="use-sample-bank" onClick={() => void useSample()}>
              Usar archivo de ejemplo
            </button>
            <label className="btn">
              Elegir archivo
              <input
                type="file"
                hidden
                accept=".csv,.xlsx,.xls,.pdf,text/csv"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) void takeFile(file)
                }}
              />
            </label>
          </div>
          {error && <p className="field-error">{error}</p>}
        </div>
      ) : (
        <WorkList jobs={jobs} beat={beat} testId="bank-run" />
      )}
    </Panel>
  )
}

function Summary() {
  const { state, patchOnboarding } = useStore()
  const { sat, bank, bankFile, bankAdded } = state.onboarding
  const received = state.invoices.filter((invoice) => invoice.direction === 'recibida').length
  const issued = state.invoices.filter((invoice) => invoice.direction === 'emitida').length
  const unbilled = paymentsWithoutInvoice(state.movements, state.applications)
  const unbilledTotal = unbilled.reduce((sum, movement) => sum + movement.cargo, 0)
  const company = state.onboarding.profile.razon || COMPANY.name
  useContinueOnEnter(() => patchOnboarding({ step: 'done' }))

  return (
    <Panel title="Esto es lo que vi" lede={`${company}. Todo sigue en este navegador.`}>
      <div className="gate-summary" data-testid="onboarding-summary">
        {sat === 'connected' ? (
          <article className="gate-card-item">
            <strong>SAT</strong>
            <p>
              Descargué {received + issued} CFDIs: {received} recibidas y {issued} emitidas.
            </p>
          </article>
        ) : (
          <article className="gate-card-item">
            <strong>SAT</strong>
            <p>Saltaste la conexión. No descargué facturas.</p>
          </article>
        )}
        {bank === 'skipped' ? (
          <article className="gate-card-item">
            <strong>Banco</strong>
            <p>Saltaste el estado de cuenta. No leí un archivo.</p>
          </article>
        ) : (
          <article className="gate-card-item">
            <strong>Banco</strong>
            <p>
              {bank === 'example' ? 'Leí el estado de cuenta de ejemplo' : `Leí ${bankFile}`}
              {bankAdded ? `: ${bankAdded} movimientos nuevos.` : '. Esos movimientos ya estaban; no los atribuí de nuevo a un archivo.'} Los
              precargados de la demo siguen siendo de la demo.
            </p>
          </article>
        )}
        {sat === 'connected' && (
          <>
            <article className="gate-card-item">
              <strong>El pago de $18,560</strong>
              <p>Empaques de Occidente puede cubrir las facturas A-184 y A-191.</p>
            </article>
            <article className="gate-card-item">
              <strong>Pagos sin factura</strong>
              <p>
                {unbilled.length} {unbilled.length === 1 ? 'pago' : 'pagos'} por {money(unbilledTotal)}.
              </p>
            </article>
            <article className="gate-card-item">
              <strong>Siguiente paso</strong>
              <p>Confirma ese match o pide el complemento de A-191.</p>
            </article>
          </>
        )}
      </div>
      <div className="gate-actions">
        <button type="button" className="btn primary" data-testid="enter-inicio" onClick={() => patchOnboarding({ step: 'done' })}>
          Entrar a Inicio
        </button>
        <button
          type="button"
          className="btn"
          data-testid="back-to-gate"
          onClick={() =>
            patchOnboarding({
              step: 'gate',
              sat: 'pending',
              bank: 'pending',
              bankFile: '',
              bankAdded: 0,
              profile: { ...EMPTY_PROFILE },
            })
          }
        >
          Volver al inicio
        </button>
      </div>
    </Panel>
  )
}
