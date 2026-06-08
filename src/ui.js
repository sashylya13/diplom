import { AVATARS, getAvatar } from "./avatars.js";
import { xpProgressInLevel, levelTitle } from "./levels.js";
import { calcNutritionTargets, calcBmi, bmiCategory } from "./nutrition-calc.js";

const $ = (sel, root = document) => /** @type {HTMLElement} */ (root.querySelector(sel));

/** @typedef {{ userId: string, login: string, nickname?: string }} Session */
/** @typedef {{ avatarId: string, weeklyGoal: number, monthlyGoal?: number, nickname?: string, email?: string, phone?: string, birthDate?: string | null, xp?: number, level?: number, weightKg?: number | null, heightCm?: number | null, gender?: string, activityLevel?: string, nutritionGoal?: string }} Profile */

/** @type {{ onLogin?: (login: string, password: string) => Promise<void>, onRegister?: (payload: object) => Promise<void>, onLogout?: () => Promise<void>, onTabChange?: (tab: string) => void, onProfileSave?: (patch: object) => Promise<void>, onProfileEditOpen?: () => { session: Session, profile: Profile } | null }} */
let handlers = {};

export function initLoginUI(h) {
  handlers = { ...handlers, ...h };

  const form = /** @type {HTMLFormElement} */ ($("#loginForm"));
  const loginInput = /** @type {HTMLInputElement} */ ($("#loginName"));
  const passwordInput = /** @type {HTMLInputElement} */ ($("#loginPassword"));
  const confirmInput = /** @type {HTMLInputElement} */ ($("#loginPasswordConfirm"));
  const errorEl = $("#loginError");
  const submitBtn = /** @type {HTMLButtonElement} */ ($("#loginSubmitBtn"));
  const modeLoginBtn = /** @type {HTMLButtonElement} */ ($("#modeLoginBtn"));
  const modeRegisterBtn = /** @type {HTMLButtonElement} */ ($("#modeRegisterBtn"));
  const registerFields = $("#registerFields");
  const confirmBlock = $("#registerConfirmBlock");
  const subtitle = $("#loginSubtitle");

  let mode = "login";

  const setMode = (next) => {
    mode = next;
    const isLogin = mode === "login";
    modeLoginBtn.classList.toggle("active", isLogin);
    modeRegisterBtn.classList.toggle("active", !isLogin);
    submitBtn.textContent = isLogin ? "Войти" : "Создать аккаунт";
    registerFields?.classList.toggle("is-hidden", isLogin);
    confirmBlock?.classList.toggle("is-hidden", isLogin);
    if (subtitle) {
      subtitle.textContent = isLogin
        ? "Войдите в аккаунт — данные в SQL Server на вашем компьютере"
        : "Заполните профиль: ник, почта, телефон и день рождения";
    }
    errorEl.textContent = "";
  };

  modeLoginBtn.addEventListener("click", () => setMode("login"));
  modeRegisterBtn.addEventListener("click", () => {
    setMode("register");
    initPhoneField();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.textContent = "";
    const login = loginInput.value.trim();
    const password = passwordInput.value;
    if (!login || !password) {
      errorEl.textContent = "Введите логин и пароль.";
      return;
    }

    submitBtn.disabled = true;
    try {
      if (mode === "login") {
        await handlers.onLogin?.(login, password);
      } else {
        const payload = getRegisterPayload(login, password, confirmInput?.value || "");
        await handlers.onRegister?.(payload);
      }
    } catch (err) {
      errorEl.textContent = err instanceof Error ? err.message : "Не удалось выполнить вход.";
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function initPhoneField() {
  for (const id of ["regPhone", "profilePhoneInput"]) {
    const phone = /** @type {HTMLInputElement | null} */ ($(`#${id}`));
    if (!phone || phone.dataset.phoneInited) continue;
    phone.dataset.phoneInited = "1";
    if (!phone.value || phone.value === "") phone.value = "+7";

    phone.addEventListener("focus", () => {
      if (!phone.value.startsWith("+7")) phone.value = "+7";
    });

    phone.addEventListener("input", () => {
      let digits = phone.value.replace(/\D/g, "");
      if (!digits.startsWith("7")) digits = `7${digits.replace(/^7/, "")}`;
      digits = digits.slice(0, 11);
      if (digits.length <= 1) {
        phone.value = "+7";
        return;
      }
      const rest = digits.slice(1);
      let formatted = "+7";
      if (rest.length > 0) formatted += ` ${rest.slice(0, 3)}`;
      if (rest.length > 3) formatted += ` ${rest.slice(3, 6)}`;
      if (rest.length > 6) formatted += `-${rest.slice(6, 8)}`;
      if (rest.length > 8) formatted += `-${rest.slice(8, 10)}`;
      phone.value = formatted;
    });
  }
}

function normalizePhoneInput(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("8") && digits.length === 11) digits = `7${digits.slice(1)}`;
  if (digits.length === 10) digits = `7${digits}`;
  if (!digits.startsWith("7")) digits = `7${digits}`;
  digits = digits.slice(0, 11);
  if (digits.length < 11) throw new Error("Укажите телефон полностью: +7 и 10 цифр.");
  const rest = digits.slice(1);
  return `+7 ${rest.slice(0, 3)} ${rest.slice(3, 6)}-${rest.slice(6, 8)}-${rest.slice(8, 10)}`;
}

function getRegisterPayload(login, password, confirm) {
  const nickname = /** @type {HTMLInputElement} */ ($("#regNickname"))?.value.trim() || "";
  const email = /** @type {HTMLInputElement} */ ($("#regEmail"))?.value.trim() || "";
  const phoneRaw = /** @type {HTMLInputElement} */ ($("#regPhone"))?.value || "";
  const birthDate = /** @type {HTMLInputElement} */ ($("#regBirthDate"))?.value || "";

  if (password !== confirm) throw new Error("Пароли не совпадают.");
  if (nickname.length < 2) throw new Error("Укажите ник (минимум 2 символа).");
  if (!email.includes("@")) throw new Error("Укажите корректный e-mail.");
  const phone = normalizePhoneInput(phoneRaw);
  if (!birthDate) throw new Error("Укажите дату рождения.");

  return { login, password, nickname, email, phone, birthDate };
}

export function initAppChrome(h) {
  handlers = { ...handlers, ...h };

  $("#mainTabs")?.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-tab") || "diary";
      switchTab(tab);
      handlers.onTabChange?.(tab);
    });
  });

  $("#headerProfileBtn")?.addEventListener("click", () => switchTab("profile"));

  const profileLogoutBtn = /** @type {HTMLButtonElement | null} */ ($("#profileLogoutBtn"));
  profileLogoutBtn?.addEventListener("click", async () => {
    profileLogoutBtn.disabled = true;
    try {
      await handlers.onLogout?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Не удалось выйти из аккаунта.");
    } finally {
      profileLogoutBtn.disabled = false;
    }
  });

  initPhoneField();

  const goalInput = /** @type {HTMLInputElement | null} */ ($("#weeklyGoalInput"));
  goalInput?.addEventListener("input", () => {
    const val = Number(goalInput.value);
    $("#weeklyGoalLabel").textContent = `${val} ${pluralWorkouts(val)} в неделю`;
  });

  const monthInput = /** @type {HTMLInputElement | null} */ ($("#monthlyGoalInput"));
  monthInput?.addEventListener("input", () => {
    const val = Number(monthInput.value);
    $("#monthlyGoalLabel").textContent = `${val} ${pluralWorkouts(val)} в месяц`;
  });

  $("#profileEditOpenBtn")?.addEventListener("click", () => {
    const ctx = handlers.onProfileEditOpen?.();
    if (ctx) openProfileEdit(ctx.session, ctx.profile);
  });

  $("#profileEditCancelBtn")?.addEventListener("click", () => closeProfileEdit());

  $("#profileSaveBtn")?.addEventListener("click", async () => {
    const hint = $("#profileSaveHint");
    const btn = /** @type {HTMLButtonElement | null} */ ($("#profileSaveBtn"));
    if (hint) hint.textContent = "";
    if (btn) btn.disabled = true;
    try {
      const patch = {
        nickname: /** @type {HTMLInputElement} */ ($("#profileNicknameInput"))?.value.trim(),
        email: /** @type {HTMLInputElement} */ ($("#profileEmailInput"))?.value.trim(),
        phone: /** @type {HTMLInputElement} */ ($("#profilePhoneInput"))?.value.trim(),
        avatarId: getSelectedAvatarId(),
        weeklyGoal: Number(/** @type {HTMLInputElement} */ ($("#weeklyGoalInput"))?.value) || 3,
        monthlyGoal: Number(/** @type {HTMLInputElement} */ ($("#monthlyGoalInput"))?.value) || 10,
        weightKg: Number(/** @type {HTMLInputElement} */ ($("#profileWeightKg"))?.value) || null,
        heightCm: Number(/** @type {HTMLInputElement} */ ($("#profileHeightCm"))?.value) || null,
        gender: /** @type {HTMLSelectElement} */ ($("#profileGender"))?.value || "male",
        activityLevel: /** @type {HTMLSelectElement} */ ($("#profileActivity"))?.value || "moderate",
        nutritionGoal: /** @type {HTMLSelectElement} */ ($("#profileNutritionGoal"))?.value || "maintain",
      };
      await handlers.onProfileSave?.(patch);
      if (hint) hint.textContent = "Сохранено.";
      closeProfileEdit();
    } catch (err) {
      if (hint) hint.textContent = err instanceof Error ? err.message : "Ошибка сохранения.";
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

/** @param {string | null} selectedId */
export function renderAvatarPicker(selectedId) {
  const root = $("#avatarPicker");
  if (!root) return;
  root.innerHTML = "";

  for (const av of AVATARS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "avatarOption";
    btn.title = av.label;
    btn.style.background = av.bg;
    if (av.id === selectedId) btn.classList.add("selected");

    const emoji = document.createElement("span");
    emoji.className = "avatarOptionEmoji";
    emoji.textContent = av.emoji;
    btn.appendChild(emoji);

    btn.dataset.avatarId = av.id;
    btn.addEventListener("click", () => {
      root.querySelectorAll(".avatarOption").forEach((el) => el.classList.remove("selected"));
      btn.classList.add("selected");
    });

    root.appendChild(btn);
  }
}

function getSelectedAvatarId() {
  const selected = /** @type {HTMLElement | null} */ ($("#avatarPicker")?.querySelector(".avatarOption.selected"));
  return selected?.dataset.avatarId || null;
}

/** @param {Session} session @param {Profile | null} profile */
export function openProfileEdit(session, profile) {
  const display = profile?.nickname || session.nickname || session.login;
  const goal = Math.max(1, Math.min(7, Number(profile?.weeklyGoal) || 3));
  const monthlyGoal = Math.max(1, Math.min(31, Number(profile?.monthlyGoal) || 10));

  const nickInput = /** @type {HTMLInputElement | null} */ ($("#profileNicknameInput"));
  const emailInput = /** @type {HTMLInputElement | null} */ ($("#profileEmailInput"));
  const phoneInput = /** @type {HTMLInputElement | null} */ ($("#profilePhoneInput"));
  const goalInput = /** @type {HTMLInputElement | null} */ ($("#weeklyGoalInput"));
  const monthInput = /** @type {HTMLInputElement | null} */ ($("#monthlyGoalInput"));

  if (nickInput) nickInput.value = profile?.nickname || display;
  if (emailInput) emailInput.value = profile?.email || "";
  if (phoneInput) {
    phoneInput.value = profile?.phone || "";
    if (!phoneInput.dataset.phoneInited) initPhoneField();
  }
  if (goalInput) goalInput.value = String(goal);
  if (monthInput) monthInput.value = String(monthlyGoal);
  $("#weeklyGoalLabel").textContent = `${goal} ${pluralWorkouts(goal)} в неделю`;
  $("#monthlyGoalLabel").textContent = `${monthlyGoal} ${pluralWorkouts(monthlyGoal)} в месяц`;

  const weightEl = /** @type {HTMLInputElement | null} */ ($("#profileWeightKg"));
  const heightEl = /** @type {HTMLInputElement | null} */ ($("#profileHeightCm"));
  if (weightEl) weightEl.value = profile?.weightKg != null ? String(profile.weightKg) : "";
  if (heightEl) heightEl.value = profile?.heightCm != null ? String(profile.heightCm) : "";
  const genderEl = /** @type {HTMLSelectElement | null} */ ($("#profileGender"));
  const activityEl = /** @type {HTMLSelectElement | null} */ ($("#profileActivity"));
  const nutGoalEl = /** @type {HTMLSelectElement | null} */ ($("#profileNutritionGoal"));
  if (genderEl) genderEl.value = profile?.gender || "male";
  if (activityEl) activityEl.value = profile?.activityLevel || "moderate";
  if (nutGoalEl) nutGoalEl.value = profile?.nutritionGoal || "maintain";

  renderAvatarPicker(profile?.avatarId || null);
  $("#profileSaveHint").textContent = "";

  $("#profileEditPanel")?.classList.remove("is-hidden");
  $("#profileEditOpenBtn")?.classList.add("is-hidden");
}

export function closeProfileEdit() {
  $("#profileEditPanel")?.classList.add("is-hidden");
  $("#profileEditOpenBtn")?.classList.remove("is-hidden");
}

export function switchTab(tab) {
  if (tab !== "profile") closeProfileEdit();

  const panels = {
    diary: $("#panelDiary"),
    progress: $("#panelProgress"),
    rating: $("#panelRating"),
    achievements: $("#panelAchievements"),
    wellness: $("#panelWellness"),
    profile: $("#panelProfile"),
  };

  $("#mainTabs")?.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
  });

  for (const [key, el] of Object.entries(panels)) {
    el?.classList.toggle("is-hidden", key !== tab);
  }
}

export function isDiaryPanelVisible() {
  const panel = $("#panelDiary");
  return !!panel && !panel.classList.contains("is-hidden");
}

export function isProgressPanelVisible() {
  const panel = $("#panelProgress");
  return !!panel && !panel.classList.contains("is-hidden");
}

/** @param {Session} session @param {Profile | null} profile */
export function showApp(session, profile) {
  $("#loginScreen")?.classList.add("is-hidden");
  $("#appShell")?.classList.remove("is-hidden");
  updateHeader(session, profile);
  switchTab("diary");
}

export function showLogin() {
  $("#loginScreen")?.classList.remove("is-hidden");
  $("#appShell")?.classList.add("is-hidden");
  const loginInput = /** @type {HTMLInputElement | null} */ ($("#loginName"));
  const passwordInput = /** @type {HTMLInputElement | null} */ ($("#loginPassword"));
  const confirmInput = /** @type {HTMLInputElement | null} */ ($("#loginPasswordConfirm"));
  const errorEl = $("#loginError");
  if (loginInput) loginInput.value = "";
  if (passwordInput) passwordInput.value = "";
  if (confirmInput) confirmInput.value = "";
  if (errorEl) errorEl.textContent = "";

  $("#registerFields")?.classList.add("is-hidden");
  $("#registerConfirmBlock")?.classList.add("is-hidden");
  const regNick = /** @type {HTMLInputElement | null} */ ($("#regNickname"));
  const regEmail = /** @type {HTMLInputElement | null} */ ($("#regEmail"));
  const regPhoneEl = /** @type {HTMLInputElement | null} */ ($("#regPhone"));
  const regBirth = /** @type {HTMLInputElement | null} */ ($("#regBirthDate"));
  if (regNick) regNick.value = "";
  if (regEmail) regEmail.value = "";
  if (regPhoneEl) {
    regPhoneEl.value = "+7";
    delete regPhoneEl.dataset.phoneInited;
  }
  if (regBirth) regBirth.value = "";
  if (regPhone) regPhone.value = "+7";

  const modeLoginBtn = /** @type {HTMLButtonElement | null} */ ($("#modeLoginBtn"));
  const modeRegisterBtn = /** @type {HTMLButtonElement | null} */ ($("#modeRegisterBtn"));
  const submitBtn = /** @type {HTMLButtonElement | null} */ ($("#loginSubmitBtn"));
  modeLoginBtn?.classList.add("active");
  modeRegisterBtn?.classList.remove("active");
  if (submitBtn) submitBtn.textContent = "Войти";
}

/** @param {Session} session @param {Profile | null} profile */
export function updateHeader(session, profile) {
  const badge = $("#userBadge");
  const display = profile?.nickname || session.nickname || session.login;
  if (badge) badge.textContent = display;
  applyAvatarToEl($("#headerAvatar"), profile?.avatarId);

  const lvl = profile?.level ?? 1;
  const levelEl = $("#headerLevel");
  if (levelEl) levelEl.textContent = String(lvl);
  if (levelEl?.parentElement) levelEl.parentElement.title = levelTitle(lvl);
}

/** @param {Profile | null} profile @param {{ streak: number, weekCount: number, monthCount?: number }} [extras] @param {{ memberSince?: string }} [opts] */
export function updateProfilePanel(session, profile, extras, opts) {
  const av = getAvatar(profile?.avatarId);
  applyAvatarToEl($("#profileAvatarLarge"), profile?.avatarId, true);
  const display = profile?.nickname || session.nickname || session.login;
  const loginEl = $("#profileLogin");
  if (loginEl) loginEl.textContent = display;

  const rankEl = $("#profileLevelTitle");
  if (rankEl) rankEl.textContent = levelTitle(profile?.level ?? 1);

  if (opts?.memberSince) {
    $("#profileMemberSince").textContent = `В дневнике с ${formatRuDate(opts.memberSince)}`;
  }

  const contacts = [];
  if (profile?.email) contacts.push(profile.email);
  if (profile?.phone) contacts.push(profile.phone);
  if (profile?.birthDate) contacts.push(`Д.р. ${formatRuDate(profile.birthDate)}`);
  $("#profileContacts").textContent = contacts.length ? contacts.join(" · ") : "—";

  const goal = Math.max(1, Math.min(7, Number(profile?.weeklyGoal) || 3));
  $("#profileWeekGoal").textContent = String(goal);
  $("#profileLevel").textContent = String(profile?.level ?? 1);

  renderProfileBodyStats(profile);

  if (extras) {
    const monthlyGoal = Math.max(1, Math.min(31, Number(profile?.monthlyGoal) || 10));
    const monthCount = extras.monthCount ?? 0;
    updateMonthProgress(monthCount, monthlyGoal);
    $("#profileStreak").textContent = String(extras.streak);
    $("#profileWeekCount").textContent = String(extras.weekCount);
    const pct = Math.min(100, Math.round((extras.weekCount / goal) * 100));
    const bar = /** @type {HTMLElement | null} */ ($("#weekProgressBar"));
    if (bar) bar.style.width = `${pct}%`;
    $("#weekProgressLabel").textContent = `Прогресс недели: ${extras.weekCount} из ${goal}`;
  }
}

/** @param {Profile | null} profile @param {{ streak: number, weekCount: number, unlockedAchievements: number, monthCount?: number }} extras */
export function updateProgressPanel(profile, extras) {
  const xp = profile?.xp ?? 0;
  const prog = xpProgressInLevel(xp);
  $("#progressLevel").textContent = String(prog.level);
  const titleEl = $("#progressLevelTitle");
  if (titleEl) titleEl.textContent = levelTitle(prog.level);
  $("#progressXp").textContent = `${prog.current} / ${prog.needed} XP`;
  const bar = /** @type {HTMLElement | null} */ ($("#levelProgressBar"));
  if (bar) bar.style.width = `${prog.percent}%`;
  $("#levelProgressLabel").textContent = `До уровня ${prog.level + 1}: ${prog.needed - prog.current} XP`;
  $("#progressStreak").textContent = String(extras.streak);
  $("#progressWeekCount").textContent = String(extras.weekCount);
  $("#progressAchCount").textContent = String(extras.unlockedAchievements);
}

/** @param {import('./achievements.js').Achievement[]} items */
export function renderAchievementsGrid(items) {
  const root = $("#achievementsGrid");
  if (!root) return;
  root.innerHTML = "";

  for (const a of items) {
    const card = document.createElement("div");
    card.className = `achievementCard${a.unlocked ? " unlocked" : ""}`;

    const emoji = document.createElement("div");
    emoji.className = "achievementEmoji";
    emoji.textContent = a.emoji;

    const title = document.createElement("div");
    title.className = "achievementTitle";
    title.textContent = a.title;

    const desc = document.createElement("div");
    desc.className = "hint";
    desc.textContent = a.desc;

    const xp = document.createElement("div");
    xp.className = "achievementXp";
    xp.textContent = a.xp ? `+${a.xp} XP` : "";

    card.appendChild(emoji);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(xp);

    if (a.progress && !a.unlocked) {
      const prog = document.createElement("div");
      prog.className = "achievementProgress";
      prog.textContent = a.progress;
      card.appendChild(prog);
    }

    root.appendChild(card);
  }
}

/** @param {{ rows: any[], currentUserId: string | null }} data */
export function renderLeaderboard(data) {
  const root = $("#leaderboardTable");
  if (!root) return;
  const rows = data?.rows || [];

  if (!rows.length) {
    root.innerHTML = '<div class="hint">Пока нет участников в рейтинге.</div>';
    return;
  }

  const table = document.createElement("table");
  table.className = "leaderboardTable";
  table.innerHTML = `
    <thead>
      <tr>
        <th>#</th>
        <th>Спортсмен</th>
        <th>Ур.</th>
        <th>XP</th>
        <th>Трен.</th>
      </tr>
    </thead>
  `;
  const tbody = document.createElement("tbody");

  rows.forEach((row, idx) => {
    const tr = document.createElement("tr");
    const isMe = String(row.id) === String(data.currentUserId);
    if (isMe) tr.classList.add("leaderboardRow--me");
    const av = getAvatar(row.avatarId);
    const medal = idx === 0 ? "🥇 " : idx === 1 ? "🥈 " : idx === 2 ? "🥉 " : "";
    tr.innerHTML = `
      <td>${medal}${idx + 1}</td>
      <td><span class="lbAvatar" style="background:${av.bg}">${av.emoji}</span> ${escapeHtml(row.nickname || row.login)}${isMe ? " <span class='lbYou'>(вы)</span>" : ""}</td>
      <td>${row.level ?? 1}</td>
      <td>${row.xp ?? 0}</td>
      <td>${row.workoutCount ?? 0}</td>
    `;
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  root.innerHTML = "";
  root.appendChild(table);
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** @param {HTMLElement | null} el @param {string | undefined} avatarId @param {boolean} large */
function applyAvatarToEl(el, avatarId, large = false) {
  if (!el) return;
  const av = getAvatar(avatarId);
  el.textContent = av.emoji;
  el.style.background = av.bg;
  if (large) el.classList.add("profileAvatarLarge");
}

function pluralWorkouts(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "тренировка";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "тренировки";
  return "тренировок";
}

/** @param {Profile | null} profile */
function renderProfileBodyStats(profile) {
  const el = $("#profileBodyStats");
  if (!el) return;
  const targets = calcNutritionTargets(profile);
  if (!targets) {
    el.textContent = "Укажите вес и рост в «Редактировать профиль» — покажем ИМТ и дневную норму калорий и БЖУ.";
    return;
  }
  el.innerHTML = `
    <strong>ИМТ ${targets.bmi}</strong> (${targets.bmiLabel}) · цель <strong>${targets.calories} ккал/день</strong><br/>
    Белки <strong>${targets.protein} г</strong> · жиры <strong>${targets.fat} г</strong> · углеводы <strong>${targets.carbs} г</strong> · вода ~${targets.waterMl} мл
  `;
}

/** @param {{ type: string, label: string, missing: number }[]} alerts */
export function showNutritionAlerts(alerts) {
  const stack = $("#toastStack");
  const banner = $("#macroAlertBanner");
  if (!alerts?.length) {
    banner?.classList.add("is-hidden");
    return;
  }
  const protein = alerts.find((a) => a.type === "protein");
  const main = protein || alerts[0];
  if (banner) {
    banner.classList.remove("is-hidden");
    banner.textContent = `Не хватает ${main.label}: ~${main.missing} (сейчас ${main.current} из ${main.target}). Добавьте приём пищи.`;
  }
  if (stack && protein) {
    pushToast(stack, "🥩 Недобор белка", `Осталось ~${protein.missing} г (${protein.current}/${protein.target} г)`);
  }
}

function formatRuDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ru-RU");
}

/** @param {{ thisWeek: number, lastWeek: number, thisExercises: number, lastExercises: number }} data */
export function renderWeekCompare(data) {
  const root = $("#weekCompare");
  if (!root) return;

  const wDelta = data.thisWeek - data.lastWeek;
  const eDelta = data.thisExercises - data.lastExercises;

  root.innerHTML = "";

  root.appendChild(makeCompareRow("Тренировок", data.thisWeek, data.lastWeek, wDelta));
  root.appendChild(makeCompareRow("Упражнений", data.thisExercises, data.lastExercises, eDelta));
}

function makeCompareRow(label, current, previous, delta) {
  const row = document.createElement("div");
  row.className = "weekCompareRow";
  const left = document.createElement("div");
  const lbl = document.createElement("div");
  lbl.className = "weekCompareLabel";
  lbl.textContent = label;
  const val = document.createElement("div");
  val.className = "weekCompareValue";
  val.textContent = `${current} (было ${previous})`;
  left.appendChild(lbl);
  left.appendChild(val);

  const deltaEl = document.createElement("div");
  deltaEl.className = "weekCompareDelta";
  if (delta > 0) {
    deltaEl.classList.add("up");
    deltaEl.textContent = `+${delta} к прошлой неделе`;
  } else if (delta < 0) {
    deltaEl.classList.add("down");
    deltaEl.textContent = `${delta} к прошлой неделе`;
  } else {
    deltaEl.classList.add("flat");
    deltaEl.textContent = "без изменений";
  }

  row.appendChild(left);
  row.appendChild(deltaEl);
  return row;
}

/** @param {{ code?: string, title: string, emoji: string, xp?: number }[]} granted @param {number} [dailyBonusXp] @param {{ name: string, weight: number, previous: number }[]} [recordBreaks] */
export function showRewardToasts(granted, dailyBonusXp = 0, recordBreaks = []) {
  const stack = $("#toastStack");
  if (!stack) return;

  if (dailyBonusXp > 0) {
    pushToast(stack, "☀️ Ежедневный бонус", `+${dailyBonusXp} XP за тренировку сегодня`);
  }

  for (const r of recordBreaks || []) {
    const prev = r.previous > 0 ? ` (было ${r.previous} кг)` : "";
    pushToast(stack, "🏅 Личный рекорд!", `${r.name}: ${r.weight} кг${prev}`);
  }

  for (const a of granted || []) {
    pushToast(
      stack,
      `${a.emoji || "🏆"} ${a.title}`,
      a.xp ? `+${a.xp} XP` : "Новое достижение"
    );
  }
}

/** @param {import('./records.js').ReturnType<import('./records.js').computePersonalRecords>} records */
export function renderPersonalRecords(records) {
  const root = $("#personalRecordsList");
  if (!root) return;
  root.innerHTML = "";

  const list = Array.isArray(records) ? records : [];
  if (!list.length) {
    root.innerHTML = '<div class="hint">Пока нет рекордов. Добавьте упражнения с весом (кг) в дневнике.</div>';
    return;
  }

  for (const rec of list.slice(0, 20)) {
    const row = document.createElement("div");
    row.className = "personalRecordRow";

    const name = document.createElement("div");
    name.className = "personalRecordName";
    name.textContent = rec.name;

    const meta = document.createElement("div");
    meta.className = "personalRecordMeta";
    const date = rec.weightDate ? formatRuDate(rec.weightDate) : "—";
    meta.textContent =
      rec.maxWeight > 0
        ? `${rec.sets}×${rec.reps} · ${date}`
        : `Объём ${formatVolumeRu(rec.maxVolume)} · ${rec.volumeDate ? formatRuDate(rec.volumeDate) : "—"}`;

    const weight = document.createElement("div");
    weight.className = "personalRecordWeight";
    if (rec.maxWeight > 0) {
      weight.innerHTML = `${rec.maxWeight} <span>кг</span>`;
    } else {
      weight.innerHTML = `${formatVolumeRu(rec.maxVolume)} <span>объём</span>`;
    }

    row.appendChild(name);
    row.appendChild(meta);
    row.appendChild(weight);
    root.appendChild(row);
  }
}

function formatVolumeRu(v) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(v);
}

/** @param {ReturnType<import('./records.js').computeBodyBalance>} balance */
export function renderBodyBalanceCoach(balance) {
  const root = $("#bodyBalanceCoach");
  if (!root) return;
  root.innerHTML = "";

  const scoreRow = document.createElement("div");
  scoreRow.className = "balanceScoreRing";

  const circle = document.createElement("div");
  circle.className = "balanceScoreCircle";
  circle.style.setProperty("--pct", String(balance.score));

  const num = document.createElement("div");
  num.className = "balanceScoreNum";
  num.textContent = String(balance.score);

  const lbl = document.createElement("div");
  lbl.className = "balanceScoreLabel";
  lbl.textContent = "баланс";

  circle.appendChild(num);
  circle.appendChild(lbl);

  const tip = document.createElement("div");
  tip.className = "balanceCoachTip";
  tip.textContent = balance.tip;

  scoreRow.appendChild(circle);
  scoreRow.appendChild(tip);
  root.appendChild(scoreRow);

  const bars = document.createElement("div");
  bars.className = "balanceZoneBars";

  const maxPct = Math.max(1, ...balance.zones.map((z) => z.pct));
  for (const z of balance.zones) {
    const isBlind = balance.forgotten.some((f) => f.zone === z.zone);
    const row = document.createElement("div");
    row.className = `balanceZoneRow${isBlind ? " is-blind" : ""}`;

    const label = document.createElement("span");
    label.className = "balanceZoneLabel";
    label.textContent = z.label;

    const track = document.createElement("div");
    track.className = "balanceZoneBarTrack";
    const fill = document.createElement("div");
    fill.className = "balanceZoneBarFill";
    fill.style.width = `${Math.round((z.pct / maxPct) * 100)}%`;
    track.appendChild(fill);

    const pct = document.createElement("span");
    pct.className = "balanceZonePct";
    pct.textContent = isBlind ? "0%" : `${z.pct}%`;

    row.appendChild(label);
    row.appendChild(track);
    row.appendChild(pct);
    bars.appendChild(row);
  }

  root.appendChild(bars);
}

function pushToast(stack, title, body) {
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<div class="toastTitle">${escapeHtml(title)}</div><div class="toastBody">${escapeHtml(body)}</div>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity .3s";
    setTimeout(() => el.remove(), 320);
  }, 4500);
}

/** @param {number} monthCount @param {number} monthlyGoal */
export function updateMonthProgress(monthCount, monthlyGoal) {
  const goal = Math.max(1, Math.min(31, monthlyGoal || 10));
  const pct = Math.min(100, Math.round((monthCount / goal) * 100));
  const bar = /** @type {HTMLElement | null} */ ($("#monthProgressBar"));
  if (bar) bar.style.width = `${pct}%`;
  const label = $("#monthProgressLabel");
  if (label) label.textContent = `Прогресс месяца: ${monthCount} из ${goal}`;
}
