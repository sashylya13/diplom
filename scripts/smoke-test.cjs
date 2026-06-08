const db = require("../electron/db.cjs");

(async () => {
  const login = `test_${Date.now()}`;
  try {
    const reg = await db.registerUser({
      login,
      password: "test1234",
      nickname: "Тестер",
      email: "test@example.com",
      phone: "+79001234567",
      birthDate: "2000-01-15",
    });
    const store = await db.getStoreForUser(reg.userId);
    const lb = await db.getLeaderboard(5);
    console.log("register ok", reg.login, "level", store.profile.level, "xp", store.profile.xp);
    console.log("achievements", store.achievements.length, "leaderboard", lb.length);
    process.exit(0);
  } catch (err) {
    console.error("smoke FAIL:", err.message || err);
    process.exit(1);
  }
})();
