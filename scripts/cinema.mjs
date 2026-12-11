// Start the Cinema renderer with an explicit backend: pillow (fast) or manim.
// Usage: npm run cinema:pillow | npm run cinema:manim
import { spawn } from "node:child_process";

const renderer = process.argv[2] === "manim" ? "manim" : "pillow";
const python = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
const child = spawn(python, ["-m", "renderer"], {
  stdio: "inherit",
  env: { ...process.env, CINEMA_RENDERER: renderer },
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill());
}
child.on("exit", (code) => process.exit(code ?? 0));
