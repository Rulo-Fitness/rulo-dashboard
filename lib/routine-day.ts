import type { RoutineDay } from "@/lib/api"
import type { Exercise } from "@/lib/storage"

const nameKey = (name: string) => name.trim().toLowerCase()

/**
 * Qué día de la rutina corresponde a una fecha: si ya hay ejercicios cargados, el que más se les parece;
 * si no, por día de la semana (lunes el primero, martes el segundo...). null cuando no toca ninguno, como el domingo.
 */
export function routineDayFor(routine: RoutineDay[], date: string, exercises: Exercise[]): string | null {
  const weekday = new Date(date + "T00:00:00").getDay()
  const scheduled = weekday === 0 ? null : routine[weekday - 1]?.day ?? null
  const done = new Set(exercises.map((ex) => nameKey(ex.name)))
  const matches = (day: RoutineDay) => new Set(day.exercises.map((ex) => nameKey(ex.name)).filter((n) => done.has(n))).size

  let best = scheduled
  let most = Math.max(0, ...routine.filter(({ day }) => day === scheduled).map(matches))
  for (const day of routine) {
    const count = matches(day)
    if (count > most) {
      most = count
      best = day.day
    }
  }
  return best
}
