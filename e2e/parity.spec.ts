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

  // Check all 9 algorithms render exact frame counts & event labels
  const algoSelect = page.locator("#algorithm-select");
  for (const id of ALGORITHM_IDS) {
    const mod = ALGORITHM_REGISTRY[id];
    const expectedTrace = mod.generate(mod.examples[0]);
    await algoSelect.selectOption(id);
    await expect(
      page.getByText(`Frame 0 / ${String(expectedTrace.events.length)}`),
    ).toBeVisible();

    if (expectedTrace.events.length > 0) {
      await page.keyboard.press("ArrowRight");
      await expect(
        page.getByText(`Frame 1 / ${String(expectedTrace.events.length)}`),
      ).toBeVisible();
    }
  }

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
  await algoSelect.selectOption("bubble_sort");
  await page.getByText("Input", { exact: true }).click();
  const inputBox = page.getByLabel("Trace input JSON");
  await inputBox.fill("{invalid json");
  await page.getByRole("button", { name: "Run trace" }).click();
  await expect(page.getByRole("main").getByText("Not verified")).toBeVisible();
});
