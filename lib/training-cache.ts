import type { RoutineDay } from "@/lib/api"
import type { Exercise, TrainingSession } from "@/lib/storage"

/**
 * Lo último que devolvió la API, en memoria y por usuario. Permite mostrar una pestaña o un día al instante
 * mientras se vuelve a pedir, en vez de vaciar la pantalla en cada cambio.
 */
const sessionsByUser = new Map<string, TrainingSession[]>()
const routineByUser = new Map<string, RoutineDay[]>()

const HAS_ROUTINE_KEY = "rulo-has-routine"

export const getCachedSessions = (userId: string | undefined) => (userId ? sessionsByUser.get(userId) ?? null : null)

/** Guarda y devuelve lo que hay que mostrar. La API da [] también cuando falla: eso no pisa datos ya cargados. */
export function cacheSessions(userId: string, sessions: TrainingSession[]): TrainingSession[] {
  const previous = sessionsByUser.get(userId)
  if (sessions.length === 0 && previous?.length) return previous
  sessionsByUser.set(userId, sessions)
  return sessions
}

/** Ejercicios de un día según el historial en memoria. null = todavía no hay historial. */
export function getCachedDay(userId: string | undefined, date: string): Exercise[] | null {
  const sessions = getCachedSessions(userId)
  return sessions ? sessions.find((s) => s.date === date)?.exercises ?? [] : null
}

/** Refleja en el historial los cambios hechos a mano en un día. */
export function cacheDay(userId: string, date: string, exercises: Exercise[]) {
  const sessions = sessionsByUser.get(userId)
  if (!sessions) return
  const current = sessions.find((s) => s.date === date)
  if (current?.exercises === exercises) return
  const rest = sessions.filter((s) => s.date !== date)
  if (exercises.length > 0) {
    rest.push({ id: current?.id ?? exercises[0].id, name: current?.name ?? "workout", date, exercises })
    rest.sort((a, b) => b.date.localeCompare(a.date))
  }
  sessionsByUser.set(userId, rest)
}

export const getCachedRoutine = (userId: string | undefined) => (userId ? routineByUser.get(userId) ?? null : null)

export function cacheRoutine(userId: string, routine: RoutineDay[]): RoutineDay[] {
  const previous = routineByUser.get(userId)
  if (routine.length === 0 && previous?.length) return previous
  routineByUser.set(userId, routine)
  try {
    if (routine.length > 0) localStorage.setItem(HAS_ROUTINE_KEY, userId)
  } catch {
    // Sin almacenamiento: solo se pierde la reserva de lugar en la próxima apertura.
  }
  return routine
}

/** Si la última vez este usuario tenía rutina: alcanza para reservarle el lugar al selector mientras carga. */
export function hadRoutine(userId: string | undefined): boolean {
  try {
    return Boolean(userId) && localStorage.getItem(HAS_ROUTINE_KEY) === userId
  } catch {
    return false
  }
}

/** La misma lista en el orden que ya estaba en pantalla, para que las filas no se reacomoden al refrescar. */
export function keepOrder(previous: Exercise[], next: Exercise[]): Exercise[] {
  const place = new Map(previous.map((ex, i) => [ex.id, i]))
  if (!next.some((ex) => place.has(ex.id))) return next
  return [...next].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || 0)
}
