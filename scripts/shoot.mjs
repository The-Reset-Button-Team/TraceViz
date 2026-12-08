// npm run shoot: start the root Vite app and capture .artifacts/screens/*.png.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const PORT = 5174;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = ".artifacts/screens";

const TOPICS = [
  { query: "bubble sort", slug: "arrays" },
  { query: "reverse a linked list", slug: "linked-list" },
  { query: "stack", slug: "stack-queue" },
  { query: "graph bfs", slug: "graph" },
  { query: "os round robin", slug: "os-scheduling" },
  { query: "page lru", slug: "page-replacement" },
  { query: "btree search", slug: "btree-search" },
  { query: "btree insert", slug: "btree-insert" },
  { query: "lost update", slug: "concurrency" },
];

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

async function capture(context, name, act) {
  const page = await context.newPage();
  try {
    await act(page);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
    console.log(`captured ${OUT}/${name}.png`);
  } finally {
    await page.close();
  }
}

async function openWorkbench(page, query) {
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.locator(".welcome-input").fill(query);
  await page.keyboard.press("Enter");
  await page.locator(".stage-pane").waitFor({ timeout: 15_000 });
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(250);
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
    for (const scheme of ["light", "dark"]) {
      for (const width of [1440, 900]) {
        const context = await browser.newContext({
          colorScheme: scheme,
          viewport: { width, height: 900 },
        });
        await context.addInitScript(
          (theme) => localStorage.setItem("traceviz.theme", theme),
          scheme,
        );
        await capture(context, `welcome-${scheme}-${width}`, async (page) => {
          await page.goto(BASE, { waitUntil: "domcontentloaded" });
          await page.waitForSelector("#root main");
          await page.waitForTimeout(250);
        });
        await context.close();
      }

      const context = await browser.newContext({
        colorScheme: scheme,
        viewport: { width: 1440, height: 900 },
      });
      await context.addInitScript(
        (theme) => localStorage.setItem("traceviz.theme", theme),
        scheme,
      );

      for (const topic of TOPICS) {
        await capture(
          context,
          `workbench-${topic.slug}-${scheme}`,
          async (page) => openWorkbench(page, topic.query),
        );
      }

      await capture(context, `workbench-fork-popover-${scheme}`, async (page) => {
        await openWorkbench(page, "bubble sort");
        await page.keyboard.press("f");
        await page.waitForTimeout(350);
      });

      await capture(context, `welcome-none-${scheme}`, async (page) => {
        await page.goto(BASE, { waitUntil: "domcontentloaded" });
        await page.locator(".welcome-input").fill("protein folding");
        await page.keyboard.press("Enter");
        await page.locator('.status-line[data-tone="none"]').waitFor({
          timeout: 5_000,
        });
        await page.waitForTimeout(500);
      });

      if (scheme === "light") {
        const compact = await browser.newContext({
          colorScheme: scheme,
          viewport: { width: 900, height: 900 },
        });
        await compact.addInitScript(
          (theme) => localStorage.setItem("traceviz.theme", theme),
          scheme,
        );
        await capture(compact, "workbench-compact-light", async (page) => {
          await openWorkbench(page, "bubble sort");
        });
        await compact.close();
      }

      await context.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}
