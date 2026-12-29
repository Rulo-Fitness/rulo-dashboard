/** 1 bajo, 2 medio, 3 alto. */
export type Effort = 1 | 2 | 3;

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: number;
  weight: number;
  effort?: Effort | null;
}

export interface TrainingSession {
  id: string;
  date: string;
  name: string;
  exercises: Exercise[];
}

export interface Meal {
  id: string;
  date: string;
  name: string;
  time: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2);
}

// Training Sessions
export function getTrainingSessions(): TrainingSession[] {
  if (typeof window === 'undefined') return [];
  const data = localStorage.getItem('fittrack-training');
  return data ? JSON.parse(data) : [];
}

export function saveTrainingSession(session: Omit<TrainingSession, 'id'>): TrainingSession {
  const sessions = getTrainingSessions();
  const newSession = { ...session, id: generateId() };
  sessions.unshift(newSession);
  localStorage.setItem('fittrack-training', JSON.stringify(sessions));
  return newSession;
}

export function updateTrainingSession(session: TrainingSession): void {
  const sessions = getTrainingSessions();
  const index = sessions.findIndex((s) => s.id === session.id);
  if (index === -1) return;
  sessions[index] = session;
  localStorage.setItem('fittrack-training', JSON.stringify(sessions));
}

export function deleteTrainingSession(id: string): void {
  const sessions = getTrainingSessions().filter((s) => s.id !== id);
  localStorage.setItem('fittrack-training', JSON.stringify(sessions));
}

/** Reemplaza todas las sesiones (p. ej. tras sincronizar desde la API). */
export function setTrainingSessions(sessions: TrainingSession[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("fittrack-training", JSON.stringify(sessions));
}

// Individual exercise helpers
export function addExerciseToDate(date: string, exercise: Omit<Exercise, 'id'>): void {
  const sessions = getTrainingSessions();
  const existing = sessions.find((s) => s.date === date);
  const newEx = { ...exercise, id: generateId() };
  if (existing) {
    existing.exercises.push(newEx);
    localStorage.setItem('fittrack-training', JSON.stringify(sessions));
  } else {
    saveTrainingSession({ name: 'workout', date, exercises: [newEx] });
  }
}

export function updateExercise(date: string, exercise: Exercise): void {
  const sessions = getTrainingSessions();
  for (const s of sessions) {
    const idx = s.exercises.findIndex((e) => e.id === exercise.id);
    if (idx !== -1) {
      s.exercises[idx] = exercise;
      localStorage.setItem('fittrack-training', JSON.stringify(sessions));
      return;
    }
  }
}

export function deleteExercise(exerciseId: string): void {
  const sessions = getTrainingSessions();
  for (const s of sessions) {
    const idx = s.exercises.findIndex((e) => e.id === exerciseId);
    if (idx !== -1) {
      s.exercises.splice(idx, 1);
      if (s.exercises.length === 0) {
        const filtered = sessions.filter((ss) => ss.id !== s.id);
        localStorage.setItem('fittrack-training', JSON.stringify(filtered));
      } else {
        localStorage.setItem('fittrack-training', JSON.stringify(sessions));
      }
      return;
    }
  }
}

export function getExercisesForDate(date: string): Exercise[] {
  return getTrainingSessions()
    .filter((s) => s.date === date)
    .flatMap((s) => s.exercises);
}

// Meals
export function setMeals(meals: Meal[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('fittrack-meals', JSON.stringify(meals));
}

export function getMeals(): Meal[] {
  if (typeof window === 'undefined') return [];
  const data = localStorage.getItem('fittrack-meals');
  return data ? JSON.parse(data) : [];
}

export function saveMeal(meal: Omit<Meal, 'id'>): Meal {
  const meals = getMeals();
  const newMeal = { ...meal, id: generateId() };
  meals.unshift(newMeal);
  localStorage.setItem('fittrack-meals', JSON.stringify(meals));
  return newMeal;
}

export function updateMeal(meal: Meal): void {
  const meals = getMeals();
  const index = meals.findIndex((m) => m.id === meal.id);
  if (index === -1) return;
  meals[index] = meal;
  localStorage.setItem('fittrack-meals', JSON.stringify(meals));
}

export function deleteMeal(id: string): void {
  const meals = getMeals().filter((m) => m.id !== id);
  localStorage.setItem('fittrack-meals', JSON.stringify(meals));
}

// Fecha en hora local (YYYY-MM-DD) para que "hoy" coincida con Argentina / zona del usuario
export function toLocalDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Stats helpers — usan hora local, no UTC
export function getTodayString(): string {
  return toLocalDateString(new Date());
}

export function getTodayMeals(): Meal[] {
  const today = getTodayString();
  return getMeals().filter((m) => m.date === today);
}

export function getTodaySessions(): TrainingSession[] {
  const today = getTodayString();
  return getTrainingSessions().filter((s) => s.date === today);
}

export function getWeekSessions(): TrainingSession[] {
  const now = new Date();
  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = toLocalDateString(weekAgo);
  return getTrainingSessions().filter((s) => s.date >= weekAgoStr);
}

export function getWeekMeals(): Meal[] {
  const now = new Date();
  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = toLocalDateString(weekAgo);
  return getMeals().filter((m) => m.date >= weekAgoStr);
}

// Profile
export type Sex = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "high" | "very_high";
export type Goal = "lose_fat" | "maintain" | "gain_mass";

export interface UserProfile {
  name: string;
  age: number;
  sex: Sex;
  weight: number; // kg
  height: number; // cm
  activityLevel: ActivityLevel;
  goal: Goal;
  weeklyRateKg: number; // kg por semana (ej. 0.25, 0.5, 1)
  calorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
}

const defaultProfile: UserProfile = {
  name: '',
  age: 0,
  sex: "male",
  weight: 0,
  height: 0,
  activityLevel: "moderate",
  goal: "maintain",
  weeklyRateKg: 0.25,
  calorieGoal: 2000,
  proteinGoal: 150,
  carbsGoal: 250,
  fatGoal: 65,
};

export function getProfile(): UserProfile {
  if (typeof window === 'undefined') return defaultProfile;
  const data = localStorage.getItem('fittrack-profile');
  return data ? { ...defaultProfile, ...JSON.parse(data) } : defaultProfile;
}

export function saveProfile(profile: UserProfile): void {
  localStorage.setItem('fittrack-profile', JSON.stringify(profile));
}

export function clearAllData(): void {
  localStorage.removeItem('fittrack-training');
  localStorage.removeItem('fittrack-meals');
  localStorage.removeItem('fittrack-profile');
}
