import { MUSCLE_ZONES, detectZonesFromWorkout, detectZonesFromText } from "./bodymap.js";

/** @param {Date} d */
function toISO(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** @param {any[]} workouts */
export function getWorkoutDateSet(workouts) {
  return new Set((Array.isArray(workouts) ? workouts : []).map((w) => w.date).filter(Boolean));
}

/** @param {any[]} workouts */
export function groupWorkoutsByWeek(workouts) {
  const map = new Map();
  for (const w of Array.isArray(workouts) ? workouts : []) {
    if (!w.date) continue;
    const d = new Date(`${w.date}T12:00:00`);
    const day = d.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const monday = new Date(d);
    monday.setDate(d.getDate() + mondayOffset);
    const key = toISO(monday);
    map.set(key, (map.get(key) || 0) + 1);
  }
  const items = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return {
    labels: items.map(([start]) => formatWeekLabel(start)),
    values: items.map(([, c]) => c),
  };
}

/** @param {string} mondayIso */
function formatWeekLabel(mondayIso) {
  const start = new Date(`${mondayIso}T12:00:00`);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const fmt = (dt) => `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}`;
  return `${fmt(start)}–${fmt(end)}`;
}

/** @param {any[]} workouts */
export function countZonesFromWorkouts(workouts) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const z of Object.keys(MUSCLE_ZONES)) counts[z] = 0;

  for (const w of Array.isArray(workouts) ? workouts : []) {
    const zonesFromWorkout = detectZonesFromWorkout(w);
    for (const ex of w.exercises || []) {
      const z = ex.zone && MUSCLE_ZONES[ex.zone] ? ex.zone : null;
      if (z) counts[z] = (counts[z] || 0) + 1;
      else {
        for (const dz of detectZonesFromText(ex.name || "")) {
          counts[dz] = (counts[dz] || 0) + 1;
        }
      }
    }
    if (!(w.exercises || []).length) {
      for (const z of zonesFromWorkout) counts[z] = (counts[z] || 0) + 1;
    }
  }

  const labels = [];
  const values = [];
  for (const [zone, meta] of Object.entries(MUSCLE_ZONES)) {
    if (zone === "cardio") continue;
    const n = counts[zone] || 0;
    if (n > 0) {
      labels.push(meta.label);
      values.push(n);
    }
  }
  return { labels, values };
}

/** @param {any[]} workouts */
export function compareWeeks(workouts) {
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const thisStart = new Date(now);
  thisStart.setDate(now.getDate() + mondayOffset);
  thisStart.setHours(0, 0, 0, 0);

  const lastStart = new Date(thisStart);
  lastStart.setDate(thisStart.getDate() - 7);
  const lastEnd = new Date(thisStart);
  lastEnd.setDate(thisStart.getDate() - 1);

  const thisKey = toISO(thisStart);
  const lastKeyStart = toISO(lastStart);
  const lastKeyEnd = toISO(lastEnd);

  let thisWeek = 0;
  let lastWeek = 0;
  let thisExercises = 0;
  let lastExercises = 0;

  for (const w of Array.isArray(workouts) ? workouts : []) {
    if (!w.date) continue;
    const exCount = (w.exercises || []).length;
    if (w.date >= thisKey) {
      thisWeek++;
      thisExercises += exCount;
    } else if (w.date >= lastKeyStart && w.date <= lastKeyEnd) {
      lastWeek++;
      lastExercises += exCount;
    }
  }

  return { thisWeek, lastWeek, thisExercises, lastExercises };
}

/** @param {any[]} workouts */
export function countWorkoutsThisMonth(workouts) {
  const now = new Date();
  const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return (Array.isArray(workouts) ? workouts : []).filter((w) => w.date && w.date.startsWith(prefix)).length;
}
