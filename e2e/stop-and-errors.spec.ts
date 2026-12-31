import { expect, test, type Page } from "@playwright/test";
import { FAKE_FEEDBACK, FAKE_SCORE } from "@/lib/ai/fake-model";
import { apiErrors } from "@/lib/api-error";

const ANSWER = "My test answer";

async function sendAnswer(page: Page) {
  await page.goto("/practice/javascript");
  await page.getByRole("textbox", { name: "Your answer" }).fill(ANSWER);
  await page.getByRole("button", { name: "Send" }).click();
}

test("Stop ends the feedback and keeps the partial text", async ({ page }) => {
  await sendAnswer(page);
  const partialFeedback = page.getByText("The main idea is correct.");
  await expect(partialFeedback).toBeVisible();

  await page.getByRole("button", { name: "Stop" }).click();

  // The button works only after the feedback ends, so no more text can arrive.
  const scoreCard = page.getByRole("region", { name: "Score" });
  await expect(
    scoreCard.getByRole("button", { name: "Try again" }),
  ).toBeEnabled();
  await expect(scoreCard).toContainText(FAKE_SCORE.fix);
  await expect(partialFeedback).toBeVisible();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeHidden();
});

test("a provider error shows a message and keeps the answer", async ({
  page,
}) => {
  // The fake model never fails, so the browser gets the error from the test.
  const { status, message } = apiErrors.AI_UNAVAILABLE;
  await page.route("/api/chat", (route) =>
    route.fulfill({
      status,
      json: { error: { code: "AI_UNAVAILABLE", message } },
    }),
  );

  await sendAnswer(page);

  await expect(
    page.getByRole("alert").filter({ hasText: message }),
  ).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue(ANSWER);
});

test("the daily limit shows its message", async ({ page }) => {
  // These tests have no database, so there is no limit. The real 429 is tested
  // in app/api/routes.db.test.ts.
  const { status, message } = apiErrors.DAILY_LIMIT;
  await page.route("/api/chat", (route) =>
    route.fulfill({
      status,
      json: { error: { code: "DAILY_LIMIT", message } },
    }),
  );

  await sendAnswer(page);

  await expect(
    page.getByRole("alert").filter({ hasText: message }),
  ).toBeVisible();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeHidden();
});
