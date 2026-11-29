import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectNoSeriousA11yIssues(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious).toEqual([]);
}

test("M5 tutor hint ladder, rephrase, fallback, and a11y", async ({ page }) => {
  await page.goto("/");

  // Register and sign in as learner so /tutor/hint is authenticated
  await page.getByTestId("nav-auth").click();
  await page.getByTestId("auth-toggle-mode").click();
  await page.getByTestId("auth-email").fill("tutor-e2e@example.com");
  await page.getByTestId("auth-password").fill("TutorPass123!");
  await page.getByTestId("auth-submit").click();

  await expect(page.getByTestId("class-panel")).toBeVisible();
  await page.getByTestId("nav-lab").click();

  // Select the first event in the EventRail
  const eventsSection = page.locator('section[aria-label="Events"]');
  await expect(eventsSection).toBeVisible();
  await eventsSection.locator("button").first().click();

  // HintPanel should be visible with question level active and answer locked
  const hintPanel = page.getByTestId("hint-panel");
  await expect(hintPanel).toBeVisible();
  await expect(page.getByTestId("hint-text")).not.toBeEmpty();
  await expect(page.getByTestId("hint-source")).toHaveText("template");
  await expect(hintPanel).toContainText("Answer unlocked after 3 failed attempts");

  await expectNoSeriousA11yIssues(page);

  // Trigger Rephrase on HintPanel
  await page.getByTestId("hint-rephrase").click();
  await expect(page.getByTestId("hint-prompt-version")).toHaveText("v1");
  await expect(page.getByTestId("hint-text")).not.toBeEmpty();

  // Trigger Rephrase on WhyPanel
  await page.getByTestId("why-rephrase").click();
  await expect(page.getByTestId("why-answer")).not.toBeEmpty();
  await expect(page.getByTestId("why-source")).toBeVisible();
});
