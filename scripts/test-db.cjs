const db = require("../electron/db.cjs");

(async () => {
  try {
    const st = await db.testConnection();
    console.log("OK:", st);
    process.exit(0);
  } catch (err) {
    console.error("FAIL:", err.message || err);
    process.exit(1);
  }
})();
