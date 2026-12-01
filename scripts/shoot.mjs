// npm run shoot: start the root Vite app and capture .artifacts/screens/*.png.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const PORT = 5174;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = ".artifacts/screens";

async function waitForServer(timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(BASE, { redirect: "manual" });
      if (res.ok || res.status === 304) return;
    } catch {
      // not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Vite did not start on ${BASE}`);
}

const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    String(PORT),
    "--strictPort",
  ],
  { stdio: "ignore" },
);

try {
  await waitForServer();
  await mkdir(OUT, { recursive: true });

  const browser = await chromium.launch();
  try {
    for (const width of [1440, 900]) {
      for (const colorScheme of ["light", "dark"]) {
        const context = await browser.newContext({
          colorScheme,
          viewport: { width, height: 900 },
        });
        const page = await context.newPage();
        await page.goto(BASE, { waitUntil: "domcontentloaded" });
        await page.waitForSelector("#root main", { timeout: 10_000 });
        await page.waitForTimeout(250);
        const name = `welcome-${colorScheme}-${width}.png`;
        await page.screenshot({ path: `${OUT}/${name}`, fullPage: true });
        console.log(`captured ${OUT}/${name}`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}
