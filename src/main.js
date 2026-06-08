import { Chart } from "chart.js/auto";
import { defaultProfile } from "./avatars.js";
import { computeAchievements, calcStreak, countWorkoutsThisWeek } from "./achievements.js";
import { WORKOUT_TEMPLATES } from "./templates.js";
import { detectZonesFromText, getZonesForDate, renderBodyMap, resetBodyMapMount, MUSCLE_ZONES } from "./bodymap.js";
import {
  groupWorkoutsByWeek,
  countZonesFromWorkouts,
  compareWeeks,
  countWorkoutsThisMonth,
} from "./stats.js";
import { levelFromXp, DAILY_BONUS_XP } from "./levels.js";
import { computePersonalRecords, detectRecordBreaks, computeBodyBalance } from "./records.js";
import { buildNutritionDaysFromEntries } from "./wellness.js";
import { initWellnessUI, loadAndRenderWellness, refreshNutritionUI } from "./wellness-ui.js";
import {
  initLoginUI,
  initAppChrome,
  showApp,
  showLogin,
  updateHeader,
  updateProfilePanel,
  updateProgressPanel,
  renderAchievementsGrid,
  renderLeaderboard,
  renderWeekCompare,
  renderPersonalRecords,
  renderBodyBalanceCoach,
  showRewardToasts,
  updateMonthProgress,
  isDiaryPanelVisible,
  isProgressPanelVisible,
} from "./ui.js";

/** @typedef {{ id: string, date: string, title: string, notes: string, exercises: { name: string, sets: number, reps: number, weight: number, zone?: string | null }[] }} Workout */

const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

/** @typedef {{ totalWorkouts: number, totalVolume: number, bestDay: string | null, bestDayVolume: number, updatedAt: string | null }} StatsSnapshot */
/** @typedef {{ userId: string, login: string }} Session */
/** @typedef {{ avatarId: string, weeklyGoal: number, monthlyGoal?: number, nickname?: string, email?: string, phone?: string, birthDate?: string | null, xp?: number, level?: number, lastDailyBonusDate?: string | null }} Profile */

const state = {
  /** @type {Workout[]} */
  workouts: [],
  /** @type {StatsSnapshot | null} */
  stats: null,
  /** @type {Profile} */
  profile: defaultProfile(),
  /** @type {import('./achievements.js').Achievement[]} */
  achievements: [],
  /** @type {{ createdAt?: string | null } | null} */
  user: null,
  /** @type {Session | null} */
  session: null,
  editingId: null,
  chart: null,
  zoneChart: null,
  templatesInited: false,
  exerciseZoneInited: false,
  activeTab: "diary",
};

const STORE_KEY = "training-diary.store.v2";
const SESSION_KEY = "training-diary.session.v1";

function hasNativeApi() {
  return typeof window !== "undefined" && window.api && typeof window.api.getStore === "function";
}

function emptyLocalDb() {
  return { version: 2, users: [], userData: {} };
}

function readLocalDb() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return emptyLocalDb();
    if (Array.isArray(parsed.workouts) && !parsed.users) {
      const guestId = "legacy-guest";
      const workouts = parsed.workouts;
      return {
        version: 2,
        users: [{ id: guestId, login: "guest", passwordHash: "", createdAt: new Date().toISOString() }],
        userData: { [guestId]: { workouts, stats: computeStatsSnapshot(workouts), profile: defaultProfile() } },
      };
    }
    return {
      version: 2,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      userData: parsed.userData && typeof parsed.userData === "object" ? parsed.userData : {},
    };
  } catch {
    return emptyLocalDb();
  }
}

function writeLocalDb(db) {
  localStorage.setItem(STORE_KEY, JSON.stringify(db));
  return db;
}

function readLocalSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed?.userId) return null;
    return { userId: parsed.userId, login: parsed.login || "" };
  } catch {
    return null;
  }
}

function writeLocalSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

function nextUserId(db) {
  let max = 0;
  for (const u of db.users) {
    const n = Number(u.id);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

function nextWorkoutId(bucket) {
  let max = 0;
  for (const w of bucket.workouts || []) {
    const n = Number(w.id);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

function normalizeProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== "object") return base;
  const weeklyGoal = Number(raw.weeklyGoal);
  const monthlyGoal = Number(raw.monthlyGoal);
  return {
    avatarId: typeof raw.avatarId === "string" && raw.avatarId ? raw.avatarId : base.avatarId,
    weeklyGoal: Number.isFinite(weeklyGoal) ? Math.max(1, Math.min(7, weeklyGoal)) : base.weeklyGoal,
    monthlyGoal: Number.isFinite(monthlyGoal) ? Math.max(1, Math.min(31, monthlyGoal)) : base.monthlyGoal,
    nickname: typeof raw.nickname === "string" ? raw.nickname : base.nickname,
    email: typeof raw.email === "string" ? raw.email : base.email,
    phone: typeof raw.phone === "string" ? raw.phone : base.phone,
    birthDate: raw.birthDate ?? base.birthDate,
    xp: Number.isFinite(Number(raw.xp)) ? Number(raw.xp) : base.xp,
    level: Number.isFinite(Number(raw.level)) ? Number(raw.level) : base.level,
    lastDailyBonusDate: typeof raw.lastDailyBonusDate === "string" ? raw.lastDailyBonusDate : base.lastDailyBonusDate ?? null,
    weightKg: Number.isFinite(Number(raw.weightKg)) ? Number(raw.weightKg) : base.weightKg,
    heightCm: Number.isFinite(Number(raw.heightCm)) ? Number(raw.heightCm) : base.heightCm,
    gender: typeof raw.gender === "string" ? raw.gender : base.gender,
    activityLevel: typeof raw.activityLevel === "string" ? raw.activityLevel : base.activityLevel,
    nutritionGoal: typeof raw.nutritionGoal === "string" ? raw.nutritionGoal : base.nutritionGoal,
  };
}

function tryLocalDailyBonus(profile, workoutDate) {
  const today = toISODate();
  if (workoutDate !== today || profile.lastDailyBonusDate === today) return 0;
  profile.lastDailyBonusDate = today;
  profile.xp = (profile.xp || 0) + DAILY_BONUS_XP;
  profile.level = levelFromXp(profile.xp);
  return DAILY_BONUS_XP;
}

function diffUnlockedAchievements(before, after) {
  const was = new Set(before.filter((a) => a.unlocked).map((a) => a.id));
  return after
    .filter((a) => a.unlocked && !was.has(a.id))
    .map((a) => ({ title: a.title, emoji: a.emoji, xp: a.xp }));
}

function emptyWellnessStore() {
  return { nutrition: [], recovery: [], painNotes: [], foodEntries: [] };
}

function getUserBucket(db, userId) {
  if (!db.userData[userId]) {
    db.userData[userId] = {
      workouts: [],
      stats: computeStatsSnapshot([]),
      profile: defaultProfile(),
      wellness: emptyWellnessStore(),
    };
  }
  if (!db.userData[userId].wellness) db.userData[userId].wellness = emptyWellnessStore();
  db.userData[userId].profile = normalizeProfile(db.userData[userId].profile);
  return db.userData[userId];
}

function upsertByDate(list, entry, dateKey = "date") {
  const arr = Array.isArray(list) ? [...list] : [];
  const idx = arr.findIndex((x) => x[dateKey] === entry[dateKey]);
  if (idx >= 0) arr[idx] = { ...arr[idx], ...entry };
  else arr.push(entry);
  return arr;
}

async function wellnessGet() {
  if (hasNativeApi() && window.api.getWellness) return await window.api.getWellness();
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  return getUserBucket(db, session.userId).wellness;
}

async function wellnessSaveNutrition(entry) {
  if (hasNativeApi() && window.api.saveNutrition) return await window.api.saveNutrition(entry);
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  const w = bucket.wellness;
  const meta = {
    date: entry.date,
    waterMl: entry.waterMl,
    supplements: entry.supplements,
    notes: "",
  };
  const list = Array.isArray(w.nutrition) ? [...w.nutrition] : [];
  const idx = list.findIndex((n) => n.date === entry.date);
  if (idx >= 0) list[idx] = { ...list[idx], ...meta };
  else list.push({ date: entry.date, calories: 0, protein: 0, fat: 0, carbs: 0, ...meta });
  w.nutrition = buildNutritionDaysFromEntries(w.foodEntries || [], list);
  writeLocalDb(db);
  return w;
}

async function wellnessAddFood(entry) {
  if (hasNativeApi() && window.api.addFoodEntry) return await window.api.addFoodEntry(entry);
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  const w = bucket.wellness;
  if (!w.foodEntries) w.foodEntries = [];
  let maxId = 0;
  for (const f of w.foodEntries) {
    const n = Number(f.id);
    if (Number.isFinite(n) && n > maxId) maxId = n;
  }
  w.foodEntries.push({
    id: maxId + 1,
    date: entry.date,
    loggedAt: new Date().toISOString(),
    title: entry.title,
    calories: entry.calories,
    protein: entry.protein,
    fat: entry.fat,
    carbs: entry.carbs,
  });
  w.nutrition = buildNutritionDaysFromEntries(w.foodEntries, w.nutrition);
  writeLocalDb(db);
  return w;
}

async function wellnessRemoveFood(id) {
  if (hasNativeApi() && window.api.removeFoodEntry) return await window.api.removeFoodEntry(id);
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  const w = bucket.wellness;
  w.foodEntries = (w.foodEntries || []).filter((f) => f.id !== id);
  w.nutrition = buildNutritionDaysFromEntries(w.foodEntries, w.nutrition);
  writeLocalDb(db);
  return w;
}

async function wellnessSaveRecovery(entry) {
  if (hasNativeApi() && window.api.saveRecovery) return await window.api.saveRecovery(entry);
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  bucket.wellness.recovery = upsertByDate(bucket.wellness.recovery, entry);
  writeLocalDb(db);
  return bucket.wellness;
}

async function wellnessAddPain(entry) {
  if (hasNativeApi() && window.api.addPainNote) return await window.api.addPainNote(entry);
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  let maxId = 0;
  for (const p of bucket.wellness.painNotes) {
    const n = Number(p.id);
    if (Number.isFinite(n) && n > maxId) maxId = n;
  }
  bucket.wellness.painNotes.push({
    id: maxId + 1,
    date: entry.date,
    zone: entry.zone || null,
    painLevel: entry.painLevel,
    description: entry.description,
  });
  writeLocalDb(db);
  return bucket.wellness;
}

async function wellnessRemovePain(id) {
  if (hasNativeApi() && window.api.removePainNote) return await window.api.removePainNote(id);
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  bucket.wellness.painNotes = bucket.wellness.painNotes.filter((p) => p.id !== id);
  writeLocalDb(db);
  return bucket.wellness;
}

function computeStatsSnapshot(workouts) {
  const list = Array.isArray(workouts) ? workouts : [];
  let totalVolume = 0;
  const byDay = groupVolumeByDate(list);
  for (const v of byDay.values) totalVolume += v;

  let bestIdx = -1;
  for (let i = 0; i < byDay.values.length; i++) {
    if (bestIdx === -1 || byDay.values[i] > byDay.values[bestIdx]) bestIdx = i;
  }

  return {
    totalWorkouts: list.length,
    totalVolume,
    bestDay: bestIdx === -1 ? null : byDay.labels[bestIdx],
    bestDayVolume: bestIdx === -1 ? 0 : byDay.values[bestIdx],
    updatedAt: new Date().toISOString(),
  };
}

function applyStorePayload(payload) {
  state.workouts = Array.isArray(payload?.workouts) ? payload.workouts : [];
  state.stats = payload?.stats || computeStatsSnapshot(state.workouts);
  state.profile = normalizeProfile(payload?.profile);
  state.achievements = Array.isArray(payload?.achievements)
    ? payload.achievements.map(mapAchievementFromApi)
    : computeAchievements(state.workouts, state.profile);
  state.user = payload?.user || null;
}

/** @param {any} a */
function mapAchievementFromApi(a) {
  return {
    id: a.id || a.code,
    title: a.title,
    desc: a.desc || a.description,
    emoji: a.emoji,
    xp: a.xp ?? a.xpReward ?? 0,
    unlocked: !!a.unlocked,
    progress: a.progress,
  };
}

async function authGetSession() {
  if (hasNativeApi()) return await window.api.getSession();
  return readLocalSession();
}

async function authRegister(payload) {
  if (hasNativeApi()) {
    const res = await window.api.register(payload);
    if (!res.ok) throw new Error(res.error || "Ошибка регистрации.");
    return res.session;
  }

  const login = payload.login;
  const password = payload.password;

  const name = String(login).trim();
  if (name.length < 2) throw new Error("Логин должен быть не короче 2 символов.");
  if (password.length < 4) throw new Error("Пароль должен быть не короче 4 символов.");

  const db = readLocalDb();
  if (db.users.some((u) => u.login === name)) throw new Error("Пользователь с таким логином уже существует.");

  const user = {
    id: nextUserId(db),
    login: name,
    password,
    createdAt: new Date().toISOString(),
    nickname: payload.nickname,
    email: payload.email,
    phone: payload.phone,
    birthDate: payload.birthDate,
  };
  db.users.push(user);
  db.userData[user.id] = {
    workouts: [],
    stats: computeStatsSnapshot([]),
    profile: normalizeProfile({
      ...defaultProfile(),
      nickname: payload.nickname,
      email: payload.email,
      phone: payload.phone,
      birthDate: payload.birthDate,
    }),
  };
  writeLocalDb(db);

  const session = {
    userId: user.id,
    login: user.login,
    nickname: user.nickname || user.login,
  };
  writeLocalSession(session);
  return session;
}

async function authLogin(login, password) {
  if (hasNativeApi()) {
    const res = await window.api.login(login, password);
    if (!res.ok) throw new Error(res.error || "Ошибка входа.");
    return res.session;
  }

  const name = String(login).trim();
  const db = readLocalDb();
  const user = db.users.find((u) => u.login === name);
  const passOk = user && (user.password === password || user.passwordHash === password);
  if (!passOk) throw new Error("Неверный логин или пароль.");

  const session = {
    userId: user.id,
    login: user.login,
    nickname: user.nickname || user.login,
  };
  writeLocalSession(session);
  return session;
}

function clearAppState() {
  state.session = null;
  state.workouts = [];
  state.stats = null;
  state.profile = defaultProfile();
  state.achievements = [];
  state.user = null;
  state.editingId = null;
}

async function authLogout() {
  if (hasNativeApi()) {
    try {
      await window.api.logout();
    } catch {
      /* сессия всё равно сбрасывается локально */
    }
  }
  writeLocalSession(null);
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
  clearAppState();
}

async function storeGet() {
  if (hasNativeApi()) return await window.api.getStore();
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  const profile = bucket.profile;
  return {
    workouts: bucket.workouts,
    stats: bucket.stats || computeStatsSnapshot(bucket.workouts),
    profile,
    achievements: computeAchievements(bucket.workouts, profile),
    user: { createdAt: db.users.find((u) => u.id === session.userId)?.createdAt },
  };
}

async function leaderboardGet() {
  if (hasNativeApi() && window.api.getLeaderboard) return await window.api.getLeaderboard();
  const db = readLocalDb();
  const rows = db.users.map((u) => {
    const bucket = db.userData[u.id];
    const profile = normalizeProfile(bucket?.profile);
    return {
      id: u.id,
      nickname: profile.nickname || u.nickname || u.login,
      login: u.login,
      avatarId: profile.avatarId,
      xp: profile.xp ?? 0,
      level: profile.level ?? 1,
      workoutCount: (bucket?.workouts || []).length,
    };
  });
  rows.sort((a, b) => b.xp - a.xp || b.level - a.level);
  const session = readLocalSession();
  return { rows, currentUserId: session?.userId || null };
}

async function profileUpdate(patch) {
  if (hasNativeApi()) {
    const res = await window.api.updateProfile(patch);
    return res.profile;
  }
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  bucket.profile = normalizeProfile({ ...bucket.profile, ...patch });
  writeLocalDb(db);
  return bucket.profile;
}

async function storeAddWorkout(workout) {
  if (hasNativeApi()) return await window.api.addWorkout(workout);

  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  const beforeAch = computeAchievements(bucket.workouts, bucket.profile);
  bucket.workouts = [...bucket.workouts, { ...workout, id: workout.id || nextWorkoutId(bucket) }];
  bucket.stats = computeStatsSnapshot(bucket.workouts);
  const dailyBonusXp = tryLocalDailyBonus(bucket.profile, workout.date);
  const achievements = computeAchievements(bucket.workouts, bucket.profile);
  writeLocalDb(db);
  return {
    workouts: bucket.workouts,
    stats: bucket.stats,
    profile: bucket.profile,
    achievements,
    newAchievements: diffUnlockedAchievements(beforeAch, achievements),
    dailyBonusXp,
  };
}

async function storeUpdateWorkout(workout) {
  if (hasNativeApi()) return await window.api.updateWorkout(workout);

  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  const beforeAch = computeAchievements(bucket.workouts, bucket.profile);
  bucket.workouts = bucket.workouts.map((w) => (w.id === workout?.id ? workout : w));
  bucket.stats = computeStatsSnapshot(bucket.workouts);
  const dailyBonusXp = tryLocalDailyBonus(bucket.profile, workout.date);
  const achievements = computeAchievements(bucket.workouts, bucket.profile);
  writeLocalDb(db);
  return {
    workouts: bucket.workouts,
    stats: bucket.stats,
    profile: bucket.profile,
    achievements,
    newAchievements: diffUnlockedAchievements(beforeAch, achievements),
    dailyBonusXp,
  };
}

async function storeRemoveWorkout(id) {
  if (hasNativeApi()) {
    const res = await window.api.removeWorkout(id);
    if (res.profile) state.profile = normalizeProfile(res.profile);
    if (res.achievements) state.achievements = res.achievements.map(mapAchievementFromApi);
    return res;
  }
  const session = readLocalSession();
  if (!session) throw new Error("NOT_AUTHENTICATED");
  const db = readLocalDb();
  const bucket = getUserBucket(db, session.userId);
  bucket.workouts = bucket.workouts.filter((w) => w.id !== id);
  bucket.stats = computeStatsSnapshot(bucket.workouts);
  writeLocalDb(db);
  return { workouts: bucket.workouts, stats: bucket.stats };
}

function uid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toISODate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function safeNumber(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function calcWorkoutVolume(w) {
  return (w.exercises || []).reduce((sum, ex) => {
    const sets = safeNumber(ex.sets, 0);
    const reps = safeNumber(ex.reps, 0);
    const weight = safeNumber(ex.weight, 0);
    return sum + sets * reps * weight;
  }, 0);
}

function groupVolumeByDate(workouts) {
  const map = new Map();
  for (const w of workouts) {
    const prev = map.get(w.date) || 0;
    map.set(w.date, prev + calcWorkoutVolume(w));
  }
  const items = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return {
    labels: items.map(([d]) => d),
    values: items.map(([, v]) => v),
  };
}

function formatVolume(v) {
  if (!Number.isFinite(v)) return "0";
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(v);
}

function render() {
  initExerciseZoneSelect();
  renderForm();
  renderList();
  renderBodyMapView();
  if (state.activeTab === "progress") {
    renderChart();
    renderZoneChart();
    renderWeekCompare(compareWeeks(state.workouts));
    renderPersonalRecords(computePersonalRecords(state.workouts));
    renderBodyBalanceCoach(computeBodyBalance(state.workouts));
  }
  renderKpis();
  if (state.session) updateHeader(state.session, state.profile);
  if (state.activeTab === "profile") renderProfileExtras();
  if (state.activeTab === "progress") renderProgressExtras();
  if (state.activeTab === "achievements") renderAchievementsView();
  initTemplateChipsOnce();
}

function renderBodyMapView() {
  const date = /** @type {HTMLInputElement} */ ($("#date"))?.value || toISODate();
  const saved = getZonesForDate(state.workouts, date);

  const title = /** @type {HTMLInputElement} */ ($("#title"))?.value || "";
  const notes = /** @type {HTMLTextAreaElement} */ ($("#notes"))?.value || "";
  const exercises = getDraftExercisesFromUI();
  const draftZones = detectZonesFromText(`${title} ${notes} ${exercises.map((e) => e.name).join(" ")}`);

  /** @type {Set<import('./bodymap.js').MuscleZone>} */
  const preview = new Set();
  for (const z of draftZones) {
    if (!saved.has(z)) preview.add(z);
  }

  renderBodyMap($("#bodyMap"), saved, preview);
}

/** @param {boolean} [refreshAvatarPicker] */
function renderProfileExtras() {
  if (!state.session) return;
  const streak = calcStreak(state.workouts);
  const weekCount = countWorkoutsThisWeek(state.workouts);
  const monthCount = countWorkoutsThisMonth(state.workouts);
  updateProfilePanel(state.session, state.profile, { streak, weekCount, monthCount }, {
    memberSince: state.user?.createdAt || undefined,
  });
  updateHeader(state.session, state.profile);
}

function renderAchievementsView() {
  renderAchievementsGrid(state.achievements);
  loadLeaderboard();
}

async function loadLeaderboard() {
  try {
    const data = await leaderboardGet();
    renderLeaderboard(data);
  } catch {
    renderLeaderboard({ rows: [], currentUserId: null });
  }
}

function renderProgressExtras() {
  if (!state.session) return;
  const streak = calcStreak(state.workouts);
  const weekCount = countWorkoutsThisWeek(state.workouts);
  const unlocked = state.achievements.filter((a) => a.unlocked).length;
  const monthCount = countWorkoutsThisMonth(state.workouts);
  updateProgressPanel(state.profile, { streak, weekCount, unlockedAchievements: unlocked, monthCount });
}

function initTemplateChipsOnce() {
  if (state.templatesInited) return;
  const root = $("#templateChips");
  if (!root) return;
  for (const tpl of WORKOUT_TEMPLATES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "secondary";
    btn.textContent = tpl.title;
    btn.onclick = () => applyTemplate(tpl);
    root.appendChild(btn);
  }
  state.templatesInited = true;
}

/** @param {import('./templates.js').WorkoutTemplate} tpl */
function applyTemplate(tpl) {
  /** @type {HTMLInputElement} */ ($("#title")).value = tpl.title;
  $("#exerciseDraft").innerHTML = "";
  for (const ex of tpl.exercises) {
    /** @type {HTMLInputElement} */ ($("#exName")).value = ex.name;
    /** @type {HTMLInputElement} */ ($("#exSets")).value = String(ex.sets);
    /** @type {HTMLInputElement} */ ($("#exReps")).value = String(ex.reps);
    /** @type {HTMLInputElement} */ ($("#exWeight")).value = String(ex.weight);
    addExerciseToDraft();
  }
  /** @type {HTMLInputElement} */ ($("#exName")).value = "";
  renderBodyMapView();
}

function renderForm() {
  const date = /** @type {HTMLInputElement} */ ($("#date"));
  const title = /** @type {HTMLInputElement} */ ($("#title"));
  const notes = /** @type {HTMLTextAreaElement} */ ($("#notes"));
  const exName = /** @type {HTMLInputElement} */ ($("#exName"));
  const exSets = /** @type {HTMLInputElement} */ ($("#exSets"));
  const exReps = /** @type {HTMLInputElement} */ ($("#exReps"));
  const exWeight = /** @type {HTMLInputElement} */ ($("#exWeight"));
  const addBtn = /** @type {HTMLButtonElement} */ ($("#addWorkoutBtn"));
  const cancelBtn = /** @type {HTMLButtonElement} */ ($("#cancelEditBtn"));
  const saveLabel = $("#saveLabel");

  if (!date.value) date.value = toISODate();

  if (state.editingId) {
    addBtn.textContent = "Сохранить изменения";
    cancelBtn.style.display = "";
    saveLabel.textContent = "Редактирование записи";
  } else {
    addBtn.textContent = "Сохранить тренировку";
    cancelBtn.style.display = "none";
    saveLabel.textContent = "Шаг 1. Новая тренировка";
  }

  // keep exercise draft values as-is; no extra sync needed here
  void exName;
  void exSets;
  void exReps;
  void exWeight;
  void title;
  void notes;
}

function renderList() {
  const list = $("#list");
  list.innerHTML = "";

  const sorted = [...state.workouts].sort((a, b) => b.date.localeCompare(a.date));

  if (sorted.length === 0) {
    const empty = document.createElement("div");
    empty.className = "hint";
    empty.textContent = "Пока нет записей. Добавь первую тренировку слева — и увидишь график прогресса.";
    list.appendChild(empty);
    return;
  }

  for (const w of sorted) {
    const el = document.createElement("div");
    el.className = "item";

    const top = document.createElement("div");
    top.className = "itemTop";

    const left = document.createElement("div");
    const title = document.createElement("div");
    title.className = "itemTitle";
    title.textContent = w.title || "Тренировка";
    const meta = document.createElement("div");
    meta.className = "itemMeta";
    const vol = calcWorkoutVolume(w);
    meta.textContent = `${w.date} • упражнений: ${(w.exercises || []).length} • объём: ${formatVolume(vol)}`;
    left.appendChild(title);
    left.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "itemActions";

    const editBtn = document.createElement("button");
    editBtn.className = "secondary";
    editBtn.textContent = "Редакт.";
    editBtn.onclick = () => beginEdit(w.id);

    const delBtn = document.createElement("button");
    delBtn.className = "danger";
    delBtn.textContent = "Удалить";
    delBtn.onclick = async () => {
      await storeRemoveWorkout(w.id);
      await refreshFromStore();
    };

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    top.appendChild(left);
    top.appendChild(actions);

    const pills = document.createElement("div");
    pills.style.marginTop = "10px";
    pills.style.display = "flex";
    pills.style.flexWrap = "wrap";
    pills.style.gap = "8px";
    for (const ex of w.exercises || []) {
      const pill = document.createElement("span");
      pill.className = "pill";
      const zoneLabel = ex.zone && MUSCLE_ZONES[ex.zone] ? ` · ${MUSCLE_ZONES[ex.zone].label}` : "";
      pill.textContent = `${ex.name}: ${ex.sets}×${ex.reps} @ ${ex.weight}${zoneLabel}`;
      pills.appendChild(pill);
    }

    const notes = document.createElement("div");
    notes.className = "hint";
    notes.style.marginTop = "10px";
    notes.textContent = w.notes || "";

    el.appendChild(top);
    if ((w.exercises || []).length) el.appendChild(pills);
    if (w.notes) el.appendChild(notes);
    list.appendChild(el);
  }
}

function renderChart() {
  if (!isProgressPanelVisible()) return;
  const canvas = /** @type {HTMLCanvasElement} */ ($("#chart"));
  if (!canvas) return;

  const { labels, values } = groupWorkoutsByWeek(state.workouts);

  if (state.chart && state.chart.config.type !== "bar") {
    state.chart.destroy();
    state.chart = null;
  }

  if (state.chart) {
    state.chart.data.labels = labels;
    state.chart.data.datasets[0].data = values;
    state.chart.data.datasets[0].label = "Тренировок за неделю";
    state.chart.update();
    return;
  }

  state.chart = new Chart(canvas, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Тренировок за неделю",
          data: values,
          backgroundColor: "rgba(110,168,255,.55)",
          borderColor: "rgba(110,168,255,.95)",
          borderWidth: 1,
          borderRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: "#aab4e7" } },
        tooltip: { callbacks: { label: (ctx) => ` ${ctx.parsed.y} трен.` } },
      },
      scales: {
        x: { ticks: { color: "#aab4e7", maxRotation: 45 }, grid: { color: "rgba(255,255,255,.06)" } },
        y: {
          ticks: { color: "#aab4e7", stepSize: 1 },
          grid: { color: "rgba(255,255,255,.06)" },
          beginAtZero: true,
        },
      },
    },
  });
}

function renderZoneChart() {
  if (!isProgressPanelVisible()) return;
  const canvas = /** @type {HTMLCanvasElement} */ ($("#zoneChart"));
  const emptyEl = $("#zoneChartEmpty");
  if (!canvas) return;

  const { labels, values } = countZonesFromWorkouts(state.workouts);
  const hasData = values.length > 0;
  emptyEl?.classList.toggle("is-hidden", hasData);
  canvas.style.display = hasData ? "block" : "none";

  if (!hasData) {
    if (state.zoneChart) {
      state.zoneChart.destroy();
      state.zoneChart = null;
    }
    return;
  }

  const colors = [
    "rgba(110,168,255,.85)",
    "rgba(105,240,174,.85)",
    "rgba(255,202,40,.85)",
    "rgba(255,138,128,.85)",
    "rgba(179,157,255,.85)",
    "rgba(64,196,255,.85)",
    "rgba(255,110,110,.85)",
    "rgba(0,191,165,.85)",
    "rgba(255,109,0,.85)",
  ];

  if (state.zoneChart) {
    state.zoneChart.data.labels = labels;
    state.zoneChart.data.datasets[0].data = values;
    state.zoneChart.update();
    return;
  }

  state.zoneChart = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{ data: values, backgroundColor: colors.slice(0, values.length), borderWidth: 0 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { color: "#aab4e7", boxWidth: 12 } } },
    },
  });
}

function resizeChart() {
  if (!isProgressPanelVisible()) return;
  if (state.chart) state.chart.resize();
  if (state.zoneChart) state.zoneChart.resize();
}

function initExerciseZoneSelect() {
  if (state.exerciseZoneInited) return;
  const sel = /** @type {HTMLSelectElement | null} */ ($("#exZone"));
  if (!sel) return;
  for (const [id, meta] of Object.entries(MUSCLE_ZONES)) {
    if (id === "cardio") continue;
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = meta.label;
    sel.appendChild(opt);
  }
  state.exerciseZoneInited = true;
}

function calcTodaySnapshot(workouts) {
  const today = toISODate();
  let count = 0;
  let volume = 0;
  for (const w of Array.isArray(workouts) ? workouts : []) {
    if (w.date !== today) continue;
    count += 1;
    volume += calcWorkoutVolume(w);
  }
  return { count, volume };
}

function formatRuShortDate(iso) {
  if (!iso) return "—";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" });
}

function renderKpis() {
  const stats = state.stats || computeStatsSnapshot(state.workouts);
  const today = calcTodaySnapshot(state.workouts);

  const todayCount = $("#kpiTodayCount");
  const todayVol = $("#kpiTodayVolume");
  if (todayCount) {
    todayCount.textContent = String(today.count);
  }
  if (todayVol) {
    todayVol.textContent =
      today.count === 0 ? "нет записей" : `${formatVolume(today.volume)} объём`;
  }

  const totalWorkouts = $("#kpiTotalWorkouts");
  const totalVolume = $("#kpiTotalVolume");
  if (totalWorkouts) totalWorkouts.textContent = String(stats.totalWorkouts);
  if (totalVolume) totalVolume.textContent = formatVolume(stats.totalVolume);

  const bestDate = $("#kpiBestDayDate");
  const bestVol = $("#kpiBestDayVolume");
  if (bestDate) bestDate.textContent = stats.bestDay == null ? "—" : formatRuShortDate(stats.bestDay);
  if (bestVol) {
    bestVol.textContent =
      stats.bestDay == null ? "пока нет данных" : `${formatVolume(stats.bestDayVolume)} объём`;
  }
}

function resetForm() {
  /** @type {HTMLInputElement} */ ($("#date")).value = toISODate();
  /** @type {HTMLInputElement} */ ($("#title")).value = "";
  /** @type {HTMLTextAreaElement} */ ($("#notes")).value = "";
  /** @type {HTMLInputElement} */ ($("#exName")).value = "";
  /** @type {HTMLInputElement} */ ($("#exSets")).value = "3";
  /** @type {HTMLInputElement} */ ($("#exReps")).value = "10";
  /** @type {HTMLInputElement} */ ($("#exWeight")).value = "0";
  $("#exerciseDraft").innerHTML = "";
  state.editingId = null;
}

function getDraftExercisesFromUI() {
  const rows = /** @type {HTMLElement} */ ($("#exerciseDraft")).querySelectorAll("[data-ex-row]");
  const ex = [];
  for (const row of rows) {
    const name = row.querySelector("[data-ex-name]")?.textContent?.trim() || "";
    const sets = safeNumber(row.querySelector("[data-ex-sets]")?.textContent, 0);
    const reps = safeNumber(row.querySelector("[data-ex-reps]")?.textContent, 0);
    const weight = safeNumber(row.querySelector("[data-ex-weight]")?.textContent, 0);
    const zone = row.getAttribute("data-ex-zone") || null;
    if (!name) continue;
    ex.push({ name, sets, reps, weight, zone: zone || null });
  }
  return ex;
}

function addExerciseToDraft(exOverride) {
  const name = (exOverride?.name ?? /** @type {HTMLInputElement} */ ($("#exName")).value).trim();
  const sets = safeNumber(exOverride?.sets ?? (/** @type {HTMLInputElement} */ ($("#exSets"))).value, 0);
  const reps = safeNumber(exOverride?.reps ?? (/** @type {HTMLInputElement} */ ($("#exReps"))).value, 0);
  const weight = safeNumber(exOverride?.weight ?? (/** @type {HTMLInputElement} */ ($("#exWeight"))).value, 0);
  const zone = exOverride?.zone ?? (/** @type {HTMLSelectElement} */ ($("#exZone"))?.value || "") || null;
  if (!name) return;

  const draft = $("#exerciseDraft");
  const row = document.createElement("div");
  row.dataset.exRow = "1";
  if (zone) row.setAttribute("data-ex-zone", zone);
  row.style.display = "grid";
  row.style.gridTemplateColumns = "1.1fr .7fr .45fr .45fr .5fr auto";
  row.style.gap = "8px";
  row.style.alignItems = "center";
  row.style.marginTop = "8px";

  const mk = (text, attr) => {
    const s = document.createElement("span");
    s.className = "pill";
    s.style.justifyContent = "center";
    s.textContent = String(text);
    s.setAttribute(attr, "1");
    return s;
  };
  const n = mk(name, "data-ex-name");
  n.style.justifyContent = "flex-start";
  if (zone && MUSCLE_ZONES[zone]) {
    const zl = document.createElement("span");
    zl.className = "pill";
    zl.style.fontSize = "11px";
    zl.textContent = MUSCLE_ZONES[zone].label;
    n.appendChild(document.createTextNode(" "));
    n.appendChild(zl);
  }
  const s = mk(sets, "data-ex-sets");
  const r = mk(reps, "data-ex-reps");
  const w = mk(weight, "data-ex-weight");

  const del = document.createElement("button");
  del.className = "secondary";
  del.textContent = "—";
  del.title = "Убрать упражнение";
  del.onclick = () => {
    row.remove();
    renderBodyMapView();
  };

  row.appendChild(n);
  row.appendChild(s);
  row.appendChild(r);
  row.appendChild(w);
  row.appendChild(del);
  draft.appendChild(row);

  /** @type {HTMLInputElement} */ ($("#exName")).value = "";
  renderBodyMapView();
}

function beginEdit(id) {
  const w = state.workouts.find((x) => x.id === id);
  if (!w) return;
  state.editingId = id;

  /** @type {HTMLInputElement} */ ($("#date")).value = w.date;
  /** @type {HTMLInputElement} */ ($("#title")).value = w.title || "";
  /** @type {HTMLTextAreaElement} */ ($("#notes")).value = w.notes || "";

  const draft = $("#exerciseDraft");
  draft.innerHTML = "";
  for (const ex of w.exercises || []) {
    addExerciseToDraft({
      name: ex.name,
      sets: ex.sets,
      reps: ex.reps,
      weight: ex.weight,
      zone: ex.zone || null,
    });
  }

  /** @type {HTMLInputElement} */ ($("#exName")).value = "";

  render();
}

async function saveWorkoutFromForm() {
  const date = /** @type {HTMLInputElement} */ ($("#date")).value || toISODate();
  const title = /** @type {HTMLInputElement} */ ($("#title")).value.trim();
  const notes = /** @type {HTMLTextAreaElement} */ ($("#notes")).value.trim();
  const exercises = getDraftExercisesFromUI();

  let workoutId = state.editingId;
  if (!workoutId && !hasNativeApi()) {
    const session = readLocalSession();
    if (!session) throw new Error("NOT_AUTHENTICATED");
    const db = readLocalDb();
    const bucket = getUserBucket(db, session.userId);
    workoutId = nextWorkoutId(bucket);
  }

  const workout = {
    id: workoutId || 0,
    date,
    title: title || "Тренировка",
    notes,
    exercises,
  };

  const recordBreaks = detectRecordBreaks(state.workouts, workout);

  let res;
  if (state.editingId) {
    res = await storeUpdateWorkout(workout);
  } else {
    res = await storeAddWorkout(workout);
  }

  showRewardToasts(res?.newAchievements || [], res?.dailyBonusXp || 0, recordBreaks);
  resetForm();
  await refreshFromStore();
}

async function refreshFromStore() {
  if (!state.session?.userId) throw new Error("NOT_AUTHENTICATED");
  const store = await storeGet();
  applyStorePayload(store);
  if (state.session) updateHeader(state.session, state.profile);
  render();
}

async function enterApp(session) {
  clearAppState();
  state.session = session;
  state.activeTab = "diary";
  resetForm();
  await refreshFromStore();
  showApp(session, state.profile);
  renderProfileExtras();
  renderProgressExtras();
}

async function leaveApp() {
  if (state.chart) {
    state.chart.destroy();
    state.chart = null;
  }
  if (state.zoneChart) {
    state.zoneChart.destroy();
    state.zoneChart = null;
  }
  resetBodyMapMount();
  state.templatesInited = false;
  $("#list") && ($("#list").innerHTML = "");
  $("#achievementsGrid") && ($("#achievementsGrid").innerHTML = "");
  $("#leaderboardTable") && ($("#leaderboardTable").innerHTML = "");
  await authLogout();
  showLogin();
}

function wire() {
  $("#addExerciseBtn").addEventListener("click", () => addExerciseToDraft());
  $("#addWorkoutBtn").addEventListener("click", async () => saveWorkoutFromForm());
  $("#cancelEditBtn").addEventListener("click", () => {
    resetForm();
    render();
  });

  $("#title")?.addEventListener("input", () => renderBodyMapView());
  $("#notes")?.addEventListener("input", () => renderBodyMapView());
  $("#exName")?.addEventListener("input", () => renderBodyMapView());
  $("#date")?.addEventListener("change", () => renderBodyMapView());
}

async function main() {
  wire();
  initWellnessUI({
    onLoad: wellnessGet,
    onSaveNutrition: wellnessSaveNutrition,
    onSaveRecovery: wellnessSaveRecovery,
    onAddPain: wellnessAddPain,
    onRemovePain: wellnessRemovePain,
    onAddFood: wellnessAddFood,
    onRemoveFood: wellnessRemoveFood,
    getWorkouts: () => state.workouts,
    getProfile: () => state.profile,
  });

  initAppChrome({
    onTabChange: (tab) => {
      state.activeTab = tab;
      if (tab === "progress") {
        requestAnimationFrame(() => {
          renderProgressExtras();
          renderChart();
          renderZoneChart();
          renderWeekCompare(compareWeeks(state.workouts));
          renderPersonalRecords(computePersonalRecords(state.workouts));
          renderBodyBalanceCoach(computeBodyBalance(state.workouts));
          resizeChart();
        });
      } else if (tab === "profile") {
        renderProfileExtras();
      } else if (tab === "rating") {
        loadLeaderboard();
      } else if (tab === "achievements") {
        renderAchievementsView();
      } else if (tab === "wellness") {
        void loadAndRenderWellness();
      }
    },
    onProfileEditOpen: () => {
      if (!state.session) return null;
      return { session: state.session, profile: state.profile };
    },
    onProfileSave: async (patch) => {
      state.profile = await profileUpdate(patch);
      if (state.session) {
        state.session = { ...state.session, nickname: state.profile.nickname || state.session.nickname };
      }
      renderProfileExtras();
      updateHeader(state.session, state.profile);
      renderProgressExtras();
      if (state.activeTab === "wellness") refreshNutritionUI();
    },
  });

  initLoginUI({
    onLogin: async (login, password) => {
      const session = await authLogin(login, password);
      if (!session) throw new Error("Не удалось войти.");
      await enterApp(session);
    },
    onRegister: async (payload) => {
      const session = await authRegister(payload);
      if (!session) throw new Error("Не удалось зарегистрироваться.");
      await enterApp(session);
    },
    onLogout: async () => {
      await leaveApp();
    },
  });

  const session = await authGetSession();
  if (session) {
    try {
      await enterApp(session);
    } catch (err) {
      if (String(err?.message || err).includes("NOT_AUTHENTICATED")) {
        await authLogout();
        showLogin();
      } else {
        throw err;
      }
    }
  } else {
    showLogin();
  }
}

main();

