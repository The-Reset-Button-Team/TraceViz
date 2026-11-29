import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectNoSeriousA11yIssues(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious).toEqual([]);
}

test("M4 auth, class creation/join, misconception report, CSV, and a11y", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Verified Algorithm Practice Lab")).toBeVisible();
  await expectNoSeriousA11yIssues(page);

  // Navigate to Auth screen
  await page.getByTestId("nav-auth").click();
  await expect(page.getByTestId("auth-panel")).toBeVisible();
  await expectNoSeriousA11yIssues(page);

  // Register teacher
  await page.getByTestId("auth-toggle-mode").click();
  await page.getByTestId("auth-email").fill("teacher-e2e@example.com");
  await page.getByTestId("auth-password").fill("TeacherPass123!");
  await page.getByTestId("auth-role").selectOption("teacher");
  await page.getByTestId("auth-submit").click();

  await expect(page.getByTestId("class-panel")).toBeVisible();
  await expect(page.getByTestId("signed-in-user")).toHaveText(
    "teacher-e2e@example.com",
  );

  // Teacher creates class
  await page.getByTestId("create-class-input").fill("E2E Algorithms");
  await page.getByTestId("create-class-submit").click();

  const classList = page.getByTestId("class-list");
  await expect(classList).toContainText("E2E Algorithms");
  await expectNoSeriousA11yIssues(page);

  // Extract join code from the class list item
  const codeText = await classList.locator("code").first().innerText();
  expect(codeText.length).toBeGreaterThanOrEqual(4);

  // Teacher logs out
  await page.getByTestId("nav-logout").click();
  await expect(page.getByTestId("nav-auth")).toBeVisible();

  // Register learner and join class
  await page.getByTestId("nav-auth").click();
  await page.getByTestId("auth-toggle-mode").click();
  await page.getByTestId("auth-email").fill("learner-e2e@example.com");
  await page.getByTestId("auth-password").fill("LearnerPass123!");
  await page.getByTestId("auth-submit").click();

  await expect(page.getByTestId("class-panel")).toBeVisible();
  await page.getByTestId("join-code-input").fill(codeText);
  await page.getByTestId("join-class-submit").click();
  await expect(page.getByTestId("class-list")).toContainText("E2E Algorithms");
  await expectNoSeriousA11yIssues(page);

  // Practice in Predict mode so an attempt is recorded
  await page.getByTestId("nav-lab").click();
  await page.getByRole("button", { name: "Predict" }).click();
  await page.getByRole("button", { name: /Compare/i }).first().click();

  // Logout learner, login teacher, verify report & CSV
  await page.getByTestId("nav-logout").click();
  await page.getByTestId("nav-auth").click();
  await page.getByTestId("auth-email").fill("teacher-e2e@example.com");
  await page.getByTestId("auth-password").fill("TeacherPass123!");
  await page.getByTestId("auth-submit").click();

  await page.getByTestId(`view-report-${codeText}`).click();
  await expect(page.getByTestId("report-table")).toBeVisible();
  await expect(page.getByTestId("report-table")).toContainText("bubble_sort");
  await expectNoSeriousA11yIssues(page);

  const csvHref = await page
    .getByTestId("download-csv-link")
    .getAttribute("href");
  expect(csvHref).toBeTruthy();
  const csvRes = await page.request.get(String(csvHref));
  expect(csvRes.status()).toBe(200);
  expect(csvRes.headers()["content-type"]).toContain("text/csv");
  const csvBody = await csvRes.text();
  expect(csvBody).toContain(
    "learner_ref,learner_email,algorithm,event_type,seq,attempts,mispredictions,accuracy",
  );
  expect(csvBody).toContain("bubble_sort");
});
