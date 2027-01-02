import { expect, test, type Page } from "@playwright/test";
import { FAKE_REPLY, getFakeQuestion } from "@/lib/ai/fake-model";
import { apiErrors } from "@/lib/api-error";

const ANSWER = "My test answer";

async function sendAnswer(page: Page) {
  await page.goto("/practice/javascript");
  await page.getByRole("textbox", { name: "Your answer" }).fill(ANSWER);
  await page.getByRole("button", { name: "Send" }).click();
}

test("Stop ends the reply, keeps the partial text, and the talk goes on", async ({
  page,
}) => {
  await sendAnswer(page);
  const partialReply = page.getByText("Good, that is one more point.");
  await expect(partialReply).toBeVisible();

  await page.getByRole("button", { name: "Stop" }).click();

  // The button works only after the reply ends, so no more text can arrive.
  const card = page.getByRole("region", { name: "Score" });
  await expect(
    card.getByRole("button", { name: "Show the answer" }),
  ).toBeEnabled();
  await expect(card).toContainText("2 out of 5");
  await expect(partialReply).toBeVisible();
  await expect(page.getByText(FAKE_REPLY)).toBeHidden();
  // The question comes after the text.
  await expect(card).not.toContainText("?");

  await page.getByRole("textbox").fill("My second answer");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(card).toContainText("3 out of 5");
  await expect(card).toContainText(getFakeQuestion(1));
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
  await expect(page.getByText(FAKE_REPLY)).toBeHidden();
});
