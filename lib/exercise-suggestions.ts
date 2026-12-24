import type { Exercise, TrainingSession } from "./storage"

export type SetValues = Pick<Exercise, "sets" | "reps" | "weight">

/** Ejercicio conocido del usuario, con las series de la última vez que lo hizo. */
export type ExerciseSuggestion = {
  key: string
  name: string
  timesDone: number
  lastSets: SetValues[]
}

const MAX_SUGGESTIONS = 5

/** Compara nombres sin distinguir mayúsculas, tildes ni espacios de más. */
function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
}

function groupSetsByName(exercises: Exercise[]): Map<string, { name: string; sets: SetValues[] }> {
  const groups = new Map<string, { name: string; sets: SetValues[] }>()
  for (const { name, sets, reps, weight } of exercises) {
    const key = normalizeName(name)
    if (!key) continue
    const group = groups.get(key) ?? { name: name.trim(), sets: [] }
    group.sets.push({ sets, reps, weight })
    groups.set(key, group)
  }
  return groups
}

/**
 * Catálogo de ejercicios del usuario. Espera las sesiones de más reciente a más vieja.
 * Los nombres de la rutina tienen prioridad sobre cómo se escribió en cada entreno.
 */
export function buildExerciseCatalog(
  sessions: TrainingSession[],
  routineDays: { exercises: Exercise[] }[]
): ExerciseSuggestion[] {
  const catalog = new Map<string, ExerciseSuggestion>()
  for (const session of sessions) {
    for (const [key, { name, sets }] of groupSetsByName(session.exercises)) {
      const known = catalog.get(key)
      if (known) known.timesDone++
      else catalog.set(key, { key, name, timesDone: 1, lastSets: sets })
    }
  }
  for (const { exercises } of routineDays) {
    for (const [key, { name, sets }] of groupSetsByName(exercises)) {
      const known = catalog.get(key)
      if (known) known.name = name
      else catalog.set(key, { key, name, timesDone: 0, lastSets: sets })
    }
  }
  return [...catalog.values()]
}

/** Ejercicios que contienen todas las palabras escritas; primero los que empiezan igual, después los más usados. */
export function searchExercises(catalog: ExerciseSuggestion[], query: string): ExerciseSuggestion[] {
  const normalized = normalizeName(query)
  if (!normalized) return []
  const words = normalized.split(" ")
  return catalog
    .filter(({ key }) => words.every((word) => key.includes(word)))
    .sort(
      (a, b) =>
        Number(b.key.startsWith(normalized)) - Number(a.key.startsWith(normalized)) || b.timesDone - a.timesDone
    )
    .slice(0, MAX_SUGGESTIONS)
}
