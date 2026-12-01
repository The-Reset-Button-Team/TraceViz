import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectNoSeriousA11yIssues(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious).toEqual([]);
}

test("M6 study consent, assignment, pre/post tests, and a11y", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByTestId("nav-auth").click();
  await page.getByTestId("auth-toggle-mode").click();
  await page.getByTestId("auth-email").fill("study-e2e@example.com");
  await page.getByTestId("auth-password").fill("StudyPass123!");
  await page.getByTestId("auth-submit").click();

  await expect(page.getByTestId("class-panel")).toBeVisible();
  await page.getByTestId("nav-study").click();
  await expect(page.getByTestId("study-panel")).toBeVisible();
  await expectNoSeriousA11yIssues(page);

  // Consent is required before an arm is assigned; granting it loads the arm.
  await page.getByTestId("study-consent-grant").click();

  const pre = page.getByTestId("study-test-pre");
  await expect(pre).toBeVisible();
  await pre.locator("textarea").fill("Bubble sort swaps adjacent inversions.");
  await page.getByTestId("study-submit-pre").click();
  await expect(pre).toContainText("Recorded");

  // The delayed test is not due yet, so its submit stays disabled.
  await expect(page.getByTestId("study-submit-delayed")).toBeDisabled();

  const post = page.getByTestId("study-test-post");
  await post.locator("textarea").fill("Swaps decrease the inversion count.");
  await page.getByTestId("study-submit-post").click();
  await expect(post).toContainText("Recorded");

  await expectNoSeriousA11yIssues(page);
});
