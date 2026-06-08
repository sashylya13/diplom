/** @param {string | null} birthDate ISO date */
export function ageFromBirthDate(birthDate) {
  if (!birthDate) return 25;
  const b = new Date(`${birthDate}T12:00:00`);
  if (Number.isNaN(b.getTime())) return 25;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
  return Math.max(14, Math.min(80, age));
}

/** @param {number} weightKg @param {number} heightCm */
export function calcBmi(weightKg, heightCm) {
  const w = Number(weightKg);
  const h = Number(heightCm) / 100;
  if (!Number.isFinite(w) || !Number.isFinite(h) || h <= 0 || w <= 0) return null;
  const bmi = w / (h * h);
  return Math.round(bmi * 10) / 10;
}

/** @param {number} bmi */
export function bmiCategory(bmi) {
  if (bmi == null) return "—";
  if (bmi < 18.5) return "недостаточный";
  if (bmi < 25) return "норма";
  if (bmi < 30) return "избыточный";
  return "ожирение";
}

const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

const GOAL_DELTA = {
  lose: -400,
  maintain: 0,
  gain: 300,
};

/**
 * @param {{ weightKg?: number, heightCm?: number, birthDate?: string | null, gender?: string, activityLevel?: string, nutritionGoal?: string }} profile
 */
export function calcNutritionTargets(profile) {
  const weightKg = Number(profile?.weightKg) || 0;
  const heightCm = Number(profile?.heightCm) || 0;
  if (weightKg < 30 || heightCm < 120) {
    return null;
  }

  const age = ageFromBirthDate(profile?.birthDate);
  const isMale = profile?.gender !== "female";
  const bmr = isMale
    ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
    : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;

  const activity = ACTIVITY_FACTORS[profile?.activityLevel] || ACTIVITY_FACTORS.moderate;
  const goalKey = profile?.nutritionGoal || "maintain";
  const tdee = Math.round(bmr * activity + (GOAL_DELTA[goalKey] ?? 0));

  const proteinG = Math.round(weightKg * 1.8);
  const fatG = Math.round((tdee * 0.28) / 9);
  const proteinKcal = proteinG * 4;
  const fatKcal = fatG * 9;
  const carbsG = Math.max(0, Math.round((tdee - proteinKcal - fatKcal) / 4));

  const bmi = calcBmi(weightKg, heightCm);

  return {
    bmi,
    bmiLabel: bmiCategory(bmi),
    bmr: Math.round(bmr),
    calories: tdee,
    protein: proteinG,
    fat: fatG,
    carbs: carbsG,
    waterMl: 2500,
  };
}

/** @param {{ calories: number, protein: number, fat: number, carbs: number }} consumed @param {ReturnType<calcNutritionTargets>} targets */
export function checkMacroDeficits(consumed, targets) {
  if (!targets) return [];
  /** @type {{ type: string, label: string, missing: number, current: number, target: number }[]} */
  const alerts = [];
  const checks = [
    { type: "protein", label: "белка", current: consumed.protein || 0, target: targets.protein },
    { type: "calories", label: "калорий", current: consumed.calories || 0, target: targets.calories },
    { type: "fat", label: "жиров", current: consumed.fat || 0, target: targets.fat },
    { type: "carbs", label: "углеводов", current: consumed.carbs || 0, target: targets.carbs },
  ];

  for (const c of checks) {
    if (c.target <= 0) continue;
    const ratio = c.current / c.target;
    if (ratio < 0.85) {
      alerts.push({
        type: c.type,
        label: c.label,
        missing: Math.max(0, Math.round(c.target - c.current)),
        current: c.current,
        target: c.target,
      });
    }
  }
  alerts.sort((a, b) => (a.type === "protein" ? -1 : 0) - (b.type === "protein" ? -1 : 0));
  return alerts;
}

/** @param {any[]} entries @param {string} date */
export function sumFoodEntriesForDate(entries, date) {
  let calories = 0;
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  for (const e of Array.isArray(entries) ? entries : []) {
    if (e.date !== date) continue;
    calories += Number(e.calories) || 0;
    protein += Number(e.protein) || 0;
    fat += Number(e.fat) || 0;
    carbs += Number(e.carbs) || 0;
  }
  return { calories, protein, fat, carbs };
}
