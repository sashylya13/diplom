import { MUSCLE_ZONES } from "./bodymap.js";
import {
  findByDate,
  painForDate,
  emptyRecovery,
  hasWorkoutOnDate,
  PAIN_ZONE_OPTIONS,
  qualityLabel,
  formatWellnessDate,
} from "./wellness.js";
import { calcNutritionTargets, checkMacroDeficits, sumFoodEntriesForDate } from "./nutrition-calc.js";
import { showNutritionAlerts } from "./ui.js";

const $ = (sel, root = document) => /** @type {HTMLElement} */ (root.querySelector(sel));

/** @type {{ onLoad?: () => Promise<any>, onSaveNutrition?: (e: any) => Promise<any>, onSaveRecovery?: (e: any) => Promise<any>, onAddPain?: (e: any) => Promise<any>, onRemovePain?: (id: number) => Promise<any>, onAddFood?: (e: any) => Promise<any>, onRemoveFood?: (id: number) => Promise<any>, getWorkouts?: () => any[], getProfile?: () => any }} */
let handlers = {};

let selectedDate = "";
/** @type {{ nutrition: any[], recovery: any[], painNotes: any[], foodEntries: any[] }} */
let wellnessData = { nutrition: [], recovery: [], painNotes: [], foodEntries: [] };

let slidersWired = false;
let painZoneInited = false;

export function initWellnessUI(h) {
  handlers = { ...handlers, ...h };

  if (!painZoneInited) {
    const painZone = $("#painZone");
    if (painZone) {
      for (const opt of PAIN_ZONE_OPTIONS) {
        const o = document.createElement("option");
        o.value = opt.value;
        o.textContent = opt.label;
        painZone.appendChild(o);
      }
      painZoneInited = true;
    }
  }

  if (!slidersWired) {
    slidersWired = true;
    $("#recSleepQuality")?.addEventListener("input", () => {
      updateRangeLabel("recSleepQuality", num("recSleepQuality"), "recSleepQualityLabel");
    });
    $("#recEnergy")?.addEventListener("input", () => {
      updateRangeLabel("recEnergy", num("recEnergy"), "recEnergyLabel");
    });
    $("#painLevel")?.addEventListener("input", () => {
      const v = num("painLevel");
      const el = $("#painLevelLabel");
      if (el) el.textContent = `${v}/10`;
    });
  }

  $("#wellnessDate")?.addEventListener("change", () => {
    selectedDate = /** @type {HTMLInputElement} */ ($("#wellnessDate")).value;
    refreshNutritionDayUI();
    fillRecoveryForm();
    renderPainList();
    renderWellnessInsight();
  });

  $("#addFoodBtn")?.addEventListener("click", () => void addFood());
  $("#saveNutritionBtn")?.addEventListener("click", () => void saveNutritionMeta());
  $("#saveRecoveryBtn")?.addEventListener("click", () => void saveRecovery());
  $("#addPainBtn")?.addEventListener("click", () => void addPain());

  const today = toISO(new Date());
  const dateInput = /** @type {HTMLInputElement | null} */ ($("#wellnessDate"));
  if (dateInput) dateInput.value = today;
  selectedDate = today;
}

function toISO(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** @param {{ nutrition?: any[], recovery?: any[], painNotes?: any[], foodEntries?: any[] }} data */
export function setWellnessData(data) {
  wellnessData = {
    nutrition: data?.nutrition || [],
    recovery: data?.recovery || [],
    painNotes: data?.painNotes || [],
    foodEntries: data?.foodEntries || [],
  };
  refreshNutritionDayUI();
  fillRecoveryForm();
  renderPainList();
  renderWellnessInsight();
  renderWellnessHistory();
}

function refreshNutritionDayUI() {
  const date = selectedDate || toISO(new Date());
  const nut = findByDate(wellnessData.nutrition, date);
  setNum("nutWater", nut?.waterMl ?? 0);
  setVal("nutSupplements", nut?.supplements ?? "");
  renderMacroTargets();
  renderFoodEntriesList();
  checkAndNotifyMacros();
}

function renderMacroTargets() {
  const panel = $("#macroTargetsPanel");
  if (!panel) return;
  const profile = handlers.getProfile?.();
  const targets = calcNutritionTargets(profile);
  const date = selectedDate || toISO(new Date());
  const consumed = sumFoodEntriesForDate(wellnessData.foodEntries, date);

  if (!targets) {
    panel.innerHTML =
      '<div class="hint">Заполните <strong>вес и рост</strong> в профиле → «Редактировать профиль», чтобы видеть цели.</div>';
    return;
  }

  panel.innerHTML = "";
  const rows = [
    { key: "calories", label: "Калории", unit: "ккал", cur: consumed.calories, tgt: targets.calories },
    { key: "protein", label: "Белки", unit: "г", cur: consumed.protein, tgt: targets.protein },
    { key: "fat", label: "Жиры", unit: "г", cur: consumed.fat, tgt: targets.fat },
    { key: "carbs", label: "Углеводы", unit: "г", cur: consumed.carbs, tgt: targets.carbs },
  ];

  for (const r of rows) {
    const pct = r.tgt > 0 ? Math.min(100, Math.round((r.cur / r.tgt) * 100)) : 0;
    const row = document.createElement("div");
    row.className = "macroTargetRow";
    row.innerHTML = `
      <div class="macroTargetHead">
        <span>${r.label}</span>
        <span class="macroTargetNums">${r.cur} / ${r.tgt} ${r.unit}</span>
      </div>
      <div class="macroTargetTrack"><div class="macroTargetFill macroTargetFill--${r.key}" style="width:${pct}%"></div></div>
    `;
    panel.appendChild(row);
  }
}

function renderFoodEntriesList() {
  const root = $("#foodEntriesList");
  if (!root) return;
  const date = selectedDate || toISO(new Date());
  const items = (wellnessData.foodEntries || []).filter((f) => f.date === date);
  root.innerHTML = "";
  if (!items.length) {
    root.innerHTML = '<div class="hint">Пока нет записей за этот день — добавьте приём пищи выше.</div>';
    return;
  }
  for (const f of items) {
    const row = document.createElement("div");
    row.className = "foodEntryRow";
    const time = f.loggedAt ? new Date(f.loggedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "";
    row.innerHTML = `
      <div class="foodEntryMain">
        <div class="foodEntryTitle">${escapeHtml(f.title)} <span class="hint">${time}</span></div>
        <div class="hint">${f.calories} ккал · Б ${f.protein} · Ж ${f.fat} · У ${f.carbs}</div>
      </div>
    `;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "secondary";
    del.textContent = "×";
    del.onclick = async () => {
      const data = await handlers.onRemoveFood?.(f.id);
      if (data) setWellnessData(data);
    };
    row.appendChild(del);
    root.appendChild(row);
  }
}

function checkAndNotifyMacros() {
  const profile = handlers.getProfile?.();
  const targets = calcNutritionTargets(profile);
  if (!targets) {
    showNutritionAlerts([]);
    return;
  }
  const date = selectedDate || toISO(new Date());
  const dayEntries = (wellnessData.foodEntries || []).filter((f) => f.date === date);
  if (!dayEntries.length) {
    showNutritionAlerts([]);
    return;
  }
  const consumed = sumFoodEntriesForDate(wellnessData.foodEntries, date);
  showNutritionAlerts(checkMacroDeficits(consumed, targets));
}

function fillRecoveryForm() {
  const date = selectedDate || toISO(new Date());
  const rec = findByDate(wellnessData.recovery, date) || emptyRecovery(date);
  setNum("recSleepHours", rec.sleepHours, true);
  setNum("recSleepQuality", rec.sleepQuality);
  setNum("recEnergy", rec.energyLevel);
  setVal("recHrv", rec.hrv != null ? String(rec.hrv) : "");
  setVal("recNotes", rec.notes);
  updateRangeLabel("recSleepQuality", rec.sleepQuality, "recSleepQualityLabel");
  updateRangeLabel("recEnergy", rec.energyLevel, "recEnergyLabel");
}

function setNum(id, val, float = false) {
  const el = /** @type {HTMLInputElement | null} */ ($(`#${id}`));
  if (el) el.value = float ? String(val) : String(Math.round(val));
}

function setVal(id, val) {
  const el = /** @type {HTMLInputElement | null} */ ($(`#${id}`));
  if (el) el.value = val;
}

function updateRangeLabel(inputId, val, labelId) {
  const label = $(`#${labelId}`);
  if (label) label.textContent = `${val}/5 · ${qualityLabel(val)}`;
}

async function addFood() {
  const hint = $("#foodAddHint");
  const title = val("foodTitle").trim();
  if (!title) {
    if (hint) hint.textContent = "Укажите название блюда.";
    return;
  }
  try {
    const entry = {
      date: selectedDate,
      title,
      calories: num("foodCalories"),
      protein: num("foodProtein"),
      fat: num("foodFat"),
      carbs: num("foodCarbs"),
    };
    const data = await handlers.onAddFood?.(entry);
    if (data) setWellnessData(data);
    setVal("foodTitle", "");
    setNum("foodCalories", 0);
    setNum("foodProtein", 0);
    setNum("foodFat", 0);
    setNum("foodCarbs", 0);
    if (hint) hint.textContent = "Добавлено.";
  } catch (e) {
    if (hint) hint.textContent = e instanceof Error ? e.message : "Ошибка";
  }
}

async function saveNutritionMeta() {
  const hint = $("#nutSaveHint");
  try {
    const data = await handlers.onSaveNutrition?.({
      date: selectedDate,
      waterMl: num("nutWater"),
      supplements: val("nutSupplements"),
    });
    if (data) setWellnessData(data);
    if (hint) hint.textContent = "Сохранено.";
  } catch (e) {
    if (hint) hint.textContent = e instanceof Error ? e.message : "Ошибка";
  }
}

function num(id, float = false) {
  const n = Number(/** @type {HTMLInputElement} */ ($(`#${id}`))?.value);
  return float ? (Number.isFinite(n) ? n : 0) : Math.max(0, Math.round(Number.isFinite(n) ? n : 0));
}

function val(id) {
  return /** @type {HTMLInputElement} */ ($(`#${id}`))?.value || "";
}

async function saveRecovery() {
  const hint = $("#recSaveHint");
  try {
    const data = await handlers.onSaveRecovery?.({
      date: selectedDate,
      sleepHours: num("recSleepHours", true),
      sleepQuality: num("recSleepQuality"),
      energyLevel: num("recEnergy"),
      hrv: val("recHrv").trim() === "" ? null : num("recHrv"),
      notes: val("recNotes"),
    });
    if (data) setWellnessData(data);
    if (hint) hint.textContent = "Сохранено.";
  } catch (e) {
    if (hint) hint.textContent = e instanceof Error ? e.message : "Ошибка";
  }
}

async function addPain() {
  const hint = $("#painHint");
  const desc = val("painDesc").trim();
  if (desc.length < 2) {
    if (hint) hint.textContent = "Опишите боль или дискомфорт.";
    return;
  }
  try {
    const data = await handlers.onAddPain?.({
      date: selectedDate,
      zone: /** @type {HTMLSelectElement} */ ($("#painZone"))?.value || null,
      painLevel: num("painLevel"),
      description: desc,
    });
    if (data) setWellnessData(data);
    setVal("painDesc", "");
    if (hint) hint.textContent = "Запись добавлена.";
  } catch (e) {
    if (hint) hint.textContent = e instanceof Error ? e.message : "Ошибка";
  }
}

function renderPainList() {
  const root = $("#painList");
  if (!root) return;
  const items = painForDate(wellnessData.painNotes, selectedDate);
  root.innerHTML = "";
  if (!items.length) {
    root.innerHTML = '<div class="hint">Нет записей за выбранный день.</div>';
    return;
  }
  for (const p of items) {
    const row = document.createElement("div");
    row.className = "painRow";
    const zoneLabel = p.zone && MUSCLE_ZONES[p.zone] ? MUSCLE_ZONES[p.zone].label : "Общее";
    row.innerHTML = `
      <div class="painRowMain">
        <span class="painLevelBadge painLevelBadge--${Math.min(10, p.painLevel)}">${p.painLevel}/10</span>
        <div>
          <div class="painRowTitle">${escapeHtml(p.description)}</div>
          <div class="hint">${escapeHtml(zoneLabel)}</div>
        </div>
      </div>
    `;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "secondary";
    del.textContent = "×";
    del.onclick = async () => {
      const data = await handlers.onRemovePain?.(p.id);
      if (data) setWellnessData(data);
    };
    row.appendChild(del);
    root.appendChild(row);
  }
}

function renderWellnessInsight() {
  const el = $("#wellnessInsight");
  if (!el) return;
  const workouts = handlers.getWorkouts?.() || [];
  const hasWorkout = hasWorkoutOnDate(workouts, selectedDate);
  const nut = findByDate(wellnessData.nutrition, selectedDate);
  const rec = findByDate(wellnessData.recovery, selectedDate);
  const pains = painForDate(wellnessData.painNotes, selectedDate);
  const highPain = pains.some((p) => p.painLevel >= 7);
  const consumed = sumFoodEntriesForDate(wellnessData.foodEntries, selectedDate);
  const targets = calcNutritionTargets(handlers.getProfile?.());

  const parts = [];
  if (hasWorkout) parts.push("есть тренировка");
  if (consumed.calories > 0) parts.push(`${consumed.calories} ккал`);
  if (consumed.protein > 0) parts.push(`белок ${consumed.protein} г`);
  if (rec && rec.sleepHours > 0) parts.push(`сон ${rec.sleepHours} ч`);
  if (rec && rec.energyLevel <= 2) parts.push("низкая энергия");
  if (highPain) parts.push("⚠️ высокий дискомфорт");

  if (!parts.length) {
    el.textContent = "Заполните питание и восстановление — так виднее связь с результатами в зале.";
    return;
  }

  let tip = `За ${formatWellnessDate(selectedDate)}: ${parts.join(" · ")}.`;
  if (targets && consumed.protein < targets.protein * 0.85) {
    tip += ` До цели по белку осталось ~${Math.round(targets.protein - consumed.protein)} г.`;
  }
  if (hasWorkout && rec && rec.energyLevel <= 2) {
    tip += " При низкой энергии в день тренировки снизьте объём или добавьте углеводы.";
  }
  if (highPain && hasWorkout) {
    tip += " При боли 7+ лучше разгрузить зону и не повышать веса.";
  }
  el.textContent = tip;
}

function renderWellnessHistory() {
  const root = $("#wellnessHistory");
  if (!root) return;
  const dates = new Set([
    ...wellnessData.nutrition.map((n) => n.date),
    ...wellnessData.foodEntries.map((f) => f.date),
    ...wellnessData.recovery.map((r) => r.date),
    ...wellnessData.painNotes.map((p) => p.date),
  ]);
  const sorted = [...dates].sort((a, b) => b.localeCompare(a)).slice(0, 7);
  if (!sorted.length) {
    root.innerHTML = '<div class="hint">История появится после первых записей.</div>';
    return;
  }
  root.innerHTML = "";
  for (const d of sorted) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `wellnessHistoryChip${d === selectedDate ? " active" : ""}`;
    const sum = sumFoodEntriesForDate(wellnessData.foodEntries, d);
    const pain = painForDate(wellnessData.painNotes, d);
    const flags = [];
    if (sum.calories) flags.push(`${sum.calories} ккал`);
    if (sum.protein) flags.push(`Б ${sum.protein}г`);
    if (pain.length) flags.push(`боль ×${pain.length}`);
    btn.textContent = flags.length ? `${formatWellnessDate(d)} · ${flags.join(", ")}` : formatWellnessDate(d);
    btn.onclick = () => {
      const dateInput = /** @type {HTMLInputElement} */ ($("#wellnessDate"));
      if (dateInput) dateInput.value = d;
      selectedDate = d;
      refreshNutritionDayUI();
      fillRecoveryForm();
      renderPainList();
      renderWellnessInsight();
      renderWellnessHistory();
    };
    root.appendChild(btn);
  }
}

export async function loadAndRenderWellness() {
  const data = await handlers.onLoad?.();
  if (data) setWellnessData(data);
}

/** Пересчёт целей после сохранения профиля (вес, рост). */
export function refreshNutritionUI() {
  refreshNutritionDayUI();
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
