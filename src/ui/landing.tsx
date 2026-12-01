export function Landing({ onEnter }: { onEnter: (mode: 'login' | 'signup') => void }) {
  return (
    <div className="land">
      <div className="land-bg" aria-hidden="true">
        <svg className="land-scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id="landGlass" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="42%" stopColor="#c5dff6" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#c5dff6" stopOpacity="0.05" />
            </radialGradient>
            <linearGradient id="landCurve" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e7f3fc" />
              <stop offset="100%" stopColor="#d4e7f6" />
            </linearGradient>
          </defs>
          <path className="curve" d="M-60 790C220 680 420 860 720 750s340-80 500 10 240 30 340 10v180H-60Z" fill="url(#landCurve)" />
          <path className="ring" d="M-60 770C240 660 460 840 760 730s360-70 520 20 200 40 280 16" />
          <circle className="glass" cx="1080" cy="250" r="230" fill="url(#landGlass)" />
          <circle className="ring" cx="1080" cy="250" r="268" />
          <circle className="ring far" cx="1080" cy="250" r="308" />
          <path className="shine" d="M900 170a230 230 0 0 1 250-20" />
        </svg>
      </div>
      <header className="land-bar">
        <p className="land-logo">
          <InfinityMark />
          Serbell
        </p>
        <nav className="land-menu" aria-label="Secciones">
          <a href="#producto">Producto</a>
          <a href="#como-funciona">Cómo funciona</a>
          <a href="#precios">Precios</a>
          <a href="#recursos">Recursos</a>
        </nav>
        <div className="land-bar-actions">
          <button type="button" className="land-login" data-testid="land-login" onClick={() => onEnter('login')}>
            Iniciar sesión
          </button>
          <button type="button" className="land-signup" data-testid="land-signup" onClick={() => onEnter('signup')}>
            Crear cuenta
          </button>
        </div>
      </header>
      <main className="land-hero">
        <div className="land-copy">
          <p className="land-kicker">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3.5 13.6 9 19 10.4 13.6 12 12 17.5 10.4 12 5 10.4 10.4 9Z" />
            </svg>
            Para empresas en México
          </p>
          <h1>
            Conciliación de
            <br />
            facturas y pagos,
            <br />
            sin esfuerzo.
          </h1>
          <p className="land-lede">
            Conecta tus facturas del SAT con tus cuentas bancarias, concilia automáticamente y mantén tus finanzas al día.
          </p>
          <ul className="land-benefits" id="como-funciona">
            <li>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 3h7l4 4v14H7z" />
                <path d="M14 3v4h4M9 12h6M9 16h6" />
              </svg>
              CFDIs del SAT
            </li>
            <li>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 10 12 5l8 5" />
                <path d="M6 10v7M10 10v7M14 10v7M18 10v7M4 17h16" />
              </svg>
              Cuentas bancarias
            </li>
            <li>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="8" />
                <path d="M8.5 12.2 11 14.5 15.5 9.5" />
              </svg>
              Conciliación automática
            </li>
          </ul>
          <div className="land-actions">
            <button type="button" className="land-free" data-testid="land-free" onClick={() => onEnter('signup')}>
              Crear cuenta gratis
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
            <a className="land-watch" href="#como-funciona">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M10 8.5v7l6-3.5z" />
              </svg>
              Ver cómo funciona
            </a>
          </div>
        </div>
        <Mockup />
      </main>
    </div>
  )
}

function InfinityMark() {
  return (
    <svg className="land-infinity" viewBox="0 0 64 28" aria-hidden="true">
      <path d="M32 14c0-6-5.2-10-11.5-10S8 8 8 14s5.2 10 12.5 10S32 20 32 14zm0 0c0 6 5.2 10 11.5 10S56 20 56 14 50.8 4 43.5 4 32 8 32 14z" />
    </svg>
  )
}

function Mockup() {
  return (
    <aside className="land-mock" aria-label="Vista previa del producto">
      <div className="land-side">
        <p>
          <InfinityMark />
          Serbell
        </p>
        <ul>
          <li className="on">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 11.5 12 4l8 7.5V20h-6v-6H10v6H4z" />
            </svg>
            Inicio
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 3h7l4 4v14H7z" />
              <path d="M14 3v4h4" />
            </svg>
            Facturas
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 10 12 5l8 5M6 10v7M12 10v7M18 10v7M4 17h16" />
            </svg>
            Bancos
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="8" />
              <path d="M8.5 12.2 11 14.5 15.5 9.5" />
            </svg>
            Conciliación
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 19V9M10 19V5M15 19v-7M20 19V8" />
            </svg>
            Reportes
          </li>
        </ul>
      </div>
      <div className="land-dash">
        <div className="land-status">
          <i aria-hidden="true">✓</i>
          <div>
            <strong>Tus finanzas están al día</strong>
            <span>Facturas y pagos conciliados automáticamente.</span>
          </div>
        </div>
        <div className="land-stats">
          <article>
            <span>Facturas</span>
            <strong>
              1,638
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 3h7l4 4v14H7z" />
              </svg>
            </strong>
          </article>
          <article className="ok">
            <span>Conciliadas</span>
            <strong>
              1,602
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="8" />
                <path d="M8.5 12.2 11 14.5 15.5 9.5" />
              </svg>
            </strong>
          </article>
          <article className="wait">
            <span>Por conciliar</span>
            <strong>
              36
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="8" />
                <path d="M12 8v5l3 2" />
              </svg>
            </strong>
          </article>
        </div>
        <svg className="land-chart" viewBox="0 0 420 120" aria-hidden="true">
          <defs>
            <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7eb6f5" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#7eb6f5" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path className="area" d="M8 78c28-8 42-36 70-34s40 40 72 28 36-48 70-40 40 46 78 22 40-52 70-44 28 30 44 22V120H8Z" />
          <path className="line" d="M8 78c28-8 42-36 70-34s40 40 72 28 36-48 70-40 40 46 78 22 40-52 70-44 28 30 44 22" />
        </svg>
      </div>
    </aside>
  )
}
