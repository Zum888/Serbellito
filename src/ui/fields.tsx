import { useEffect, useRef, useState } from 'react'
import { parseMxDate } from '../format'

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function MxDate({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  const box = useRef<HTMLLabelElement>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  const today = new Date()
  const selected = value ? value.split('-').map(Number) : []
  const [cursor, setCursor] = useState(() => ({
    year: selected[0] || today.getFullYear(),
    month: selected[1] ? selected[1] - 1 : today.getMonth(),
  }))

  useEffect(() => {
    if (!value) {
      setText('')
      setError(false)
      return
    }
    const [year, month, day] = value.split('-')
    setText(`${day}/${month}/${year}`)
    setCursor({ year: Number(year), month: Number(month) - 1 })
  }, [value])

  useEffect(() => {
    if (!open) return
    function onPointer(event: PointerEvent) {
      if (!(event.target instanceof Node) || box.current?.contains(event.target)) return
      setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const first = new Date(cursor.year, cursor.month, 1)
  const pad = (first.getDay() + 6) % 7
  const count = new Date(cursor.year, cursor.month + 1, 0).getDate()
  const cells = [...Array(pad).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]

  function shift(delta: number) {
    const next = new Date(cursor.year, cursor.month + delta, 1)
    setCursor({ year: next.getFullYear(), month: next.getMonth() })
  }

  return (
    <label
      className="field date-field"
      ref={box}
      onClick={(event) => {
        if (!(event.target instanceof Element)) return
        if (event.target.closest('.date-pop, .date-icon')) return
        setOpen(true)
      }}
    >
      <span>{label}</span>
      <span className="date-control">
        <input
          className="date-text"
          value={text}
          placeholder="dd/mm/aaaa"
          inputMode="numeric"
          aria-label={label}
          onChange={(event) => {
            const next = event.target.value
            setText(next)
            if (!next.trim()) {
              setError(false)
              onChange('')
              return
            }
            const parsed = parseMxDate(next)
            if (!parsed) {
              setError(true)
              return
            }
            setError(false)
            onChange(parsed)
          }}
          onClick={() => setOpen(true)}
        />
        <button
          type="button"
          className="date-icon"
          aria-label={`Abrir calendario de ${label}`}
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="5" width="16" height="15" rx="2" />
            <path d="M8 3v4M16 3v4M4 10h16" />
          </svg>
        </button>
      </span>
      {open && (
        <div className="date-pop" role="dialog" aria-label={`Calendario de ${label}`}>
          <div className="date-pop-head">
            <button type="button" aria-label="Mes anterior" onClick={() => shift(-1)}>
              ‹
            </button>
            <strong>
              {MONTHS[cursor.month]} {cursor.year}
            </strong>
            <button type="button" aria-label="Mes siguiente" onClick={() => shift(1)}>
              ›
            </button>
          </div>
          <div className="date-week">
            {WEEKDAYS.map((day, index) => (
              <span key={`${day}-${index}`}>{day}</span>
            ))}
          </div>
          <div className="date-grid">
            {cells.map((day, index) => {
              if (!day) return <span key={`pad-${index}`} />
              const iso = isoDate(cursor.year, cursor.month, day)
              const isToday = iso === isoDate(today.getFullYear(), today.getMonth(), today.getDate())
              return (
                <button key={iso} type="button" className={`${value === iso ? 'on' : ''}${isToday ? ' today' : ''}`} onClick={() => { onChange(iso); setOpen(false) }}>
                  {day}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {error && <span className="field-error">Usa dd/mm/aaaa</span>}
    </label>
  )
}
