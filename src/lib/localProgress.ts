// Local persistence and analytics for demo/offline mode
// Stores per-user, per-day workout and nutrition progress in localStorage

type ExerciseLike = {
  id: string;
  name: string;
  type: string;
  sets: number;
  reps: string;
  completed: boolean;
  calories: number;
};

type MealLike = {
  id: string;
  name: string;
  type: string;
  time: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  consumed: boolean;
  description: string;
};

type DayRecord = {
  workout?: {
    caloriesBurned: number;
    exercisesCompleted: number;
    totalExercises: number;
    signature: string; // goal + accident hash
  };
  nutrition?: {
    caloriesConsumed: number;
    protein: number;
    carbs: number;
    fats: number;
    mealsLogged: number;
    totalMeals: number;
    signature: string; // goal + allergies hash
  };
};

type History = Record<string, DayRecord>; // key: YYYY-MM-DD

// Format YYYY-MM-DD using local time (avoids UTC shift issues)
const fmtLocal = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
const todayKey = () => fmtLocal(new Date());

const getUserKey = () => {
  try {
    const raw = localStorage.getItem("userData");
    if (raw) {
      const u = JSON.parse(raw);
      return u?.id || u?.email || "demo-user";
    }
  } catch (e) {
    // ignore parse errors and fall back to demo user
  }
  return "demo-user";
};

const kHistory = () => `vigor:${getUserKey()}:history`;
const kWorkoutToday = () => `vigor:${getUserKey()}:workout:${todayKey()}`;
const kMealsToday = () => `vigor:${getUserKey()}:meals:${todayKey()}`;
const kWorkoutBaseToday = () => `vigor:${getUserKey()}:workoutBase:${todayKey()}`;

export const getWorkoutBaseToday = (): number => {
  try {
    const raw = localStorage.getItem(kWorkoutBaseToday());
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
};

export const setWorkoutBaseToday = (val: number) => {
  try {
    const v = Math.max(0, Math.round(val));
    localStorage.setItem(kWorkoutBaseToday(), String(v));
  } catch {
    // ignore
  }
};

export const loadSavedWorkoutToday = <T extends ExerciseLike>(expectedSignature: string): { signature: string; exercises: T[] } | null => {
  try {
    const raw = localStorage.getItem(kWorkoutToday());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.signature !== expectedSignature) return null;
    return { signature: parsed.signature, exercises: parsed.exercises as T[] };
  } catch {
    return null;
  }
};

export const saveWorkoutToday = <T extends ExerciseLike>(exercises: T[], signature: string) => {
  const exercisesCompleted = exercises.filter(e => e.completed).length;
  const baseCalories = exercises.filter(e => e.completed).reduce((s, e) => s + (e.calories || 0), 0);
  // Scale calories by workout count: +10% per additional completed exercise, capped at 1.5x
  const multiplier = Math.min(1.5, 1 + 0.1 * Math.max(0, exercisesCompleted - 1));
  const planCaloriesBurned = Math.round(baseCalories * multiplier);
  const base = getWorkoutBaseToday();
  const totalCaloriesBurned = Math.max(0, base + planCaloriesBurned);
  const totalExercises = exercises.length;
  // Save detailed day state
  localStorage.setItem(kWorkoutToday(), JSON.stringify({ signature, exercises }));
  // Update history
  const history: History = JSON.parse(localStorage.getItem(kHistory()) || '{}');
  const day = todayKey();
  history[day] = history[day] || {};
  history[day].workout = { caloriesBurned: totalCaloriesBurned, exercisesCompleted, totalExercises, signature };
  localStorage.setItem(kHistory(), JSON.stringify(history));
  // Notify listeners (e.g., Dashboard) that workout was updated
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      const evt = new CustomEvent('vigor:workout-updated', {
        detail: { date: day, caloriesBurned: totalCaloriesBurned, exercisesCompleted, totalExercises }
      });
      window.dispatchEvent(evt);
    }
  } catch {
    // ignore dispatch failures
  }
  return { caloriesBurned: totalCaloriesBurned, exercisesCompleted, totalExercises };
};

export const loadSavedMealsToday = <T extends MealLike>(expectedSignature: string): { signature: string; meals: T[] } | null => {
  try {
    const raw = localStorage.getItem(kMealsToday());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.signature !== expectedSignature) return null;
    return { signature: parsed.signature, meals: parsed.meals as T[] };
  } catch {
    return null;
  }
};

export const saveMealsToday = <T extends MealLike>(meals: T[], signature: string) => {
  const consumed = meals.filter(m => m.consumed);
  const caloriesConsumed = consumed.reduce((s, m) => s + (m.calories || 0), 0);
  const protein = consumed.reduce((s, m) => s + (m.protein || 0), 0);
  const carbs = consumed.reduce((s, m) => s + (m.carbs || 0), 0);
  const fats = consumed.reduce((s, m) => s + (m.fats || 0), 0);
  const mealsLogged = consumed.length;
  const totalMeals = meals.length;
  // Save detailed day state
  localStorage.setItem(kMealsToday(), JSON.stringify({ signature, meals }));
  // Update history
  const history: History = JSON.parse(localStorage.getItem(kHistory()) || '{}');
  const day = todayKey();
  history[day] = history[day] || {};
  history[day].nutrition = { caloriesConsumed, protein, carbs, fats, mealsLogged, totalMeals, signature };
  localStorage.setItem(kHistory(), JSON.stringify(history));
  // Notify listeners (e.g., Dashboard) that meals were updated
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      const evt = new CustomEvent('vigor:meals-updated', {
        detail: { date: day, caloriesConsumed, protein, carbs, fats, mealsLogged, totalMeals }
      });
      window.dispatchEvent(evt);
    }
  } catch (e) {
    // ignore dispatch failures in non-browser environments
  }
  return { caloriesConsumed, protein, carbs, fats, mealsLogged, totalMeals };
};

export const getTodayTotals = () => {
  const history: History = JSON.parse(localStorage.getItem(kHistory()) || '{}');
  const today = history[todayKey()] || {};
  const caloriesBurned = today.workout?.caloriesBurned || 0;
  const caloriesConsumed = today.nutrition?.caloriesConsumed || 0;
  const workoutCompleted = (today.workout?.exercisesCompleted || 0) > 0;
  return { caloriesBurned, caloriesConsumed, workoutCompleted };
};

export const getMonthlyWorkoutCount = (date = new Date()) => {
  const history: History = JSON.parse(localStorage.getItem(kHistory()) || '{}');
  const monthPrefix = date.toISOString().slice(0, 7); // YYYY-MM
  return Object.entries(history)
    .filter(([day]) => day.startsWith(monthPrefix))
    .reduce((count, [, rec]) => count + ((rec.workout?.exercisesCompleted || 0) > 0 ? 1 : 0), 0);
};

export const getWeeklyCalories = (days = 7) => {
  const history: History = JSON.parse(localStorage.getItem(kHistory()) || '{}');
  const out: Array<{ date: string; caloriesBurned: number; caloriesConsumed: number; netCalories: number }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = fmtLocal(d);
    const rec = history[key] || {};
    const burned = rec.workout?.caloriesBurned || 0;
    const consumed = rec.nutrition?.caloriesConsumed || 0;
    out.push({ date: key, caloriesBurned: burned, caloriesConsumed: consumed, netCalories: consumed - burned });
  }
  return out;
};

export const getWorkoutProgressMonths = (months = 6) => {
  const history: History = JSON.parse(localStorage.getItem(kHistory()) || '{}');
  const now = new Date();
  const results: Array<{ month: string; totalWorkouts: number; totalCaloriesBurned: number; averageDuration: number }> = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const prefix = d.toISOString().slice(0, 7);
    let workouts = 0;
    let calories = 0;
    let days = 0;
    Object.entries(history).forEach(([day, rec]) => {
      if (day.startsWith(prefix)) {
        days += 1;
        if ((rec.workout?.exercisesCompleted || 0) > 0) workouts += 1;
        calories += rec.workout?.caloriesBurned || 0;
      }
    });
    results.push({ month: prefix, totalWorkouts: workouts, totalCaloriesBurned: calories, averageDuration: 0 });
  }
  return results;
};
