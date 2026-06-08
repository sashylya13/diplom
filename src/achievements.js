import { detectZonesFromWorkout } from "./bodymap.js";

/** @typedef {{ id: string, title: string, desc: string, emoji: string, unlocked: boolean, progress?: string, xp?: number }} Achievement */

function calcVol(w) {
  return (w.exercises || []).reduce((sum, ex) => {
    const sets = Number(ex.sets) || 0;
    const reps = Number(ex.reps) || 0;
    const weight = Number(ex.weight) || 0;
    return sum + sets * reps * weight;
  }, 0);
}

function countZoneDays(workouts, zone) {
  let n = 0;
  for (const w of workouts) {
    if (detectZonesFromWorkout(w).has(zone)) n++;
  }
  return n;
}

function countWithNotes(workouts) {
  return (Array.isArray(workouts) ? workouts : []).filter((w) => String(w.notes || "").trim()).length;
}

function countZonesThisWeek(workouts) {
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const start = new Date(now);
  start.setDate(now.getDate() + mondayOffset);
  start.setHours(0, 0, 0, 0);
  const startKey = toISO(start);
  const zones = new Set();
  for (const w of workouts) {
    if (w.date < startKey) continue;
    for (const z of detectZonesFromWorkout(w)) zones.add(z);
  }
  return zones.size;
}

/**
 * @param {any[]} workouts
 * @param {{ weeklyGoal?: number }} profile
 */
export function computeAchievements(workouts, profile) {
  const list = Array.isArray(workouts) ? workouts : [];
  const total = list.length;
  const volume = list.reduce((s, w) => s + calcVol(w), 0);
  const streak = calcStreak(list);
  const weekCount = countWorkoutsThisWeek(list);
  const goal = Math.max(1, Math.min(7, Number(profile?.weeklyGoal) || 3));
  const legDays = countZoneDays(list, "legs");
  const chestDays = countZoneDays(list, "chest");
  const backDays = countZoneDays(list, "back");
  const cardioDays = countZoneDays(list, "cardio");
  const coreDays = countZoneDays(list, "core");
  const notesCount = countWithNotes(list);
  const zonesThisWeek = countZonesThisWeek(list);

  /** @type {Achievement[]} */
  const items = [
    { id: "first", title: "Первый шаг", desc: "Добавь первую тренировку", emoji: "🎉", xp: 50, unlocked: total >= 1 },
    { id: "five", title: "В ритме", desc: "5 тренировок", emoji: "📅", xp: 75, unlocked: total >= 5, progress: `${Math.min(total, 5)}/5` },
    { id: "ten", title: "Десятка", desc: "10 тренировок", emoji: "🔟", xp: 100, unlocked: total >= 10, progress: `${Math.min(total, 10)}/10` },
    { id: "twenty", title: "Постоянство", desc: "20 тренировок", emoji: "💎", xp: 150, unlocked: total >= 20, progress: `${Math.min(total, 20)}/20` },
    { id: "volume10k", title: "Тяжёлая артиллерия", desc: "Объём 10 000+", emoji: "⚡", xp: 100, unlocked: volume >= 10000 },
    { id: "volume50k", title: "Титан", desc: "Объём 50 000+", emoji: "🏔️", xp: 200, unlocked: volume >= 50000 },
    { id: "streak3", title: "Три подряд", desc: "Серия 3 дня", emoji: "🔗", xp: 80, unlocked: streak >= 3, progress: `${Math.min(streak, 3)}/3` },
    { id: "streak7", title: "Железная неделя", desc: "Серия 7 дней", emoji: "🛡️", xp: 150, unlocked: streak >= 7, progress: `${Math.min(streak, 7)}/7` },
    { id: "streak14", title: "Две недели огня", desc: "Серия 14 дней", emoji: "🔥", xp: 300, unlocked: streak >= 14, progress: `${Math.min(streak, 14)}/14` },
    {
      id: "weeklyGoal",
      title: "План выполнен",
      desc: `Цель ${goal} трен./нед.`,
      emoji: "✅",
      xp: 60,
      unlocked: weekCount >= goal,
      progress: `${Math.min(weekCount, goal)}/${goal}`,
    },
    {
      id: "legs10",
      title: "Мастер ног",
      desc: "10 тренировок на ноги",
      emoji: "🦵",
      xp: 200,
      unlocked: legDays >= 10,
      progress: `${Math.min(legDays, 10)}/10`,
    },
    { id: "chest5", title: "Грудной день", desc: "5 тренировок на грудь", emoji: "💪", xp: 120, unlocked: chestDays >= 5, progress: `${Math.min(chestDays, 5)}/5` },
    { id: "back5", title: "Сила спины", desc: "5 тренировок на спину", emoji: "🧲", xp: 120, unlocked: backDays >= 5, progress: `${Math.min(backDays, 5)}/5` },
    { id: "cardio5", title: "Кардио-зона", desc: "5 кардио-тренировок", emoji: "❤️", xp: 100, unlocked: cardioDays >= 5, progress: `${Math.min(cardioDays, 5)}/5` },
    { id: "core5", title: "Стальной пресс", desc: "5 тренировок на пресс", emoji: "🎯", xp: 100, unlocked: coreDays >= 5, progress: `${Math.min(coreDays, 5)}/5` },
    { id: "notes5", title: "Дневник мыслей", desc: "5 записей с заметками", emoji: "📝", xp: 50, unlocked: notesCount >= 5, progress: `${Math.min(notesCount, 5)}/5` },
    { id: "earlyBird", title: "Ранняя пташка", desc: "5 тренировок (активность)", emoji: "🌅", xp: 80, unlocked: total >= 5 },
    { id: "variety4", title: "Универсал", desc: "4 зоны мышц за неделю", emoji: "🌈", xp: 150, unlocked: zonesThisWeek >= 4, progress: `${Math.min(zonesThisWeek, 4)}/4` },
  ];

  return items;
}

/** @param {any[]} workouts */
export function calcStreak(workouts) {
  const days = new Set(
    (Array.isArray(workouts) ? workouts : [])
      .map((w) => w.date)
      .filter(Boolean)
  );
  if (days.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);

  for (let i = 0; i < 400; i++) {
    const key = toISO(cursor);
    if (days.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

/** @param {any[]} workouts */
export function countWorkoutsThisWeek(workouts) {
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const start = new Date(now);
  start.setDate(now.getDate() + mondayOffset);
  start.setHours(0, 0, 0, 0);
  const startKey = toISO(start);

  return (Array.isArray(workouts) ? workouts : []).filter((w) => w.date >= startKey).length;
}

/** @param {Date} d */
function toISO(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
