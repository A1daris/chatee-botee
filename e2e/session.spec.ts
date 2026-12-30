import { FAKE_FEEDBACK, FAKE_SCORE } from "@/lib/ai/fake-model";
import { expect, test } from "@playwright/test";

test("a user gets feedback and a score for an answer", async ({ page }) => {
  await page.goto("/");

  // 1. Click the JavaScript topic.
  await page.getByRole("link", { name: "JavaScript" }).click();

  // 2. Check that the question is visible.
  await expect(
    page.getByRole("heading", {
      name: "There are 50,000 rows, and the page freezes after the click.",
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

test("Try again clears the chat and scores the new answer", async ({
  page,
}) => {
  await page.goto("/practice/javascript");
  const answerField = page.getByRole("textbox", { name: "Your answer" });
  const scoreCard = page.getByRole("region", { name: "Score" });

  await answerField.fill("My first answer");
  await page.getByRole("button", { name: "Send" }).click();
  await scoreCard.getByRole("button", { name: "Try again" }).click();

  // The old answer and feedback are gone, and the user can type at once.
  await expect(page.getByText("My first answer")).toBeHidden();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeHidden();
  await expect(scoreCard).toBeHidden();
  await expect(answerField).toBeFocused();

  await answerField.fill("My second answer");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
  await expect(scoreCard).toContainText(FAKE_SCORE.fix);
  await expect(scoreCard).toContainText(
    `Your last try: correctness ${FAKE_SCORE.correctness}, clarity ${FAKE_SCORE.clarity}.`,
  );
});
