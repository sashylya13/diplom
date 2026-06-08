import { MUSCLE_ZONES, detectZonesFromText } from "./bodymap.js";

/** @typedef {{ name: string, maxWeight: number, weightDate: string | null, sets: number, reps: number, maxVolume: number, volumeDate: string | null }} PersonalRecord */

const TRAIN_ZONES = ["chest", "back", "shoulders", "biceps", "triceps", "core", "legs", "glutes", "calves"];

/** @param {Date} d */
function toISO(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** @param {string} name */
export function normalizeExerciseName(name) {
  return String(name || "").trim().toLowerCase();
}

/** @param {any[]} workouts */
export function computePersonalRecords(workouts) {
  /** @type {Map<string, PersonalRecord>} */
  const map = new Map();

  for (const w of Array.isArray(workouts) ? workouts : []) {
    if (!w.date) continue;
    for (const ex of w.exercises || []) {
      const displayName = String(ex.name || "").trim();
      const key = normalizeExerciseName(displayName);
      if (!key) continue;

      const weight = Math.max(0, Number(ex.weight) || 0);
      const sets = Math.max(0, Number(ex.sets) || 0);
      const reps = Math.max(0, Number(ex.reps) || 0);
      const volume = sets * reps * weight;

      let rec = map.get(key);
      if (!rec) {
        rec = {
          name: displayName,
          maxWeight: 0,
          weightDate: null,
          sets: 0,
          reps: 0,
          maxVolume: 0,
          volumeDate: null,
        };
        map.set(key, rec);
      }

      if (weight > rec.maxWeight) {
        rec.maxWeight = weight;
        rec.weightDate = w.date;
        rec.sets = sets;
        rec.reps = reps;
        rec.name = displayName;
      }

      if (volume > rec.maxVolume) {
        rec.maxVolume = volume;
        rec.volumeDate = w.date;
      }
    }
  }

  return [...map.values()]
    .filter((r) => r.maxWeight > 0 || r.maxVolume > 0)
    .sort((a, b) => b.maxWeight - a.maxWeight || b.maxVolume - a.maxVolume);
}

/**
 * @param {any[]} allWorkouts
 * @param {{ id?: string | number, exercises?: any[] }} workout
 * @returns {{ name: string, weight: number, previous: number }[]}
 */
export function detectRecordBreaks(allWorkouts, workout) {
  const wid = workout.id != null ? String(workout.id) : "";
  const others = (Array.isArray(allWorkouts) ? allWorkouts : []).filter((w) => String(w.id) !== wid);
  const prevMap = new Map(
    computePersonalRecords(others).map((r) => [normalizeExerciseName(r.name), r])
  );

  /** @type {{ name: string, weight: number, previous: number }[]} */
  const broken = [];
  for (const ex of workout.exercises || []) {
    const weight = Math.max(0, Number(ex.weight) || 0);
    if (weight <= 0) continue;
    const key = normalizeExerciseName(ex.name);
    if (!key) continue;
    const prev = prevMap.get(key);
    if (!prev || weight > prev.maxWeight) {
      broken.push({
        name: String(ex.name || "").trim() || "Упражнение",
        weight,
        previous: prev?.maxWeight ?? 0,
      });
    }
  }
  return broken;
}

/** @param {any[]} workouts @param {number} [days] */
export function computeBodyBalance(workouts, days = 14) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffIso = toISO(cutoff);

  /** @type {Record<string, number>} */
  const counts = {};
  for (const z of TRAIN_ZONES) counts[z] = 0;

  let total = 0;
  for (const w of Array.isArray(workouts) ? workouts : []) {
    if (!w.date || w.date < cutoffIso) continue;
    for (const ex of w.exercises || []) {
      const z = ex.zone && MUSCLE_ZONES[ex.zone] ? ex.zone : null;
      if (z && TRAIN_ZONES.includes(z)) {
        counts[z] += 1;
        total += 1;
      } else {
        for (const dz of detectZonesFromText(ex.name || "")) {
          if (TRAIN_ZONES.includes(dz)) {
            counts[dz] += 1;
            total += 1;
          }
        }
      }
    }
  }

  const forgotten = TRAIN_ZONES.filter((z) => counts[z] === 0);
  let dominantZone = null;
  let maxCount = 0;
  for (const z of TRAIN_ZONES) {
    if (counts[z] > maxCount) {
      maxCount = counts[z];
      dominantZone = z;
    }
  }

  const active = TRAIN_ZONES.filter((z) => counts[z] > 0).length;
  const coverage = active / TRAIN_ZONES.length;
  const dominance = total > 0 ? maxCount / total : 0;
  const evenness = total > 0 ? 1 - dominance : 0;
  const score = total === 0 ? 0 : Math.round(100 * coverage * (0.45 + 0.55 * evenness));

  let tip = "";
  if (total === 0) {
    tip = "За 2 недели нет данных по зонам — сохраните тренировку с упражнениями (укажите зону или название).";
  } else if (forgotten.length >= 4) {
    const labels = forgotten.slice(0, 4).map((z) => MUSCLE_ZONES[z].label);
    tip = `Слепые зоны: ${labels.join(", ")}${forgotten.length > 4 ? "…" : ""}. Запланируйте минимум одно упражнение на каждую.`;
  } else if (forgotten.length > 0) {
    tip = `Подтяните: ${forgotten.map((z) => MUSCLE_ZONES[z].label).join(", ")} — давно не было нагрузки.`;
  } else if (dominance >= 0.42 && dominantZone) {
    const weak = [...TRAIN_ZONES]
      .filter((z) => z !== dominantZone)
      .sort((a, b) => counts[a] - counts[b])[0];
    tip = `Перекос на «${MUSCLE_ZONES[dominantZone].label}» (${Math.round(dominance * 100)}% нагрузки). Разбавьте: ${MUSCLE_ZONES[weak].label}.`;
  } else {
    tip = "Сбалансированная нагрузка — так держать! Чередуйте зоны каждую неделю.";
  }

  const zones = TRAIN_ZONES.map((z) => ({
    zone: z,
    label: MUSCLE_ZONES[z].label,
    count: counts[z],
    pct: total ? Math.round((counts[z] / total) * 100) : 0,
  }));

  return {
    score,
    tip,
    forgotten: forgotten.map((z) => ({ zone: z, label: MUSCLE_ZONES[z].label })),
    dominant: dominantZone
      ? {
          zone: dominantZone,
          label: MUSCLE_ZONES[dominantZone].label,
          count: maxCount,
          share: dominance,
        }
      : null,
    zones,
    totalHits: total,
    days,
  };
}
