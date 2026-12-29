"use client"

import type { PointerEvent } from "react"
import { useI18n } from "@/lib/i18n"
import type { Effort } from "@/lib/storage"

const LEVELS = [
  { labelKey: "training.effortLow", color: "#30d158" },
  { labelKey: "training.effortMid", color: "#ff9f0a" },
  { labelKey: "training.effortHigh", color: "#ff453a" },
] as const
const BAR_HEIGHTS = [7, 12, 17]

/** Sin marcar → bajo → medio → alto → sin marcar. */
const nextEffort = (effort: Effort | null): Effort | null =>
  effort === 3 ? null : (((effort ?? 0) + 1) as Effort)

type EffortMeterProps = {
  value: Effort | null
  onChange: (effort: Effort | null) => void
  exercise: string
  disabled?: boolean
}

/** Cuánto costó el ejercicio. Cada toque pasa al nivel siguiente. */
export function EffortMeter({ value, onChange, exercise, disabled = false }: EffortMeterProps) {
  const { t } = useI18n()
  const level = value ? LEVELS[value - 1] : null
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`${t("training.effort")}, ${exercise}: ${level ? t(level.labelKey) : t("training.effortNone")}`}
      // La fila captura el dedo para deslizar y se quedaría con el toque.
      onPointerDown={(event: PointerEvent) => event.stopPropagation()}
      onClick={() => onChange(nextEffort(value))}
      className="relative flex h-10 w-10 shrink-0 flex-col items-center justify-center gap-1 text-foreground transition-transform before:absolute before:-inset-y-3 before:inset-x-0 active:scale-90 disabled:opacity-40"
    >
      <span aria-hidden className="flex items-end gap-[3px]">
        {BAR_HEIGHTS.map((height, i) => (
          <span
            key={height}
            className="rounded-full transition-[background-color,opacity] duration-200"
            style={{
              width: 5,
              height,
              backgroundColor: level && i < (value ?? 0) ? level.color : "currentColor",
              opacity: level && i < (value ?? 0) ? 1 : 0.2,
            }}
          />
        ))}
      </span>
      {level && (
        <span aria-hidden className="font-bold" style={{ fontSize: 9, lineHeight: "9px" }}>
          {t(level.labelKey)}
        </span>
      )}
    </button>
  )
}
