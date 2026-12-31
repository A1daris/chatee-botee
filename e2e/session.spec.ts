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

test("without a database, the user still gets feedback and sees that it isn't saved", async ({
  page,
}) => {
  const requests: { sessionId?: string }[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/chat")) {
      requests.push(request.postDataJSON());
    }
  });
  await page.goto("/practice/javascript");
  const notice = page.getByText("This session isn't being saved.");
  await expect(notice).toBeHidden();

  const field = page.getByRole("textbox");
  const send = page.getByRole("button", { name: "Send" });
  await field.fill("My test answer");
  await send.click();
  await expect(notice).toBeVisible();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();

  // The rest of this chat has no session id, and a new chat tries again.
  await field.fill("A follow-up");
  await send.click();
  await expect(page.getByText(FAKE_FEEDBACK)).toHaveCount(2);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(notice).toBeHidden();
  await field.fill("My second answer");
  await send.click();
  await expect(notice).toBeVisible();

  const [first, followUp, second] = requests.map((r) => r.sessionId);
  expect(first).toBeTruthy();
  expect(followUp).toBeUndefined();
  expect(second).toBeTruthy();
  expect(second).not.toBe(first);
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

test("text from before the scripts have loaded can be sent", async ({
  page,
}) => {
  let loadScripts = () => {};
  const wait = new Promise<void>((resolve) => (loadScripts = resolve));
  await page.route(/\.js(\?|$)/, async (route) => {
    await wait;
    await route.continue();
  });
  // The load event waits for the scripts.
  await page.goto("/practice/javascript", { waitUntil: "commit" });
  await page.getByRole("textbox").fill("My early answer");
  const send = page.getByRole("button", { name: "Send" });
  await expect(send).toBeDisabled();

  loadScripts();
  await expect(send).toBeEnabled();
  await expect(page.getByRole("timer")).toBeVisible();
  await send.click();
  await expect(page.getByText("My early answer")).toBeVisible();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
});
