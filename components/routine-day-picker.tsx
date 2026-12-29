"use client"

import { useEffect, useLayoutEffect, useRef, type MouseEvent, type PointerEvent } from "react"
import { MuscleFigure } from "@/components/muscle-figure"

/** Ancho de cada tarjeta (w-28). */
const CARD = 112
/** Se pasa de tarjeta con este recorrido (px), o con menos si el movimiento fue rápido (px/ms). */
const PASS_DISTANCE = 40
const FLICK_SPEED = 0.25
/** Recorrido mínimo para que cuente como deslizar y no como toque. */
const SLOP = 8
/** Cuánto se achican y apagan las tarjetas a medida que se alejan del centro. */
const SHRINK = 0.2
const FADE = 0.5
/** Llega pasándose apenas y vuelve. */
const GLIDE = "380ms cubic-bezier(0.22, 1.3, 0.36, 1)"
/** Pausa que separa un gesto de trackpad del siguiente (la inercia sigue mandando eventos). */
const WHEEL_REST_MS = 140

type Swipe = { id: number; x: number; from: number; active: boolean; lastX: number; lastAt: number; speed: number }

type RoutineDayPickerProps = {
  days: string[]
  value: string | null
  /** El día que se muestra en el centro mientras no haya uno elegido. */
  suggested: string | null
  onSelect: (day: string) => void
  label: string
  disabled?: boolean
}

/**
 * Carrusel de días de la rutina. Cada pasada avanza una sola tarjeta, por más fuerte o larga que sea,
 * y la que llega al centro queda elegida. Tocar una la trae directo.
 */
export function RoutineDayPicker({ days, value, suggested, onSelect, label, disabled = false }: RoutineDayPickerProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  /** La tarjeta del centro (o a la que está yendo). */
  const current = useRef(0)
  const swipe = useRef<Swipe | null>(null)
  const swiped = useRef(false)

  /** Pone el carrusel en una posición: un número entero deja esa tarjeta centrada. */
  const paint = (position: number, glide: boolean) => {
    const track = trackRef.current
    if (!track) return
    const smooth = glide && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    track.style.transition = smooth ? `transform ${GLIDE}` : "none"
    track.style.transform = `translateX(${-position * CARD}px)`
    ;([...track.children] as HTMLElement[]).forEach((card, i) => {
      const away = Math.min(1, Math.abs(i - position) / 1.6)
      card.style.transition = smooth ? `transform ${GLIDE}, opacity 300ms ease-out` : "none"
      card.style.transform = `scale(${1 - SHRINK * away})`
      card.style.opacity = String(1 - FADE * away)
    })
  }

  // Va al centro el día elegido, también cuando lo cambia la fecha y no el dedo.
  const centered = Math.max(0, days.indexOf(value ?? suggested ?? ""))
  const placed = useRef(false)
  useLayoutEffect(() => {
    if (placed.current && centered === current.current) return
    current.current = centered
    paint(centered, placed.current)
    placed.current = true
  }, [centered])

  const goTo = (index: number) => {
    current.current = index
    paint(index, true)
    if (days[index] !== value) onSelect(days[index])
  }

  /** Avanza o retrocede una; en las puntas vuelve a su lugar. */
  const step = (way: number) => {
    const next = current.current + way
    if (way === 0 || next < 0 || next >= days.length) {
      paint(current.current, true)
      return
    }
    // Un toquecito al cambiar, donde el navegador lo permite (Safari no).
    navigator.vibrate?.(6)
    goTo(next)
  }

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || swipe.current || event.button !== 0) return
    swiped.current = false
    const { pointerId: id, clientX: x, timeStamp } = event
    swipe.current = { id, x, from: current.current, active: false, lastX: x, lastAt: timeStamp, speed: 0 }
  }

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current
    if (!s || event.pointerId !== s.id) return
    const distance = event.clientX - s.x
    if (!s.active) {
      if (Math.abs(distance) < SLOP) return
      s.active = swiped.current = true
      event.currentTarget.setPointerCapture(s.id)
      // Agarrarlo en movimiento no lo hace saltar: sigue desde donde se ve.
      const shown = new DOMMatrix(getComputedStyle(trackRef.current!).transform).m41
      s.from = -shown / CARD
      s.x = event.clientX
    }
    const elapsed = event.timeStamp - s.lastAt
    if (elapsed > 0) s.speed = (event.clientX - s.lastX) / elapsed
    s.lastX = event.clientX
    s.lastAt = event.timeStamp
    // Sigue al dedo hasta la tarjeta de al lado; de ahí en más, y en las puntas, resiste.
    const wanted = s.from - (event.clientX - s.x) / CARD
    const low = Math.max(0, current.current - 1)
    const high = Math.min(days.length - 1, current.current + 1)
    const held = Math.min(high, Math.max(low, wanted))
    paint(held + 0.3 * Math.tanh(wanted - held), false)
  }

  const end = (event: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current
    if (!s || event.pointerId !== s.id) return
    swipe.current = null
    if (!s.active) return
    const distance = event.clientX - s.x
    // Si el dedo se frenó antes de soltar, ya no es un tirón.
    const speed = event.timeStamp - s.lastAt < 60 ? s.speed : 0
    const flicked = Math.abs(speed) > FLICK_SPEED
    const passed = event.type !== "pointercancel" && (flicked || Math.abs(distance) > PASS_DISTANCE)
    step(passed ? -Math.sign(flicked ? speed : distance) : 0)
  }

  /** El click que el navegador arma al terminar de deslizar no es un toque. */
  const dropClick = (event: MouseEvent) => {
    if (!swiped.current) return
    swiped.current = false
    event.preventDefault()
    event.stopPropagation()
  }

  // Trackpad: también una por gesto. No va como onWheel porque React no deja frenar el gesto de "atrás".
  const stepRef = useRef(step)
  useEffect(() => {
    stepRef.current = step
  })
  useEffect(() => {
    const frame = frameRef.current
    if (!frame || disabled) return
    let lastAt = -Infinity
    let used = false
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      if (event.timeStamp - lastAt > WHEEL_REST_MS) used = false
      lastAt = event.timeStamp
      if (used || Math.abs(event.deltaX) < 4) return
      used = true
      stepRef.current(Math.sign(event.deltaX))
    }
    frame.addEventListener("wheel", onWheel, { passive: false })
    return () => frame.removeEventListener("wheel", onWheel)
  }, [disabled])

  return (
    <section aria-label={label} className={disabled ? "pointer-events-none opacity-50" : ""}>
      <p className="text-center text-[15px] font-semibold text-foreground">{label}</p>
      {/* clip y no hidden: así el navegador no puede desplazarlo por su cuenta. */}
      <div
        ref={frameRef}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onClickCapture={dropClick}
        className="-mx-6 touch-pan-y select-none overflow-x-clip py-3"
      >
        <div ref={trackRef} className="ml-[calc(50%-56px)] flex w-max">
          {days.map((day, index) => {
            const selected = day === value
            return (
              <button
                key={day}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => goTo(index)}
                onFocus={(event) => {
                  if (!event.currentTarget.matches(":focus-visible") || swipe.current) return
                  current.current = index
                  paint(index, true)
                }}
                className="w-28 shrink-0 px-1.5 outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-foreground"
              >
                {/* El elegido se distingue siempre con el mismo color, sea cual sea el día. */}
                <span
                  data-selected={selected || undefined}
                  className="day-card glass-panel relative block h-32 overflow-hidden rounded-[26px] text-foreground transition-[background-color,box-shadow,color] duration-300"
                >
                  <MuscleFigure day={day} />
                  <span className="day-card-name truncate px-2 text-center text-[15px] font-semibold leading-tight">
                    {day}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
