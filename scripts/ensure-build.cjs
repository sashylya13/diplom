const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const indexPath = path.join(__dirname, "..", "dist", "renderer", "index.html");

if (!fs.existsSync(indexPath)) {
  console.log("Сборка интерфейса (dist/renderer)...");
  execSync("npm run build:renderer", { stdio: "inherit", cwd: path.join(__dirname, "..") });
}
