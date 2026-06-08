const db = require("../electron/db.cjs");

(async () => {
  try {
    await db.testConnection();
    await db.ensureAchievementDefsSeeded();
    console.log("Достижения записаны в БД с правильной кодировкой (UTF-8).");
    process.exit(0);
  } catch (err) {
    console.error("Ошибка:", err.message || err);
    process.exit(1);
  }
})();
