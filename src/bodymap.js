import { BACK_MUSCLES, FRONT_MUSCLES, MUSCLE_GROUPS } from "body-muscles";

/** @typedef {'chest'|'back'|'shoulders'|'biceps'|'triceps'|'core'|'legs'|'glutes'|'calves'|'cardio'} MuscleZone */

/** @type {Record<MuscleZone, { label: string, keywords: string[] }>} */
export const MUSCLE_ZONES = {
  chest: { label: "Грудь", keywords: ["груд", "грудь", "жим лёжа", "жим лежа", "bench", "pec", "разводк"] },
  back: { label: "Спина", keywords: ["спин", "тяга", "подтяг", "back", "lat", "становая"] },
  shoulders: { label: "Плечи", keywords: ["плеч", "дельт", "shoulder", "махи", "жим стоя", "армейский"] },
  biceps: { label: "Бицепс", keywords: ["бицеп", "bicep", "сгибан", "подъём штанги", "молот"] },
  triceps: { label: "Трицепс", keywords: ["трицеп", "tricep", "француз", "отжим", "брусь"] },
  core: { label: "Пресс", keywords: ["пресс", "кор", "планка", "abs", "core", "скруч", "вакуум"] },
  legs: { label: "Ноги", keywords: ["ног", "присед", "squat", "выпад", "жим ног", "разгиб", "квадри"] },
  glutes: { label: "Ягодицы", keywords: ["ягод", "glute", "hip thrust"] },
  calves: { label: "Икры", keywords: ["икр", "голен", "calf", "икронож"] },
  cardio: { label: "Кардио", keywords: ["кардио", "бег", "вело", "скакал", "эллипс", "ходьба"] },
};

/** @type {Record<MuscleZone, string[]>} */
const ZONE_MUSCLE_IDS = {
  chest: [...MUSCLE_GROUPS.Chest],
  shoulders: [...MUSCLE_GROUPS.Shoulders],
  biceps: ["biceps-left", "biceps-right"],
  triceps: [
    "triceps-long-left",
    "triceps-lateral-left",
    "triceps-long-right",
    "triceps-lateral-right",
  ],
  core: [...MUSCLE_GROUPS.Abdominals],
  legs: [
    "quads-left",
    "quads-right",
    "hamstrings-medial-left",
    "hamstrings-lateral-left",
    "hamstrings-medial-right",
    "hamstrings-lateral-right",
    "adductors-left",
    "adductors-right",
    "hip-flexor-left",
    "hip-flexor-right",
    "knee-left",
    "knee-right",
    "knee-back-left",
    "knee-back-right",
    "tibialis-anterior-left",
    "tibialis-anterior-right",
  ],
  glutes: [
    "gluteus-medius-left",
    "gluteus-maximus-left",
    "gluteus-medius-right",
    "gluteus-maximus-right",
  ],
  calves: [
    "calves-gastroc-medial-left",
    "calves-gastroc-lateral-left",
    "calves-soleus-left",
    "calves-gastroc-medial-right",
    "calves-gastroc-lateral-right",
    "calves-soleus-right",
  ],
  back: MUSCLE_GROUPS.Back.filter((id) => !id.startsWith("gluteus")),
};

/** @type {Record<string, MuscleZone>} */
const MUSCLE_ID_TO_ZONE = {};
for (const [zone, ids] of Object.entries(ZONE_MUSCLE_IDS)) {
  for (const id of ids) MUSCLE_ID_TO_ZONE[id] = /** @type {MuscleZone} */ (zone);
}

const SVG_BUILD_ID = "v4-anatomy";
const FRONT_VIEWBOX = "0 0 35 93";
const BACK_VIEWBOX = "37 0 35 93";

/** @type {{ front: HTMLElement | null, back: HTMLElement | null }} */
let chartHosts = { front: null, back: null };
let svgMounted = false;

export function detectZonesFromText(text) {
  const hay = String(text || "").toLowerCase();
  /** @type {Set<MuscleZone>} */
  const found = new Set();
  if (!hay.trim()) return found;

  for (const [zone, meta] of Object.entries(MUSCLE_ZONES)) {
    if (meta.keywords.some((kw) => hay.includes(kw))) found.add(/** @type {MuscleZone} */ (zone));
  }
  return found;
}

export function detectZonesFromWorkout(workout) {
  const parts = [workout.title, workout.notes];
  for (const ex of workout.exercises || []) parts.push(ex.name);
  return detectZonesFromText(parts.filter(Boolean).join(" "));
}

export function getZonesForDate(workouts, date) {
  /** @type {Set<MuscleZone>} */
  const zones = new Set();
  for (const w of workouts) {
    if (w.date !== date) continue;
    for (const z of detectZonesFromWorkout(w)) zones.add(z);
  }
  return zones;
}

export function renderBodyMap(root, saved, preview) {
  if (!root) return;
  if (!svgMounted || root.dataset.bodyBuild !== SVG_BUILD_ID) {
    root.innerHTML = buildBodyMapShell();
    root.dataset.bodyBuild = SVG_BUILD_ID;
    chartHosts = {
      front: root.querySelector("[data-body-chart='front']"),
      back: root.querySelector("[data-body-chart='back']"),
    };
    mountAnatomySvg(chartHosts.front, FRONT_MUSCLES, FRONT_VIEWBOX);
    mountAnatomySvg(chartHosts.back, BACK_MUSCLES, BACK_VIEWBOX);
    svgMounted = true;
  }

  applyZoneHighlight(chartHosts.front, saved, preview);
  applyZoneHighlight(chartHosts.back, saved, preview);
  updateLegend(root, saved, preview);
}

export function resetBodyMapMount() {
  svgMounted = false;
  chartHosts = { front: null, back: null };
}

function buildBodyMapShell() {
  return `
    <div class="bodyMapInner">
      <div class="bodyMapStage">
        ${bodyFigureShell("front", "Спереди")}
        ${bodyFigureShell("back", "Сзади")}
      </div>
      <div class="bodyMapLegendRow">
        <span class="legendItem"><span class="legendDot legendDot--active"></span>Сегодня</span>
        <span class="legendItem"><span class="legendDot legendDot--preview"></span>В форме</span>
      </div>
      <div class="hint bodyMapLegendText" data-body-legend></div>
      <p class="hint bodyMapCredit">Анатомия: пакет <a href="https://www.npmjs.com/package/body-muscles" target="_blank" rel="noopener">body-muscles</a> (Apache-2.0)</p>
    </div>
  `;
}

/** @param {'front'|'back'} side @param {string} label */
function bodyFigureShell(side, label) {
  return `
    <div class="bodyFigure" data-side="${side}">
      <div class="bodyMapViewLabel">${label}</div>
      <div class="bodyMapChartHost" data-body-chart="${side}"></div>
    </div>
  `;
}

/** @param {HTMLElement | null} host @param {typeof FRONT_MUSCLES} muscles @param {string} viewBox */
function mountAnatomySvg(host, muscles, viewBox) {
  if (!host) return;
  host.innerHTML = `
    <svg viewBox="${viewBox}" class="bodyMapSvg bodyMapSvg--anatomy" aria-hidden="true">
      <g class="body-base">${renderBaseLayer(muscles)}</g>
      <g class="body-zones">${renderZoneLayer(muscles)}</g>
    </svg>
  `;
}

/** @param {typeof FRONT_MUSCLES} muscles */
function renderBaseLayer(muscles) {
  return muscles
    .filter((m) => !MUSCLE_ID_TO_ZONE[m.id])
    .map((m) => `<path class="body-detail" d="${m.path}"><title>${m.name}</title></path>`)
    .join("");
}

/** @param {typeof FRONT_MUSCLES} muscles */
function renderZoneLayer(muscles) {
  return muscles
    .filter((m) => MUSCLE_ID_TO_ZONE[m.id])
    .map((m) => {
      const zone = MUSCLE_ID_TO_ZONE[m.id];
      const label = MUSCLE_ZONES[zone].label;
      return `<path class="muscle-zone" data-zone="${zone}" data-muscle-id="${m.id}" d="${m.path}"><title>${label} · ${m.name}</title></path>`;
    })
    .join("");
}

/** @param {HTMLElement | null} host @param {Set<MuscleZone>} saved @param {Set<MuscleZone>} preview */
function applyZoneHighlight(host, saved, preview) {
  if (!host) return;
  const cardioActive = saved.has("cardio");
  const cardioPreview = preview.has("cardio") && !cardioActive;

  host.querySelectorAll(".muscle-zone").forEach((el) => {
    el.classList.remove("active", "preview");
    const zone = el.getAttribute("data-zone");
    if (!zone) return;

    if (cardioActive) {
      el.classList.add("active");
      return;
    }
    if (cardioPreview) {
      el.classList.add("preview");
      return;
    }

    if (saved.has(/** @type {MuscleZone} */ (zone))) el.classList.add("active");
    else if (preview.has(/** @type {MuscleZone} */ (zone))) el.classList.add("preview");
  });

  host.querySelectorAll(".body-detail").forEach((el) => {
    el.classList.remove("active", "preview");
    if (cardioActive) el.classList.add("active");
    else if (cardioPreview) el.classList.add("preview");
  });
}

/** @param {HTMLElement} root @param {Set<MuscleZone>} saved @param {Set<MuscleZone>} preview */
function updateLegend(root, saved, preview) {
  const legend = root.querySelector("[data-body-legend]");
  if (!legend) return;

  const labels = [...saved].map((z) => MUSCLE_ZONES[z].label);
  const previewLabels = [...preview].filter((z) => !saved.has(z)).map((z) => MUSCLE_ZONES[z].label);

  if (!labels.length && !previewLabels.length) {
    legend.textContent = "Красным — зоны сегодняшних тренировок, оранжевым — из текущей формы.";
  } else if (previewLabels.length) {
    legend.textContent = `Сегодня: ${labels.join(", ") || "—"} · в форме: ${previewLabels.join(", ")}`;
  } else {
    legend.textContent = `Сегодня: ${labels.join(", ")}`;
  }
}
