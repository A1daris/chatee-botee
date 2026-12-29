import { FAKE_FEEDBACK, FAKE_SCORE } from "@/lib/ai/fake-model";
import { expect, test } from "@playwright/test";

test("a user gets feedback and a score for an answer", async ({ page }) => {
  await page.goto("/");

  // 1. Click the JavaScript topic.
  await page.getByRole("link", { name: "JavaScript" }).click();

  // 2. Check that the question is visible.
  await expect(
    page.getByRole("heading", {
      name: "What does this code print, and in what order? Explain why.",
    }),
  ).toBeVisible();

  // 3. Type an answer and send it.
  await page.getByRole("textbox").fill("My test answer");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText("My test answer")).toBeVisible();

  // 4. Check that the whole feedback arrived.
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();

  // 5. Check the score card.
  const scoreCard = page.getByRole("region", { name: "Score" });
  await expect(scoreCard).toContainText(`${FAKE_SCORE.correctness} out of 5`);
  await expect(scoreCard).toContainText(`${FAKE_SCORE.clarity} out of 5`);
  await expect(scoreCard).toContainText(FAKE_SCORE.fix);
});
