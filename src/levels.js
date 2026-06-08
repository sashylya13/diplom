export const XP_PER_LEVEL = 100;
export const DAILY_BONUS_XP = 25;

/** @param {number} level */
export function levelTitle(level) {
  const l = Math.max(1, Number(level) || 1);
  if (l >= 20) return "Легенда зала";
  if (l >= 15) return "Мастер";
  if (l >= 10) return "Профи";
  if (l >= 7) return "Опытный";
  if (l >= 4) return "Любитель";
  if (l >= 2) return "Новичок+";
  return "Новичок";
}

/** @param {number} xp */
export function levelFromXp(xp) {
  const safe = Math.max(0, Number(xp) || 0);
  return Math.max(1, Math.floor(safe / XP_PER_LEVEL) + 1);
}

/** @param {number} xp */
export function xpProgressInLevel(xp) {
  const safe = Math.max(0, Number(xp) || 0);
  const current = safe % XP_PER_LEVEL;
  return {
    current,
    needed: XP_PER_LEVEL,
    percent: Math.round((current / XP_PER_LEVEL) * 100),
    level: levelFromXp(safe),
  };
}
