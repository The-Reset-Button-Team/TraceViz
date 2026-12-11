// npm run dev: start the optional Cinema render service, then Vite.
// If the Python service is unavailable, Vite still runs and the UI falls back
// to the SVG Workbench ("Cinema unavailable; SVG only").
import { spawn } from "node:child_process";

const python = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
const service = spawn(python, ["-m", "renderer"], {
  stdio: "inherit",
  env: { ...process.env },
});
const vite = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5174"],
  { stdio: "inherit", env: { ...process.env } },
);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  service.kill();
  vite.kill();
  process.exit(code);
}

vite.on("exit", (code) => stop(code ?? 0));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
service.on("error", () => {
  console.warn("[cinema] Python render service unavailable; SVG fallback remains.");
});
service.on("exit", (code) => {
  if (code !== 0 && code !== null) {
    console.warn("[cinema] render service exited; SVG fallback remains.");
  }
});
