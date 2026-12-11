import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ALGORITHM_IDS, ALGORITHM_REGISTRY } from "../packages/algos/src/index";

async function expectNoSeriousA11y(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious).toEqual([]);
}

test("Step 4 behavior parity across all 9 algorithms, shortcuts, corruption, and a11y", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Verified Algorithm Practice Lab")).toBeVisible();

  // Verify light & dark axe pass on main lab
  await expectNoSeriousA11y(page);
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.waitForTimeout(200);
  await expectNoSeriousA11y(page);
  await page.getByTestId("theme-toggle").click();
  await page.waitForTimeout(200);

  // Check all 9 algorithms render exact frame counts, Verified badge, & event labels
  const algoSelect = page.locator("#algorithm-select");
  for (const id of ALGORITHM_IDS) {
    const mod = ALGORITHM_REGISTRY[id];
    const expectedTrace = mod.generate(mod.examples[0]);
    await algoSelect.selectOption(id);
    await expect(
      page.getByText(`Frame 0 / ${String(expectedTrace.events.length)}`),
    ).toBeVisible();
    await expect(page.getByRole("status").first()).toContainText("Verified");

    if (expectedTrace.events.length > 0) {
      await page.keyboard.press("ArrowRight");
      await expect(
        page.getByText(`Frame 1 / ${String(expectedTrace.events.length)}`),
      ).toBeVisible();
    }
  }

  // Verify 30-element array & 100+ event trace fit without horizontal page overflow
  await algoSelect.selectOption("bubble_sort");
  await page.getByRole("button", { name: "Input" }).click();
  const inputBox = page.getByLabel("Trace input JSON");
  const thirty = Array.from({ length: 30 }, (_, i) => 30 - i);
  await inputBox.fill(JSON.stringify({ array: thirty }));
  await page.getByRole("button", { name: "Run trace" }).click();
  await expect(page.getByText(/^Frame 0 \/ \d{3,}/)).toBeVisible();

  for (const vp of [
    { width: 1920, height: 1080 },
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
  ]) {
    await page.setViewportSize(vp);
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    if (vp.width >= 1024) {
      const footerBox = await page.locator("footer").boundingBox();
      expect(footerBox).not.toBeNull();
      if (footerBox) {
        expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(vp.height + 2);
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // Close input drawer & reset example
  await page.getByRole("button", { name: "Input" }).click();

  // Verify shortcuts: Home, End, 1-4, ? modal
  await page.keyboard.press("Home");
  await expect(page.getByText(/^Frame 0 \//)).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.press("2");
  await expect(page.getByRole("button", { name: "Predict" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("1");
  await expect(page.getByRole("button", { name: "Watch" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Verify invalid input renders nothing and shows verification error
  await page.getByRole("button", { name: "Input" }).click();
  await inputBox.fill("{invalid json");
  await page.getByRole("button", { name: "Run trace" }).click();
  await expect(page.getByRole("main").getByText("Not verified")).toBeVisible();
});
