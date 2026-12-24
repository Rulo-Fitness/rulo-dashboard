"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import { STAGE_FROST } from "@/components/glass-stage"
import { GlassCard } from "@/components/liquid-glass/glass-card"
import { getTodayString, toLocalDateString } from "@/lib/storage"
import { useI18n } from "@/lib/i18n"

const WEEKDAY_KEYS = [
  "training.mon",
  "training.tue",
  "training.wed",
  "training.thu",
  "training.fri",
  "training.sat",
  "training.sun",
] as const

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00")
  d.setDate(d.getDate() + days)
  return toLocalDateString(d)
}

/** Los siete días (lunes a domingo) de la semana de una fecha. */
function weekOf(dateStr: string): string[] {
  const sinceMonday = (new Date(dateStr + "T00:00:00").getDay() + 6) % 7
  return WEEKDAY_KEYS.map((_, i) => shiftDate(dateStr, i - sinceMonday))
}

interface WeekCardProps {
  selectedDate: string
  dateLabel: string
  /** Fechas (YYYY-MM-DD) con al menos un ejercicio registrado. */
  trainedDates: Set<string>
  onSelect: (date: string) => void
}

/** Selector de fecha: la semana a la vista, con los días entrenados marcados. Tocar la fecha abre el calendario. */
export function WeekCard({ selectedDate, dateLabel, trainedDates, onSelect }: WeekCardProps) {
  const { t } = useI18n()
  const today = getTodayString()
  const arrowClass =
    "flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-current/10 active:scale-95 disabled:pointer-events-none disabled:opacity-30"

  return (
    <GlassCard live tintAmount={STAGE_FROST} className="p-3">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onSelect(shiftDate(selectedDate, -1))}
          aria-label={t("date.previousDay")}
          className={arrowClass}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="relative">
          <span className="pointer-events-none block px-4 py-1.5 text-[17px] font-bold tracking-tight">{dateLabel}</span>
          <input
            type="date"
            aria-label={dateLabel}
            value={selectedDate}
            max={today}
            onChange={(e) => {
              const v = e.target.value
              if (v && v <= today) onSelect(v)
            }}
            className="date-picker-input"
          />
        </div>
        <button
          type="button"
          onClick={() => onSelect(shiftDate(selectedDate, 1))}
          disabled={selectedDate >= today}
          aria-label={t("date.nextDay")}
          className={arrowClass}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-2 grid grid-cols-7">
        {weekOf(selectedDate).map((date, i) => {
          const selected = date === selectedDate
          const trained = trainedDates.has(date)
          return (
            <button
              key={date}
              type="button"
              disabled={date > today}
              aria-pressed={selected}
              aria-label={`${t(WEEKDAY_KEYS[i])} ${Number(date.slice(8))}${trained ? `, ${t("training.trained")}` : ""}`}
              onClick={() => onSelect(date)}
              className="flex flex-col items-center gap-1.5 py-1.5 disabled:opacity-35"
            >
              <span className="text-[11px] font-semibold opacity-90">{t(WEEKDAY_KEYS[i]).charAt(0)}</span>
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full text-[14px] font-bold tabular-nums transition-colors ${
                  selected ? "bg-foreground text-background" : trained ? "bg-primary text-primary-foreground" : "bg-current/8"
                }`}
              >
                {Number(date.slice(8))}
              </span>
              <span className={`h-1 w-1 rounded-full ${selected && trained ? "bg-primary" : "bg-transparent"}`} />
            </button>
          )
        })}
      </div>
    </GlassCard>
  )
}
