/** @typedef {{ id: string, emoji: string, label: string, bg: string }} Avatar */

/** @type {Avatar[]} */
export const AVATARS = [
  { id: "lift", emoji: "🏋️", label: "Штанга", bg: "linear-gradient(135deg, #3d5afe, #1a237e)" },
  { id: "run", emoji: "🏃", label: "Бег", bg: "linear-gradient(135deg, #00bfa5, #004d40)" },
  { id: "cycle", emoji: "🚴", label: "Вело", bg: "linear-gradient(135deg, #ff6d00, #bf360c)" },
  { id: "swim", emoji: "🏊", label: "Плавание", bg: "linear-gradient(135deg, #00b0ff, #01579b)" },
  { id: "box", emoji: "🥊", label: "Бокс", bg: "linear-gradient(135deg, #e53935, #4a148c)" },
  { id: "muscle", emoji: "💪", label: "Сила", bg: "linear-gradient(135deg, #7c4dff, #311b92)" },
  { id: "fire", emoji: "🔥", label: "Интенсив", bg: "linear-gradient(135deg, #ff5722, #880e4f)" },
  { id: "star", emoji: "⭐", label: "Звезда", bg: "linear-gradient(135deg, #ffd600, #f57f17)" },
  { id: "target", emoji: "🎯", label: "Цель", bg: "linear-gradient(135deg, #69f0ae, #1b5e20)" },
  { id: "trophy", emoji: "🏆", label: "Чемпион", bg: "linear-gradient(135deg, #ffca28, #e65100)" },
  { id: "zen", emoji: "🧘", label: "Баланс", bg: "linear-gradient(135deg, #b388ff, #4527a0)" },
  { id: "rocket", emoji: "🚀", label: "Рост", bg: "linear-gradient(135deg, #40c4ff, #0d47a1)" },
];

const DEFAULT_AVATAR_ID = "lift";

/** @param {string | null | undefined} id */
export function getAvatar(id) {
  return AVATARS.find((a) => a.id === id) || AVATARS.find((a) => a.id === DEFAULT_AVATAR_ID) || AVATARS[0];
}

export function defaultProfile() {
  return {
    avatarId: DEFAULT_AVATAR_ID,
    weeklyGoal: 3,
    monthlyGoal: 10,
    nickname: "",
    email: "",
    phone: "",
    birthDate: null,
    xp: 0,
    level: 1,
    weightKg: null,
    heightCm: null,
    gender: "male",
    activityLevel: "moderate",
    nutritionGoal: "maintain",
  };
}
