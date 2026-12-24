"use client"

import { useMemo, useState } from "react"
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
import { GlassStage } from "@/components/glass-stage"
import { StageCard } from "@/components/stage-card"
import { SkeletonBlock } from "@/components/skeleton-block"
import { GlassSelect } from "@/components/liquid-glass/glass-select"
import { GlassTabs } from "@/components/liquid-glass/glass-tabs"
import { useI18n } from "@/lib/i18n"
import type { TrainingSession } from "@/lib/storage"
import { TrendingUp, BarChart3, Flame, Calendar, Trophy, Lock } from "lucide-react"

interface TrainingAnalyticsProps {
  /** null = cargando: se muestran huecos del mismo tamaño que el contenido. */
  sessions: TrainingSession[] | null
  onOpenRecap: () => void
  recapAvailable?: boolean
}

type Range = "1M" | "3M" | "all"

function getRangeDate(range: Range): string | null {
  if (range === "all") return null
  const d = new Date()
  d.setMonth(d.getMonth() - (range === "1M" ? 1 : 3))
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function getWeekDays(): string[] {
  const now = new Date()
  const day = now.getDay() // 0=Sun
  const diffToMon = day === 0 ? -6 : 1 - day
  const monday = new Date(now)
  monday.setDate(now.getDate() + diffToMon)
  const days: string[] = []
  for (let i = 0; i < 7; i++) {
    const dd = new Date(monday)
    dd.setDate(monday.getDate() + i)
    const y = dd.getFullYear()
    const m = String(dd.getMonth() + 1).padStart(2, "0")
    const d = String(dd.getDate()).padStart(2, "0")
    days.push(`${y}-${m}-${d}`)
  }
  return days
}

const weekChartConfig = {
  volume: { label: "Volume", color: "var(--primary)" },
} satisfies ChartConfig

const freqChartConfig = {
  days: { label: "Days", color: "var(--primary)" },
} satisfies ChartConfig

const chartConfig = {
  weight: {
    label: "Weight",
    color: "var(--primary)",
  },
} satisfies ChartConfig

function getMondayOfWeek(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay() // 0=Sun
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

const NO_SESSIONS: TrainingSession[] = []

export function TrainingAnalytics({
  sessions: loadedSessions,
  onOpenRecap,
  recapAvailable = false,
}: TrainingAnalyticsProps) {
  const { t } = useI18n()
  const loading = loadedSessions === null
  // Con datos ya en memoria no hay entrada que animar.
  const [startedLoading] = useState(loading)
  const sessions = loadedSessions ?? NO_SESSIONS
  const [range, setRange] = useState<Range>("3M")
  const [selectedExercise, setSelectedExercise] = useState<string>("")

  // Extract unique exercise names (case-insensitive grouping, most frequent casing)
  const exerciseNames = useMemo(() => {
    const nameMap = new Map<string, Map<string, number>>()
    for (const s of sessions) {
      for (const ex of s.exercises) {
        const key = ex.name.toLowerCase()
        if (!nameMap.has(key)) nameMap.set(key, new Map())
        const casings = nameMap.get(key)!
        casings.set(ex.name, (casings.get(ex.name) || 0) + 1)
      }
    }
    const result: { key: string; display: string; count: number }[] = []
    for (const [key, casings] of nameMap) {
      let bestCasing = ""
      let bestCount = 0
      let totalCount = 0
      for (const [casing, count] of casings) {
        totalCount += count
        if (count > bestCount) {
          bestCount = count
          bestCasing = casing
        }
      }
      result.push({ key, display: bestCasing, count: totalCount })
    }
    result.sort((a, b) => b.count - a.count)
    return result
  }, [sessions])

  // Set default exercise
  const activeExercise = selectedExercise || exerciseNames[0]?.key || ""
  const activeExerciseName = exerciseNames.find((e) => e.key === activeExercise)?.display ?? ""
  const rangeOptions = useMemo(
    () => ([
      { key: "1M" as const, label: t("analytics.1month") },
      { key: "3M" as const, label: t("analytics.3months") },
      { key: "all" as const, label: t("analytics.allTime") },
    ]),
    [t],
  )

  // Filter sessions by range and compute max weight per session
  const chartData = useMemo(() => {
    const rangeDate = getRangeDate(range)
    const points: { date: string; dateLabel: string; weight: number }[] = []

    // Sort sessions by date ascending
    const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date))

    for (const s of sorted) {
      if (rangeDate && s.date < rangeDate) continue
      const matching = s.exercises.filter((ex) => ex.name.toLowerCase() === activeExercise)
      if (matching.length === 0) continue
      const maxWeight = Math.max(...matching.map((ex) => ex.weight))
      const [, m, d] = s.date.split("-")
      points.push({
        date: s.date,
        dateLabel: `${parseInt(d)}/${parseInt(m)}`,
        weight: maxWeight,
      })
    }
    return points
  }, [sessions, activeExercise, range])

  // Stats
  const pr = useMemo(() => {
    if (!activeExercise) return 0
    let max = 0
    for (const s of sessions) {
      for (const ex of s.exercises) {
        if (ex.name.toLowerCase() === activeExercise && ex.weight > max) {
          max = ex.weight
        }
      }
    }
    return max
  }, [sessions, activeExercise])

  const sessionCount = chartData.length

  const dayLabelKeys = [
    "training.mon", "training.tue", "training.wed",
    "training.thu", "training.fri", "training.sat", "training.sun",
  ] as const

  const weekVolume = useMemo(() => {
    const weekDays = getWeekDays()
    const dateSet = new Set(weekDays)
    const volumeByDate: Record<string, number> = {}
    for (const date of weekDays) volumeByDate[date] = 0
    for (const s of sessions) {
      if (dateSet.has(s.date)) {
        for (const ex of s.exercises) {
          volumeByDate[s.date] += ex.sets * ex.reps * ex.weight
        }
      }
    }
    return weekDays.map((date, i) => ({
      day: t(dayLabelKeys[i]),
      volume: volumeByDate[date],
    }))
  }, [sessions, t])

  const weekTotal = weekVolume.reduce((sum, d) => sum + d.volume, 0)

  // Streak: consecutive weeks (from current) with at least 1 session
  const streak = useMemo(() => {
    if (sessions.length === 0) return 0
    const now = new Date()
    let currentMonday = getMondayOfWeek(now)
    let count = 0
    const sessionDates = new Set(sessions.map((s) => s.date))
    for (let w = 0; w < 200; w++) {
      const weekDays: string[] = []
      for (let i = 0; i < 7; i++) {
        const d = new Date(currentMonday)
        d.setDate(currentMonday.getDate() + i)
        const y = d.getFullYear()
        const m = String(d.getMonth() + 1).padStart(2, "0")
        const day = String(d.getDate()).padStart(2, "0")
        weekDays.push(`${y}-${m}-${day}`)
      }
      const hasSession = weekDays.some((d) => sessionDates.has(d))
      if (hasSession) {
        count++
      } else {
        break
      }
      currentMonday.setDate(currentMonday.getDate() - 7)
    }
    return count
  }, [sessions])

  // Frequency this week: unique days with sessions
  const freqThisWeek = useMemo(() => {
    const weekDays = new Set(getWeekDays())
    const daysWithSession = new Set<string>()
    for (const s of sessions) {
      if (weekDays.has(s.date)) daysWithSession.add(s.date)
    }
    return daysWithSession.size
  }, [sessions])

  // Weekly frequency: last 8 weeks
  const weeklyFrequency = useMemo(() => {
    const now = new Date()
    const sessionDates = new Set(sessions.map((s) => s.date))
    const weeks: { label: string; days: number }[] = []
    for (let w = 7; w >= 0; w--) {
      const monday = getMondayOfWeek(now)
      monday.setDate(monday.getDate() - w * 7)
      const uniqueDays = new Set<string>()
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday)
        d.setDate(monday.getDate() + i)
        const y = d.getFullYear()
        const m = String(d.getMonth() + 1).padStart(2, "0")
        const day = String(d.getDate()).padStart(2, "0")
        const dateStr = `${y}-${m}-${day}`
        if (sessionDates.has(dateStr)) uniqueDays.add(dateStr)
      }
      weeks.push({ label: `${t("analytics.weekLabel")}${8 - w}`, days: uniqueDays.size })
    }
    return weeks
  }, [sessions, t])

  // Top exercises by total volume
  const topExercises = useMemo(() => {
    const volumeMap = new Map<string, number>()
    for (const s of sessions) {
      for (const ex of s.exercises) {
        const key = ex.name.toLowerCase()
        volumeMap.set(key, (volumeMap.get(key) || 0) + ex.sets * ex.reps * ex.weight)
      }
    }
    const entries = [...volumeMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
    return entries.map(([key, volume]) => ({
      key,
      display: exerciseNames.find((e) => e.key === key)?.display || key,
      volume,
    }))
  }, [sessions, exerciseNames])

  const hasData = sessions.length > 0

  return (
    <div className="flex flex-col gap-0">
      <GlassStage className="px-6">
        <div className="grid grid-cols-2 gap-5">
          {[
            { icon: TrendingUp, value: pr, unit: "kg", label: t("analytics.personalRecord") },
            { icon: BarChart3, value: sessionCount, unit: "", label: t("analytics.sessions") },
          ].map(({ icon: Icon, value, unit, label }) => (
            <StageCard key={label} className="flex h-40 flex-col justify-between p-4">
              <Icon className="h-5 w-5" strokeWidth={2.4} />
              <div>
                {loading ? (
                  <SkeletonBlock className="h-10 w-20 !rounded-xl" />
                ) : (
                  <p className={`text-[40px] font-bold leading-none tracking-[-0.04em] tabular-nums ${startedLoading ? "animate-soft-in" : ""}`}>
                    {value}
                    {unit && <span className="ml-1 text-base font-semibold tracking-normal opacity-70">{unit}</span>}
                  </p>
                )}
                <p className="mt-1.5 text-[13px] font-semibold">{label}</p>
                <p className="h-[18px] truncate text-[12px] leading-[18px] opacity-90">{activeExerciseName}</p>
              </div>
            </StageCard>
          ))}
        </div>
      </GlassStage>

      {/* Chart card with controls */}
      <section className="px-6 pt-4">
        <div className=" rounded-[32px] px-5 pb-5 pt-6 glass-panel">
          {loading && (
            <div role="status" aria-busy="true">
              <SkeletonBlock className="h-12" />
              <SkeletonBlock className="mt-3 h-12" />
              <SkeletonBlock className="mt-5 h-[240px] !rounded-2xl opacity-50" />
            </div>
          )}
          {hasData && (
            <div className="mb-5 flex flex-col gap-3">
              <GlassSelect
                tempo="quick"
                label={<span className="sr-only">{t("training.exerciseName")}</span>}
                search={t("training.searchExercise")}
                empty={t("analytics.noData")}
                value={activeExercise}
                onValueChange={(key) => key && setSelectedExercise(key)}
                options={exerciseNames.map((ex) => ({ value: ex.key, label: ex.display }))}
                className="w-full !gap-0"
              />
              <GlassTabs
                aria-label={t("analytics.range")}
                size="lg"
                value={range}
                onValueChange={setRange}
                options={rangeOptions.map(({ key, label }) => ({ value: key, label }))}
                className="w-full [&>[role=radio]]:flex-1"
              />
            </div>
          )}

          {loading ? null : !hasData ? (
            <div className="flex h-[240px] flex-col items-center justify-center text-center">
              <BarChart3 size={36} className="mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-muted-foreground text-sm">{t("analytics.startTraining")}</p>
            </div>
          ) : chartData.length === 0 ? (
            <div className="flex h-[240px] flex-col items-center justify-center text-center">
              <BarChart3 size={36} className="mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-muted-foreground text-sm">{t("analytics.noData")}</p>
            </div>
          ) : (
            <ChartContainer config={chartConfig} className="h-[240px] w-full">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
                <defs>
                  <linearGradient id="weightGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/30" />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, dy: 14 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)", dx: -4 }}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  domain={["dataMin - 5", "dataMax + 5"]}
                  tickFormatter={(v: number) => `${v} kg`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const p = payload[0].payload as (typeof chartData)[0]
                    return (
                      <div className="rounded-2xl bg-card border border-border px-3 py-2 shadow-xl text-xs">
                        <p className="font-semibold">{p.date}</p>
                        <p className="text-muted-foreground">{p.weight} kg</p>
                      </div>
                    )
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="weight"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  fill="url(#weightGradient)"
                  isAnimationActive={false}
                  dot={{ r: 4, fill: "var(--primary)" }}
                  activeDot={{ r: 6 }}
                />
              </AreaChart>
            </ChartContainer>
          )}
        </div>
      </section>

      {/* Top exercises */}
      <section className="px-6 pt-4">
        <div className=" rounded-[32px] p-6 glass-panel">
          <div className="flex items-center gap-2 mb-4">
            <Trophy size={16} className="text-amber-500" />
            <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest">
              {t("analytics.topExercises")}
            </p>
          </div>
          {loading ? (
            Array.from({ length: 5 }, (_, i) => (
              <div key={i} className={`flex h-[41px] items-center justify-between ${i < 4 ? "border-b border-border/30" : ""}`}>
                <SkeletonBlock className="h-3.5 w-36" />
                <SkeletonBlock className="h-3.5 w-16" />
              </div>
            ))
          ) : topExercises.length > 0 ? (
            <div className="space-y-0">
              {topExercises.map((ex, i) => (
                <div
                  key={ex.key}
                  className={`flex items-center justify-between py-2.5 ${i < topExercises.length - 1 ? "border-b border-border/30" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-muted-foreground text-xs font-bold w-5">#{i + 1}</span>
                    <span className="text-sm font-semibold text-foreground">{ex.display}</span>
                  </div>
                  <span className="flex items-center self-stretch text-sm font-bold leading-none text-muted-foreground" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {ex.volume.toLocaleString()} kg
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm text-center py-2">{t("analytics.noData")}</p>
          )}
        </div>
      </section>

      {/* Weekly frequency chart */}
      <section className="px-6 pt-4">
        <div className=" rounded-[32px] p-6 glass-panel">
          <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest mb-3">
            {t("analytics.weeklyFrequency")}
          </p>
          <ChartContainer config={freqChartConfig} className="h-[120px] w-full">
            <BarChart data={weeklyFrequency} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              />
              <YAxis domain={[0, 7]} hide />
              <Bar
                dataKey="days"
                isAnimationActive={false}
                fill="var(--primary)"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </div>
      </section>

      <section className="px-6 pt-4">
        <button
          type="button"
          onClick={onOpenRecap}
          className="flex w-full items-center gap-4 rounded-[32px] p-5 text-left glass-panel transition-transform active:scale-[0.99]"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-secondary">
            {recapAvailable ? <Trophy className="h-5 w-5" strokeWidth={2.2} /> : <Lock className="h-5 w-5" strokeWidth={2.2} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-[15px] font-semibold text-foreground">{t("analytics.recapMockCta")}</span>
              <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-foreground">
                {t("gate.recapComingSoonTitle")}
              </span>
            </span>
            <span className="mt-0.5 block text-[13px] leading-5 text-muted-foreground">
              {recapAvailable ? t("analytics.recapMockAvailableHint") : t("analytics.recapMockLockedHint")}
            </span>
          </span>
        </button>
      </section>
    </div>
  )
}
