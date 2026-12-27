"use client"

import { useEffect, useLayoutEffect, useMemo, useState, useRef } from "react"
import {
  getExercisesForDate,
  getTrainingSessions,
  addExerciseToDate,
  updateExercise,
  deleteExercise,
  getTodayString,
  toLocalDateString,
  type Exercise,
  type TrainingSession,
} from "@/lib/storage"
import { useAuth } from "@/lib/auth-context"
import {
  fetchWorkoutLogsForDate,
  fetchWorkoutLogsByRange,
  fetchRoutine,
  createWorkoutLog,
  updateWorkoutLog,
  deleteWorkoutLog,
  saveWorkoutLogsOrder,
  type RoutineDay,
} from "@/lib/api"
import {
  cacheDay,
  cacheRoutine,
  cacheSessions,
  getCachedDay,
  getCachedRoutine,
  getCachedSessions,
  hadRoutine,
  keepOrder,
} from "@/lib/training-cache"
import { ExerciseListSkeleton, SkeletonBlock } from "@/components/skeleton-block"
import { useI18n } from "@/lib/i18n"
import { useSubscription } from "@/lib/hooks/use-subscription"
import { Plus, ArrowLeft, Check, X } from "lucide-react"
import { DeleteConfirmSheet, SwipeActionRow } from "@/components/swipe-action-row"
import { ReorderableList } from "@/components/reorderable-list"
import { GlassStage } from "@/components/glass-stage"
import { WeekCard } from "@/components/week-card"
import { GlassButton } from "@/components/liquid-glass/glass-button"
import { GlassSelect } from "@/components/liquid-glass/glass-select"
import { BicepStatic } from "@/components/ui/bicep-static"
import { groupExercises, type ExerciseGroup } from "@/lib/exercise-groups"
import {
  buildExerciseCatalog,
  searchExercises,
  type ExerciseSuggestion,
  type SetValues,
} from "@/lib/exercise-suggestions"
import { TrainingMirrorCard, type MirrorSource } from "@/components/training-mirror-card"

/** Desde cuándo se busca historial para sugerir ejercicios (anterior a cualquier registro). */
const HISTORY_START = "2000-01-01"

/** Días hacia atrás donde buscamos el mismo día de la semana, del más reciente al más viejo. */
const MIRROR_OFFSETS = [-7, -14, -21, -28]

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00")
  d.setDate(d.getDate() + days)
  return toLocalDateString(d)
}

/** Rutina espejo desde localStorage: primer día candidato (del más reciente al más viejo) con ejercicios. */
type Mirror = { source: MirrorSource; exercises: Exercise[] }

function findLocalMirror(dateStr: string): Mirror | null {
  for (const offset of MIRROR_OFFSETS) {
    const sourceDate = shiftDate(dateStr, offset)
    const exercises = getExercisesForDate(sourceDate)
    if (exercises.length > 0) return { source: { type: "date", date: sourceDate }, exercises }
  }
  return null
}

type SwipeTarget =
  | { type: "single"; id: string }
  | { type: "variant"; id: string }
  | { type: "header"; key: string }

function swipeTargetEquals(a: SwipeTarget | null, b: SwipeTarget): boolean {
  if (!a || a.type !== b.type) return false
  if (b.type === "header") return a.type === "header" && a.key === b.key
  return (a.type === "single" || a.type === "variant") && a.id === (b as { id: string }).id
}

interface TrainingViewProps {
  onUpdate: () => void
  onAddPanelChange?: (open: boolean) => void
}

export function TrainingView({ onUpdate, onAddPanelChange }: TrainingViewProps) {
  const { t, locale } = useI18n()
  const { user } = useAuth()
  const { isActive: subActive } = useSubscription()
  const [selectedDate, setSelectedDate] = useState(getTodayString())
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null)
  const [renamingGroup, setRenamingGroup] = useState<ExerciseGroup | null>(null)
  const [deletingExerciseId, setDeletingExerciseId] = useState<string | null>(null)
  const [pendingDeleteGroup, setPendingDeleteGroup] = useState<ExerciseGroup | null>(null)
  const [openSwipe, setOpenSwipe] = useState<SwipeTarget | null>(null)
  const [detailGroupKey, setDetailGroupKey] = useState<string | null>(null)
  const [addFormKey, setAddFormKey] = useState(0)
  // Rutina por día tipo del usuario. null = todavía cargando; [] = no tiene rutina.
  const [routine, setRoutine] = useState<RoutineDay[] | null>(() => getCachedRoutine(user?.id))
  // Ejercicios sugeridos como placeholder: el día tipo elegido o, sin rutina, el mismo día de la semana anterior.
  const [mirror, setMirror] = useState<Mirror | null>(null)
  // Todos los entrenos, de más reciente a más viejo: marcan la semana y alimentan las sugerencias del formulario.
  const [history, setHistory] = useState<TrainingSession[]>(() => getCachedSessions(user?.id) ?? [])
  const [mirrorPendingKeys, setMirrorPendingKeys] = useState<Set<string>>(new Set())
  const [mirrorAddAllPending, setMirrorAddAllPending] = useState(false)
  const [mirrorDraft, setMirrorDraft] = useState<Exercise | null>(null)
  // Fantasmas guardados con otro nombre desde el formulario: se ocultan hasta que el día vuelva a vaciarse.
  const [consumedMirrorIds, setConsumedMirrorIds] = useState<Set<string>>(new Set())
  // Día cuyo listado real ya está cargado — hasta entonces no se sabe si está vacío.
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const mirrorLookupRef = useRef<string | null>(null)
  // Los órdenes se guardan de a uno: si se reordena rápido, gana siempre el último.
  const orderSaves = useRef<Promise<unknown>>(Promise.resolve())

  const groups = useMemo(() => groupExercises(exercises), [exercises])
  const exerciseCatalog = useMemo(
    () => buildExerciseCatalog(history.filter((s) => s.date < selectedDate), routine ?? []),
    [history, routine, selectedDate]
  )
  // El día a la vista se decide por su lista actual, que ya refleja lo recién agregado o borrado.
  const trainedDates = useMemo(() => {
    const dates = new Set(history.map((s) => s.date))
    if (exercises.length > 0) dates.add(selectedDate)
    else dates.delete(selectedDate)
    return dates
  }, [history, exercises.length, selectedDate])
  const detailGroup = detailGroupKey ? groups.find((g) => g.key === detailGroupKey) ?? null : null

  // Los fantasmas de un ejercicio que ya está registrado hoy no se muestran (evita duplicarlo).
  const mirrorGroups = useMemo(() => {
    if (!mirror) return []
    const realNames = new Set(groups.map((g) => g.key))
    return groupExercises(mirror.exercises.filter((ex) => !consumedMirrorIds.has(ex.id))).filter(
      (g) => !realNames.has(g.key)
    )
  }, [mirror, groups, consumedMirrorIds])

  // Close the detail screen once its group no longer exists (e.g. all sets deleted).
  useEffect(() => {
    if (detailGroupKey && !groups.some((g) => g.key === detailGroupKey)) {
      setDetailGroupKey(null)
    }
  }, [detailGroupKey, groups])

  const openForm = (ex: Exercise | null = null) => {
    if (!ex) setAddFormKey((k) => k + 1)
    setEditingExercise(ex)
    setRenamingGroup(null)
    setMirrorDraft(null)
    setShowForm(true)
  }

  const openRenameGroup = (group: ExerciseGroup) => {
    setRenamingGroup(group)
    setEditingExercise(null)
    setMirrorDraft(null)
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingExercise(null)
    setRenamingGroup(null)
    setMirrorDraft(null)
  }

  // Hide the bottom nav whenever any full-screen panel (form or group detail) is open.
  useEffect(() => {
    onAddPanelChange?.(showForm || detailGroupKey !== null)
  }, [showForm, detailGroupKey, onAddPanelChange])

  useEffect(() => {
    setRoutine(user?.id ? getCachedRoutine(user.id) : [])
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) {
      setHistory(
        getTrainingSessions()
          .sort((a, b) => b.date.localeCompare(a.date))
      )
      return
    }
    let cancelled = false
    void fetchWorkoutLogsByRange(user.id, HISTORY_START, getTodayString()).then((sessions) => {
      if (!cancelled) setHistory(cacheSessions(user.id, sessions))
    })
    return () => {
      cancelled = true
    }
  }, [user?.id, selectedDate])

  // Se vuelve a pedir al cambiar de fecha: los pesos salen de lo último registrado antes de ese día.
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    void fetchRoutine(user.id, selectedDate).then((days) => {
      if (!cancelled) setRoutine(cacheRoutine(user.id, days))
    })
    return () => {
      cancelled = true
    }
  }, [user?.id, selectedDate])

  // Antes de pintar: si el día ya está en memoria se muestra directo, sin pasar por la carga.
  useLayoutEffect(() => {
    // Al cambiar de día se descarta el espejo anterior y se vuelve a habilitar la búsqueda.
    setMirror(null)
    setMirrorPendingKeys(new Set())
    setMirrorAddAllPending(false)
    setConsumedMirrorIds(new Set())
    const cached = getCachedDay(user?.id, selectedDate)
    setExercises(cached ?? [])
    setLoadedDate(cached ? selectedDate : null)
    mirrorLookupRef.current = null

    if (!user?.id) {
      setExercises(getExercisesForDate(selectedDate))
      setLoadedDate(selectedDate)
      return
    }
    let cancelled = false
    fetchWorkoutLogsForDate(user.id, selectedDate)
      .then((list) => {
        if (!cancelled) {
          setExercises((prev) => keepOrder(prev, list))
          setLoadedDate(selectedDate)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setExercises(getExercisesForDate(selectedDate))
          setLoadedDate(selectedDate)
        }
      })
    return () => {
      cancelled = true
    }
  }, [user?.id, selectedDate])

  // Lo agregado, editado o borrado en el día queda reflejado en el historial en memoria.
  useEffect(() => {
    if (user?.id && loadedDate === selectedDate) cacheDay(user.id, selectedDate, exercises)
  }, [user?.id, loadedDate, selectedDate, exercises])

  // Cada vez que el día queda vacío (al abrirlo o tras borrar todo) se ofrece la rutina espejo completa.
  // Con rutina cargada no hay búsqueda automática: el usuario elige el día tipo.
  useEffect(() => {
    if (loadedDate !== selectedDate || exercises.length > 0) return
    // Día vacío ⇒ todos los fantasmas vuelven a estar disponibles.
    setConsumedMirrorIds((prev) => (prev.size === 0 ? prev : new Set()))
    if (routine === null || routine.length > 0) return
    // La rutina de origen se busca una sola vez por día; después se reusa la que ya está en memoria.
    if (mirrorLookupRef.current === selectedDate) return
    mirrorLookupRef.current = selectedDate

    if (!user?.id) {
      setMirror(findLocalMirror(selectedDate))
      return
    }
    let cancelled = false
    // Un solo request cubre los cuatro candidatos (-7, -14, -21, -28).
    fetchWorkoutLogsByRange(
      user.id,
      shiftDate(selectedDate, MIRROR_OFFSETS[MIRROR_OFFSETS.length - 1]),
      shiftDate(selectedDate, MIRROR_OFFSETS[0])
    )
      .then((sessions) => {
        if (cancelled) return
        const candidates = new Set(MIRROR_OFFSETS.map((offset) => shiftDate(selectedDate, offset)))
        // fetchWorkoutLogsByRange devuelve las sesiones de más reciente a más vieja.
        const match = sessions.find((s) => candidates.has(s.date) && s.exercises.length > 0)
        if (match) setMirror({ source: { type: "date", date: match.date }, exercises: match.exercises })
      })
      .catch(() => {
        // Sin espejo disponible: queda el estado vacío de siempre.
      })
    return () => {
      cancelled = true
    }
  }, [loadedDate, selectedDate, exercises.length, user?.id, routine])

  const dayLoading = loadedDate !== selectedDate
  const selectedRoutineDay = mirror?.source.type === "routine" ? mirror.source.day : null

  const selectRoutineDay = (day: string | null) => {
    const routineDay = routine?.find((r) => r.day === day)
    if (!routineDay) return
    setConsumedMirrorIds(new Set())
    setMirror({ source: { type: "routine", day: routineDay.day }, exercises: routineDay.exercises })
  }

  const refresh = (): Promise<void> => {
    if (user?.id) {
      return fetchWorkoutLogsForDate(user.id, selectedDate)
        .then((list) => {
          setExercises((prev) => keepOrder(prev, list))
          onUpdate()
        })
        .catch(() => setExercises(getExercisesForDate(selectedDate)))
    }
    setExercises(getExercisesForDate(selectedDate))
    onUpdate()
    return Promise.resolve()
  }

  /**
   * Registra variantes del espejo en el día actual. Los ids del espejo son de la rutina o de otro día:
   * siempre se crean filas nuevas, nunca se actualizan las viejas.
   */
  const acceptMirrorVariants = async (variants: Exercise[]): Promise<void> => {
    if (variants.length === 0) return
    if (user?.id) {
      const results = await Promise.all(
        variants.map((v) =>
          createWorkoutLog(user.id, {
            date: selectedDate,
            name: v.name,
            sets: v.sets,
            reps: v.reps,
            weight: v.weight,
          })
        )
      )
      const created = results.filter((r) => r !== null)
      if (created.length > 0) {
        setExercises((prev) => [
          ...prev,
          ...created.map((row) => ({
            id: row.id,
            name: row.name ?? "",
            sets: row.sets ?? 0,
            reps: row.reps ?? 0,
            weight: row.weight ?? 0,
          })),
        ])
        onUpdate()
      }
      // Los fantasmas aceptados desaparecen solos: ya existe un ejercicio con ese nombre en el día.
      if (results.some((r) => r === null)) await refresh()
      return
    }
    for (const v of variants) {
      addExerciseToDate(selectedDate, { name: v.name, sets: v.sets, reps: v.reps, weight: v.weight })
    }
    await refresh()
  }

  const handleAcceptMirrorGroup = async (group: ExerciseGroup) => {
    setMirrorPendingKeys((prev) => new Set(prev).add(group.key))
    try {
      await acceptMirrorVariants(group.variants)
    } finally {
      setMirrorPendingKeys((prev) => {
        const next = new Set(prev)
        next.delete(group.key)
        return next
      })
    }
  }

  const handleAcceptMirrorAll = async () => {
    setMirrorAddAllPending(true)
    try {
      await acceptMirrorVariants(mirrorGroups.flatMap((g) => g.variants))
    } finally {
      setMirrorAddAllPending(false)
    }
  }

  /** Oculta un fantasma guardado con otro nombre (el filtro por nombre no alcanza para taparlo). */
  const consumeMirrorId = (id: string) => {
    setConsumedMirrorIds((prev) => new Set(prev).add(id))
  }

  /** Abre el formulario precargado con una fila del espejo (sin id ⇒ el submit crea una fila nueva). */
  const openMirrorDraft = (ex: Exercise) => {
    setEditingExercise(null)
    setRenamingGroup(null)
    setMirrorDraft(ex)
    setShowForm(true)
  }

  /** Guarda los cambios de una serie. Devuelve si quedó guardado. */
  const saveEditedExercise = async (exercise: Exercise): Promise<boolean> => {
    if (user?.id) {
      const { id, ...body } = exercise
      if (!(await updateWorkoutLog(id, body))) return false
      setExercises((prev) => prev.map((ex) => (ex.id === id ? exercise : ex)))
      onUpdate()
    } else {
      updateExercise(selectedDate, exercise)
      void refresh()
    }
    return true
  }

  /**
   * Crea una fila por cada serie, en orden, todas con el mismo nombre. Corta en el primer fallo y
   * devuelve cuántas guardó, para que el formulario deje solo las pendientes y reintentar no duplique.
   */
  const saveNewExercise = async (name: string, rows: SetValues[]): Promise<number> => {
    if (user?.id) {
      let saved = 0
      for (const row of rows) {
        const created = await createWorkoutLog(user.id, { date: selectedDate, name, ...row })
        if (!created) break
        saved++
        setExercises((prev) => [...prev, { id: created.id, name, ...row }])
      }
      if (saved > 0) onUpdate()
      if (saved < rows.length) return saved
    } else {
      for (const row of rows) addExerciseToDate(selectedDate, { name, ...row })
      void refresh()
    }
    if (mirrorDraft) consumeMirrorId(mirrorDraft.id)
    return rows.length
  }

  const handleDeleteConfirm = async (exId: string) => {
    setDeletingExerciseId(null)
    setOpenSwipe(null)
    if (user?.id) {
      const previous = exercises.filter((e) => e.id !== exId)
      setExercises(previous)
      onUpdate()
      const ok = await deleteWorkoutLog(exId)
      if (!ok) {
        await refresh()
      }
    } else {
      deleteExercise(exId)
      refresh()
    }
  }

  const handleDeleteGroupConfirm = async (group: ExerciseGroup) => {
    setPendingDeleteGroup(null)
    setOpenSwipe(null)
    setDetailGroupKey(null)
    const ids = group.variants.map((v) => v.id)
    if (user?.id) {
      const previous = exercises.filter((e) => !ids.includes(e.id))
      setExercises(previous)
      onUpdate()
      const results = await Promise.all(ids.map((id) => deleteWorkoutLog(id)))
      if (results.some((ok) => !ok)) {
        await refresh()
      }
    } else {
      for (const id of ids) deleteExercise(id)
      refresh()
    }
  }

  /** Renombra todas las series del grupo. Devuelve si quedó guardado. */
  const handleRenameGroup = async (group: ExerciseGroup, newName: string): Promise<boolean> => {
    const trimmed = newName.trim()
    if (!trimmed || trimmed === group.displayName) return true
    // The group key is derived from the name, so keep the open detail screen in sync.
    if (detailGroupKey === group.key) setDetailGroupKey(trimmed.toLowerCase())
    if (user?.id) {
      const variantIds = new Set(group.variants.map((v) => v.id))
      setExercises((prev) =>
        prev.map((ex) => (variantIds.has(ex.id) ? { ...ex, name: trimmed } : ex))
      )
      onUpdate()
      const results = await Promise.all(
        group.variants.map((v) =>
          updateWorkoutLog(v.id, { name: trimmed, sets: v.sets, reps: v.reps, weight: v.weight })
        )
      )
      if (results.some((ok) => !ok)) {
        await refresh()
        return false
      }
    } else {
      for (const v of group.variants) {
        updateExercise(selectedDate, { ...v, name: trimmed })
      }
      void refresh()
    }
    return true
  }

  /** Cambia el orden de la lista en el momento y lo guarda; si no se pudo guardar, vuelve al anterior. */
  const handleReorder = (keys: string[]) => {
    const place = new Map(keys.map((key, i) => [key, i]))
    const reordered = [...groups]
      .sort((a, b) => (place.get(a.key) ?? keys.length) - (place.get(b.key) ?? keys.length))
      .flatMap((g) => g.variants)
    setOpenSwipe(null)
    setExercises(reordered)
    if (!user?.id) return
    const userId = user.id
    const previous = exercises
    orderSaves.current = orderSaves.current.then(async () => {
      const ok = await saveWorkoutLogsOrder(userId, reordered.map((ex) => ex.id))
      if (!ok) setExercises((current) => keepOrder(previous, current))
    })
  }

  const todayStr = getTodayString()
  const yesterdayStr = shiftDate(todayStr, -1)
  const isToday = selectedDate === todayStr
  const isYesterday = selectedDate === yesterdayStr
  const emptyTitle = isToday ? t("training.emptyTodayTitle") : t("training.emptyPastTitle")
  const emptySubtitle = isToday ? t("training.emptyTodaySubtitle") : t("training.emptyPastSubtitle")
  const pendingDeleteExercise = deletingExerciseId
    ? exercises.find((ex) => ex.id === deletingExerciseId) ?? null
    : null
  const dateLabel = isToday
    ? t("date.today")
    : isYesterday
      ? t("date.yesterday")
      : new Date(selectedDate + "T00:00:00").toLocaleDateString(locale === "es" ? "es-ES" : "en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        })

  // El borrador del espejo va sin id: el formulario lo trata como alta, no como edición.
  const formMode: "add" | "edit" | "rename" = renamingGroup
    ? "rename"
    : editingExercise
      ? "edit"
      : "add"
  const formInitial: Exercise | null = renamingGroup
    ? { id: renamingGroup.key, name: renamingGroup.displayName, sets: 0, reps: 0, weight: 0 }
    : editingExercise ?? (mirrorDraft ? { ...mirrorDraft, id: "" } : null)
  const formKey = renamingGroup
    ? `rename-${renamingGroup.key}`
    : editingExercise
      ? editingExercise.id
      : mirrorDraft
        ? `mirror-${mirrorDraft.id}`
        : `new-${addFormKey}`
  const formTitle =
    formMode === "rename"
      ? t("training.renameExercise")
      : formMode === "edit"
        ? t("training.editExercise")
        : t("training.addExercise").replace(/^\+\s*/, "")

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{t("training.title")}</h1>
        </div>
        <GlassButton
          material="tinted"
          icon={<Plus strokeWidth={3} />}
          onClick={() => openForm(null)}
          disabled={!subActive}
          aria-label={t("training.addExercise")}
          className="w-10 !px-0 bg-primary text-primary-foreground"
        />
      </div>

      {/* Full-screen form — slides from right */}
      <div
        className="fixed inset-0 z-50 wallpaper transition-[transform,visibility] duration-300 ease-out"
        style={{
          transform: showForm ? "translateX(0)" : "translateX(100%)",
          // Oculto de verdad al cerrarse: ver la nota sobre Safari en BottomNav.
          visibility: showForm ? "visible" : "hidden",
        }}
      >
        <div className="mx-auto flex h-full max-w-lg flex-col">
          {/* Header */}
          <header className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-3 border-b border-border">
            <button
              type="button"
              onClick={closeForm}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-foreground hover:bg-secondary active:scale-95"
              aria-label={t("profile.cancel")}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-semibold text-foreground">{formTitle}</h2>
          </header>
          {/* Form body */}
          <div className="flex-1 overflow-y-auto px-4 py-6">
            {showForm && (
              <ExerciseForm
                key={formKey}
                mode={formMode === "rename" ? "rename" : "full"}
                initial={formInitial}
                catalog={exerciseCatalog}
                onSave={async (data) => {
                  if (renamingGroup) {
                    return (await handleRenameGroup(renamingGroup, data.name)) ? 1 : 0
                  }
                  if (data.id) {
                    return (await saveEditedExercise({ id: data.id, name: data.name, ...data.rows[0] })) ? 1 : 0
                  }
                  return saveNewExercise(data.name, data.rows)
                }}
                onCancel={closeForm}
                hideHeader
              />
            )}
          </div>
        </div>
      </div>

      {/* Detalle del grupo — pantalla para gestionar cada serie */}
      <div
        className="fixed inset-0 z-40 wallpaper transition-[transform,visibility] duration-300 ease-out"
        style={{
          transform: detailGroup ? "translateX(0)" : "translateX(100%)",
          // Oculto de verdad al cerrarse: ver la nota sobre Safari en BottomNav.
          visibility: detailGroup ? "visible" : "hidden",
        }}
      >
        <div className="mx-auto flex h-full max-w-lg flex-col">
          <header className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-3 border-b border-border">
            <button
              type="button"
              onClick={() => {
                setOpenSwipe(null)
                setDetailGroupKey(null)
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-foreground hover:bg-secondary active:scale-95"
              aria-label={t("profile.cancel")}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="flex-1 min-w-0 truncate text-lg font-semibold text-foreground">
              {detailGroup?.displayName}
            </h2>
          </header>
          <div className="flex-1 overflow-y-auto px-4 py-5">
            {detailGroup && (
              <div className=" rounded-[28px] overflow-hidden glass-panel">
                {detailGroup.variants.map((v, vIdx) => {
                  const vTarget: SwipeTarget = { type: "variant", id: v.id }
                  return (
                    <div key={v.id}>
                      {vIdx > 0 && <div className="ml-5 mr-5 h-px bg-border" />}
                      <SwipeActionRow
                        isOpen={swipeTargetEquals(openSwipe, vTarget)}
                        disabled={!subActive}
                        editLabel={t("actions.edit")}
                        deleteLabel={t("actions.delete")}
                        onOpen={() => setOpenSwipe(vTarget)}
                        onClose={() => setOpenSwipe(null)}
                        onEdit={() => {
                          setOpenSwipe(null)
                          openForm(v)
                        }}
                        onDelete={() => {
                          setOpenSwipe(null)
                          setDeletingExerciseId(v.id)
                        }}
                      >
                        <div className="px-5 py-4 min-h-[60px] flex items-center gap-4">
                          <p className="flex-1 min-w-0 text-[13px] font-medium text-muted-foreground">
                            {v.sets} {t("training.sets").toLowerCase()} · {v.reps} {t("training.reps").toLowerCase()}
                          </p>
                          <span className="shrink-0 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-bold leading-5 text-background">
                            {v.weight}{t("unit.kg")}
                          </span>
                        </div>
                      </SwipeActionRow>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <GlassStage className="-mx-6 px-6">
        <WeekCard
          selectedDate={selectedDate}
          dateLabel={dateLabel}
          trainedDates={trainedDates}
          onSelect={setSelectedDate}
        />
      </GlassStage>

      {/* Selector de día tipo de la rutina */}
      {routine === null && hadRoutine(user?.id) && <SkeletonBlock className="h-12" />}
      {routine && routine.length > 0 && (
        <GlassSelect
          tempo="quick"
          label={<span className="sr-only">{t("training.routinePick")}</span>}
          placeholder={t("training.routinePick")}
          value={selectedRoutineDay}
          onValueChange={selectRoutineDay}
          disabled={!subActive || mirrorAddAllPending}
          options={routine.map(({ day }) => ({ value: day, label: <span className="flex-1 text-center">{day}</span> }))}
          className="w-full !gap-0 [&_[data-glass-host]]:relative [&_[data-glass-host]]:justify-center [&_[data-glass-host]>svg]:absolute [&_[data-glass-host]>svg]:right-5"
        />
      )}

      {/* Área de contenido: carga, vacío o lista */}
      <div className="flex min-h-0 flex-1 flex-col">
        {dayLoading && <ExerciseListSkeleton />}

        {!dayLoading && exercises.length === 0 && mirrorGroups.length === 0 && !showForm && (
          <div className=" rounded-[32px] px-8 py-9 glass-panel text-center">
            <BicepStatic className="h-12 w-12 mx-auto mb-5 text-muted-foreground/25" />
            <p className="text-[17px] font-semibold tracking-tight text-foreground">{emptyTitle}</p>
            <p className="mx-auto mt-2 max-w-[240px] text-sm leading-5 text-muted-foreground">
              {emptySubtitle}
            </p>
          </div>
        )}

        {!dayLoading && exercises.length > 0 && (
        <ReorderableList
          items={groups}
          getKey={(group) => group.key}
          getLabel={(group) => `${t("actions.reorder")} ${group.displayName}`}
          onReorder={handleReorder}
          disabled={!subActive}
          className="relative rounded-[32px] overflow-hidden glass-panel"
          renderItem={(group, gIdx, handle) => {
            const isSingle = group.variants.length === 1
            // Barra completa cuando hay una subsección (este grupo o el anterior); si no, línea indentada.
            const prevGroup = gIdx > 0 ? groups[gIdx - 1] : null
            const fullBar = !isSingle || (prevGroup ? prevGroup.variants.length > 1 : false)
            const separatorClass = fullBar ? "h-px bg-border" : "ml-[76px] mr-5 h-px bg-border"
            // Redondear los extremos del card en la capa con transform (evita el sangrado de 1px en la esquina).
            const isFirst = gIdx === 0
            const isLast = gIdx === groups.length - 1
            if (isSingle) {
              const ex = group.variants[0]
              const target: SwipeTarget = { type: "single", id: ex.id }
              return (
                <div>
                  {gIdx > 0 && <div className={separatorClass} />}
                  <SwipeActionRow
                    className={`${isFirst ? "rounded-t-[32px]" : ""} ${isLast ? "rounded-b-[32px]" : ""}`}
                    isOpen={swipeTargetEquals(openSwipe, target)}
                    disabled={!subActive}
                    editLabel={t("actions.edit")}
                    deleteLabel={t("actions.delete")}
                    onOpen={() => setOpenSwipe(target)}
                    onClose={() => setOpenSwipe(null)}
                    onEdit={() => {
                      setOpenSwipe(null)
                      openForm(ex)
                    }}
                    onDelete={() => {
                      setOpenSwipe(null)
                      setDeletingExerciseId(ex.id)
                    }}
                  >
                    <div className="relative px-5 py-4 min-h-[68px] flex items-center gap-4">
                      {handle}
                      <div className="w-10 h-10 bg-secondary rounded-md flex items-center justify-center text-foreground shrink-0">
                        <BicepStatic className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="min-w-0 truncate text-[17px] font-medium leading-tight text-foreground">
                          {ex.name}
                        </p>
                        <p className="mt-1.5 text-[13px] font-medium text-muted-foreground">
                          {ex.sets} {t("training.sets")} · {ex.reps} {t("training.reps")}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-bold leading-5 text-background">
                        {ex.weight}{t("unit.kg")}
                      </span>
                    </div>
                  </SwipeActionRow>
                </div>
              )
            }

            const headerTarget: SwipeTarget = { type: "header", key: group.key }
            return (
              <div>
                {gIdx > 0 && <div className={separatorClass} />}
                {/* Pill principal — la única con slide: Editar, Eliminar, Ver */}
                <SwipeActionRow
                  className={isFirst ? "rounded-t-[32px]" : ""}
                  mode="actions-view"
                  isOpen={swipeTargetEquals(openSwipe, headerTarget)}
                  disabled={!subActive}
                  editLabel={t("actions.edit")}
                  deleteLabel={t("actions.delete")}
                  viewLabel={t("actions.view")}
                  onOpen={() => setOpenSwipe(headerTarget)}
                  onClose={() => setOpenSwipe(null)}
                  onEdit={() => {
                    setOpenSwipe(null)
                    openRenameGroup(group)
                  }}
                  onDelete={() => {
                    setOpenSwipe(null)
                    setPendingDeleteGroup(group)
                  }}
                  onView={() => {
                    setOpenSwipe(null)
                    setDetailGroupKey(group.key)
                  }}
                >
                  <div className="relative px-5 pt-4 pb-3 flex items-center gap-4">
                    {handle}
                    <div className="w-10 h-10 bg-secondary rounded-md flex items-center justify-center text-foreground shrink-0">
                      <BicepStatic className="h-5 w-5" />
                    </div>
                    <p className="min-w-0 flex-1 truncate text-[17px] font-medium leading-tight text-foreground">
                      {group.displayName}
                    </p>
                  </div>
                </SwipeActionRow>
                {/* Div hundido pegado debajo — solo lectura, sin slide */}
                <div className={`overflow-hidden border-t border-border/60 bg-secondary/50 ${isLast ? "rounded-b-[32px]" : ""}`}>
                  {group.variants.map((v, vIdx) => (
                    <div key={v.id}>
                      {vIdx > 0 && <div className="mx-5 h-px bg-border/40" />}
                      <button
                        type="button"
                        disabled={!subActive}
                        onClick={() => openForm(v)}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors active:bg-foreground/5 disabled:opacity-40"
                      >
                        <span className="flex-1 min-w-0 text-[13px] font-medium text-muted-foreground">
                          {v.sets} {t("training.sets").toLowerCase()} · {v.reps} {t("training.reps").toLowerCase()}
                        </span>
                        <span className="shrink-0 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-bold leading-5 text-background">
                          {v.weight}{t("unit.kg")}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )
          }}
        />
        )}

        {/* Rutina sugerida — placeholder, aún sin guardar */}
        {!dayLoading && mirror && mirrorGroups.length > 0 && !showForm && (
          <div className={exercises.length > 0 ? "mt-4" : ""}>
            <TrainingMirrorCard
              groups={mirrorGroups}
              source={mirror.source}
              targetDate={selectedDate}
              disabled={!subActive}
              pendingKeys={mirrorPendingKeys}
              addAllPending={mirrorAddAllPending}
              onAccept={(group) => void handleAcceptMirrorGroup(group)}
              onAcceptAll={() => void handleAcceptMirrorAll()}
              onEdit={openMirrorDraft}
            />
          </div>
        )}
      </div>

      <DeleteConfirmSheet
        open={Boolean(pendingDeleteExercise)}
        title={t("training.deleteExerciseConfirm")}
        itemName={pendingDeleteExercise?.name ?? ""}
        cancelLabel={t("profile.cancel")}
        confirmLabel={t("actions.delete")}
        onCancel={() => setDeletingExerciseId(null)}
        onConfirm={() => {
          if (pendingDeleteExercise) void handleDeleteConfirm(pendingDeleteExercise.id)
        }}
      />

      <DeleteConfirmSheet
        open={Boolean(pendingDeleteGroup)}
        title={t("training.deleteGroupConfirm")}
        itemName={pendingDeleteGroup?.displayName ?? ""}
        cancelLabel={t("profile.cancel")}
        confirmLabel={t("actions.delete")}
        onCancel={() => setPendingDeleteGroup(null)}
        onConfirm={() => {
          if (pendingDeleteGroup) void handleDeleteGroupConfirm(pendingDeleteGroup)
        }}
      />

    </div>
  )
}

type ExercisePayload = { id?: string; name: string; rows: SetValues[] }

/** Una fila del formulario, con los valores tal como se tipean. */
type SetRow = { key: number; sets: string; reps: string; weight: string }

/** Cuánto se ve "Guardado" antes de cerrar el formulario. */
const SAVED_VISIBLE_MS = 700

const SAVE_LABEL = {
  idle: "register.save",
  saving: "actions.saving",
  saved: "actions.saved",
  failed: "actions.saveFailed",
} as const

function parseDecimalInput(value: string) {
  const normalized = value.trim().replace(",", ".")
  if (!normalized) return 0
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function parseIntegerInput(value: string) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function ExerciseForm({
  initial,
  catalog,
  onSave,
  onCancel,
  hideHeader = false,
  mode = "full",
}: {
  initial?: Exercise | null
  catalog: ExerciseSuggestion[]
  /** Devuelve cuántas filas quedaron guardadas; el formulario conserva las que falten. */
  onSave: (data: ExercisePayload) => Promise<number>
  onCancel: () => void
  hideHeader?: boolean
  mode?: "full" | "rename"
}) {
  const { t } = useI18n()
  const formRef = useRef<HTMLFormElement>(null)
  const isEdit = Boolean(initial?.id)
  const [name, setName] = useState(initial?.name ?? "")
  const [rows, setRows] = useState<SetRow[]>([
    {
      key: 0,
      sets: initial?.sets?.toString() ?? "",
      reps: initial?.reps?.toString() ?? "",
      weight: initial?.weight?.toString() ?? "",
    },
  ])
  const nextRowKey = useRef(1)
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle")
  const busy = status === "saving" || status === "saved"

  // Series escritas a mano (o que ya venían cargadas): elegir una sugerencia no las pisa.
  const rowsEditedRef = useRef(Boolean(initial))
  const [showSuggestions, setShowSuggestions] = useState(false)
  const suggestions = useMemo(
    () => (showSuggestions ? searchExercises(catalog, name) : []),
    [showSuggestions, catalog, name]
  )

  /** Completa el nombre y, si es un alta y no se tocaron las series a mano, también las de la última vez. */
  const pickSuggestion = (suggestion: ExerciseSuggestion) => {
    setName(suggestion.name)
    setShowSuggestions(false)
    if (isEdit || mode === "rename") return
    if (rowsEditedRef.current) return
    setRows(
      suggestion.lastSets.map(({ sets, reps, weight }) => ({
        key: nextRowKey.current++,
        sets: String(sets),
        reps: String(reps),
        weight: String(weight),
      }))
    )
  }

  const editRows = (update: (prev: SetRow[]) => SetRow[]) => {
    rowsEditedRef.current = true
    setRows(update)
  }

  const updateRow = (key: number, changes: Partial<SetRow>) =>
    editRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...changes } : row)))

  const closeTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || status === "saving" || status === "saved") return
    // Las filas extra que quedaron vacías se ignoran.
    const filled = rows.filter((row, i) => i === 0 || row.sets || row.reps || row.weight)
    setStatus("saving")
    const saved = await onSave({
      ...(isEdit && initial ? { id: initial.id } : {}),
      name: name.trim(),
      rows: filled.map((row) => ({
        sets: parseIntegerInput(row.sets),
        reps: parseIntegerInput(row.reps),
        weight: parseDecimalInput(row.weight),
      })),
    })
    if (saved < filled.length) {
      if (saved > 0) setRows(filled.slice(saved))
      setStatus("failed")
      return
    }
    setStatus("saved")
    closeTimer.current = window.setTimeout(onCancel, SAVED_VISIBLE_MS)
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex flex-col gap-4"
    >
        <input
          type="text"
          placeholder={t("training.exerciseName")}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setShowSuggestions(true)
          }}
          autoComplete="off"
          className="h-12 w-full rounded-2xl bg-input px-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20"
          required
          autoFocus
        />

        {suggestions.length > 0 && (
          <ul className="overflow-hidden rounded-2xl glass-panel">
            {suggestions.map((suggestion, idx) => (
              <li key={suggestion.key} className={idx > 0 ? "border-t border-border" : ""}>
                <button
                  type="button"
                  onClick={() => pickSuggestion(suggestion)}
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left transition-colors active:bg-foreground/5"
                >
                  <span className="min-w-0 truncate text-sm font-medium text-foreground">{suggestion.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {suggestion.lastSets[0].sets}x{suggestion.lastSets[0].reps} · {suggestion.lastSets[0].weight}
                    {t("unit.kg")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {mode === "full" &&
          rows.map((row, idx) => (
            <div key={row.key} className="flex items-end gap-2">
              <div className="grid min-w-0 flex-1 grid-cols-3 gap-3">
                <div>
                  {idx === 0 && (
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("training.sets")}</p>
                  )}
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="0"
                    aria-label={`${t("training.sets")} ${idx + 1}`}
                    value={row.sets}
                    onChange={(e) => updateRow(row.key, { sets: e.target.value })}
                    min="0"
                    className="h-12 w-full rounded-2xl bg-input px-2 text-center text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20"
                  />
                </div>
                <div>
                  {idx === 0 && (
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("training.reps")}</p>
                  )}
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="0"
                    aria-label={`${t("training.reps")} ${idx + 1}`}
                    value={row.reps}
                    onChange={(e) => updateRow(row.key, { reps: e.target.value })}
                    min="0"
                    className="h-12 w-full rounded-2xl bg-input px-2 text-center text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20"
                  />
                </div>
                <div>
                  {idx === 0 && (
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("training.weightKg")}</p>
                  )}
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={`${t("training.weightKg")} ${idx + 1}`}
                    value={row.weight}
                    onChange={(e) => updateRow(row.key, { weight: e.target.value })}
                    className="h-12 w-full rounded-2xl bg-input px-2 text-center text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20"
                  />
                </div>
              </div>
              {rows.length > 1 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => editRows((prev) => prev.filter((r) => r.key !== row.key))}
                  aria-label={`${t("training.removeSet")} ${idx + 1}`}
                  className="flex h-12 w-10 shrink-0 items-center justify-center rounded-2xl text-muted-foreground transition-colors hover:bg-secondary active:scale-95"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
          ))}

        {mode === "full" && !isEdit && (
          <GlassButton
            size="lg"
            icon={<Plus strokeWidth={2.6} />}
            iconPosition="start"
            disabled={busy}
            onClick={() => editRows((prev) => [...prev, { key: nextRowKey.current++, sets: "", reps: "", weight: "" }])}
            className="w-full"
          >
            {t("training.addSet")}
          </GlassButton>
        )}

        <GlassButton
          type="submit"
          size="lg"
          material="tinted"
          disabled={!name.trim()}
          icon={status === "saved" ? <Check strokeWidth={2.6} /> : undefined}
          className="mt-2 w-full bg-primary text-primary-foreground"
        >
          {t(SAVE_LABEL[status])}
        </GlassButton>
    </form>
  )
}
