"use client"

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { GripVertical } from "lucide-react"

const SLIDE_MS = 180
/** Cerca de los bordes de la pantalla la página se desplaza sola, para llegar a filas que no se ven. */
const EDGE_PX = 110
const MAX_SCROLL_PER_FRAME = 11

type Drag = {
  pointerId: number
  rows: HTMLElement[]
  keys: string[]
  /** Posición de cada fila dentro de la lista al empezar. */
  tops: number[]
  heights: number[]
  from: number
  to: number
  /** Del dedo al borde de arriba de la fila. */
  grab: number
  pointerY: number
  frame: number
  settling: boolean
}

type ReorderableListProps<T> = {
  items: T[]
  getKey: (item: T) => string
  /** Nombre de la fila para lectores de pantalla. */
  getLabel: (item: T) => string
  /** Recibe las claves en el orden nuevo. */
  onReorder: (keys: string[]) => void
  renderItem: (item: T, index: number, handle: ReactNode) => ReactNode
  disabled?: boolean
  className?: string
}

/**
 * Lista que se reordena arrastrando la manija de cada fila (o con las flechas del teclado).
 * Durante el arrastre las filas solo se corren con transform; el orden real cambia al soltar, porque
 * mover en el DOM la fila que se está tocando corta el gesto en Safari.
 */
export function ReorderableList<T>({
  items,
  getKey,
  getLabel,
  onReorder,
  renderItem,
  disabled = false,
  className = "",
}: ReorderableListProps<T>) {
  const listRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const settleTimer = useRef<number | undefined>(undefined)
  const [draggingKey, setDraggingKey] = useState<string | null>(null)
  const canReorder = !disabled && items.length > 1

  useEffect(
    () => () => {
      window.clearTimeout(settleTimer.current)
      if (drag.current) cancelAnimationFrame(drag.current.frame)
    },
    []
  )

  /** Lleva la fila al dedo y corre a las demás para abrirle lugar. */
  const place = (d: Drag) => {
    const list = listRef.current
    if (!list) return
    const height = d.heights[d.from]
    const top = Math.min(
      Math.max(d.pointerY - d.grab - list.getBoundingClientRect().top, 0),
      list.offsetHeight - height
    )
    d.rows[d.from].style.transform = `translateY(${top - d.tops[d.from]}px)`

    // Una fila cede su lugar cuando la arrastrada le pasa la mitad.
    let to = d.from
    d.tops.forEach((rowTop, i) => {
      const middle = rowTop + d.heights[i] / 2
      if (i > d.from && top + height > middle) to = Math.max(to, i)
      if (i < d.from && top < middle) to = Math.min(to, i)
    })
    d.to = to
    d.rows.forEach((row, i) => {
      if (i === d.from) return
      const shift = i > d.from && i <= to ? -height : i < d.from && i >= to ? height : 0
      row.style.transform = shift ? `translateY(${shift}px)` : ""
    })
  }

  const tick = () => {
    const d = drag.current
    if (!d || d.settling) return
    const above = EDGE_PX - d.pointerY
    const below = d.pointerY - (window.innerHeight - EDGE_PX)
    const push = Math.max(above, below)
    if (push > 0) {
      const speed = Math.min(1, push / EDGE_PX) * MAX_SCROLL_PER_FRAME
      window.scrollBy({ top: above > 0 ? -speed : speed, behavior: "instant" })
      place(d)
    }
    d.frame = requestAnimationFrame(tick)
  }

  const start = (event: PointerEvent<HTMLElement>, index: number) => {
    // La fila también se desliza para editar o borrar: este gesto no le llega.
    event.stopPropagation()
    const list = listRef.current
    if (!canReorder || !list || drag.current || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const rows = [...list.children] as HTMLElement[]
    const listTop = list.getBoundingClientRect().top
    const boxes = rows.map((row) => row.getBoundingClientRect())
    rows.forEach((row, i) => {
      row.style.transition = i === index ? "none" : `transform ${SLIDE_MS}ms ease-out`
    })
    drag.current = {
      pointerId: event.pointerId,
      rows,
      keys: items.map(getKey),
      tops: boxes.map((box) => box.top - listTop),
      heights: boxes.map((box) => box.height),
      from: index,
      to: index,
      grab: event.clientY - boxes[index].top,
      pointerY: event.clientY,
      frame: requestAnimationFrame(tick),
      settling: false,
    }
    setDraggingKey(getKey(items[index]))
  }

  const move = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d || d.settling || event.pointerId !== d.pointerId) return
    d.pointerY = event.clientY
    place(d)
  }

  /** La fila termina de llegar a su lugar y recién ahí cambia el orden: a la vista no se mueve nada. */
  const end = (event: PointerEvent<HTMLElement>, cancelled = false) => {
    const d = drag.current
    if (!d || d.settling || event.pointerId !== d.pointerId) return
    d.settling = true
    cancelAnimationFrame(d.frame)
    if (cancelled) {
      d.to = d.from
      d.rows.forEach((row, i) => {
        if (i !== d.from) row.style.transform = ""
      })
    }
    const passed = d.to > d.from ? d.heights.slice(d.from + 1, d.to + 1) : d.heights.slice(d.to, d.from)
    const distance = passed.reduce((sum, h) => sum + h, 0) * (d.to > d.from ? 1 : -1)
    d.rows[d.from].style.transition = `transform ${SLIDE_MS}ms ease-out`
    d.rows[d.from].style.transform = `translateY(${distance}px)`
    settleTimer.current = window.setTimeout(() => {
      flushSync(() => {
        if (d.to !== d.from) onReorder(moveKey(d.keys, d.from, d.to))
        setDraggingKey(null)
      })
      d.rows.forEach((row) => {
        row.style.transition = "none"
        row.style.transform = ""
      })
      drag.current = null
    }, SLIDE_MS)
  }

  const moveWithKeyboard = (event: KeyboardEvent<HTMLElement>, index: number) => {
    const to = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : -1
    if (!canReorder || drag.current || to < 0 || to >= items.length) return
    event.preventDefault()
    const handle = event.currentTarget
    flushSync(() => onReorder(moveKey(items.map(getKey), index, to)))
    handle.focus()
  }

  return (
    <div ref={listRef} className={className}>
      {items.map((item, index) => {
        const key = getKey(item)
        const handle = canReorder && (
          <button
            type="button"
            aria-label={getLabel(item)}
            onPointerDown={(event) => start(event, index)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={(event) => end(event, true)}
            // La página esconde la navbar según hacia dónde va el dedo: arrastrar no cuenta.
            onTouchMove={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={(event) => moveWithKeyboard(event, index)}
            className="absolute inset-y-0 left-0 z-10 flex w-11 cursor-grab touch-none select-none items-center pl-0.5 text-muted-foreground/60 outline-none focus-visible:text-foreground active:cursor-grabbing"
            style={{ WebkitTouchCallout: "none" }}
          >
            <GripVertical className="h-4 w-4" aria-hidden />
          </button>
        )
        return (
          <div key={key} className={draggingKey === key ? "relative z-10 rounded-2xl bg-card shadow-2xl ring-1 ring-inset ring-foreground/25 dark:bg-[#2a3357]" : "relative"}>
            {renderItem(item, index, handle)}
          </div>
        )
      })}
    </div>
  )
}

function moveKey(keys: string[], from: number, to: number): string[] {
  const next = [...keys]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
