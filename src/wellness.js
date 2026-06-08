import { MUSCLE_ZONES } from "./bodymap.js";

/** @param {string} iso */
export function formatWellnessDate(iso) {
  if (!iso) return "—";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "short" });
}

/** @param {any[]} list @param {string} date */
export function findByDate(list, date) {
  return (Array.isArray(list) ? list : []).find((x) => x.date === date) || null;
}

/** @param {any[]} painNotes @param {string} date */
export function painForDate(painNotes, date) {
  return (Array.isArray(painNotes) ? painNotes : []).filter((p) => p.date === date);
}

export function emptyNutrition(date) {
  return {
    date,
    calories: 0,
    protein: 0,
    fat: 0,
    carbs: 0,
    waterMl: 0,
    supplements: "",
    notes: "",
  };
}

export function emptyRecovery(date) {
  return {
    date,
    sleepHours: 7,
    sleepQuality: 3,
    energyLevel: 3,
    hrv: null,
    notes: "",
  };
}

/** @param {any[]} workouts @param {string} date */
export function hasWorkoutOnDate(workouts, date) {
  return (Array.isArray(workouts) ? workouts : []).some((w) => w.date === date);
}

export const PAIN_ZONE_OPTIONS = [
  { value: "", label: "— не указана —" },
  ...Object.entries(MUSCLE_ZONES)
    .filter(([k]) => k !== "cardio")
    .map(([value, meta]) => ({ value, label: meta.label })),
];

/** @param {number} n @param {number} max */
export function qualityLabel(n, max = 5) {
  const v = Math.round(Number(n) || 0);
  if (v <= 1) return "низко";
  if (v >= max) return "отлично";
  if (v >= max - 1) return "хорошо";
  return "средне";
}

/** @param {any[]} foodEntries @param {any[]} metaRows */
export function buildNutritionDaysFromEntries(foodEntries, metaRows = []) {
  const dayMap = new Map();
  for (const e of Array.isArray(foodEntries) ? foodEntries : []) {
    const d = e.date;
    if (!dayMap.has(d)) {
      dayMap.set(d, { date: d, calories: 0, protein: 0, fat: 0, carbs: 0, waterMl: 0, supplements: "", notes: "" });
    }
    const day = dayMap.get(d);
    day.calories += Number(e.calories) || 0;
    day.protein += Number(e.protein) || 0;
    day.fat += Number(e.fat) || 0;
    day.carbs += Number(e.carbs) || 0;
  }
  for (const m of Array.isArray(metaRows) ? metaRows : []) {
    if (!m?.date) continue;
    if (!dayMap.has(m.date)) {
      dayMap.set(m.date, { date: m.date, calories: 0, protein: 0, fat: 0, carbs: 0, waterMl: 0, supplements: "", notes: "" });
    }
    const day = dayMap.get(m.date);
    day.waterMl = m.waterMl ?? 0;
    day.supplements = m.supplements || "";
    day.notes = m.notes || "";
  }
  return [...dayMap.values()].sort((a, b) => b.date.localeCompare(a.date));
}
