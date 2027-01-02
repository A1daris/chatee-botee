import { expect, test } from "@playwright/test";
import { FAKE_REPLY, getFakeQuestion } from "@/lib/ai/fake-model";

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
  await expect(page.getByText(FAKE_REPLY)).toBeVisible();

  // 5. Check the score card.
  const scoreCard = page.getByRole("region", { name: "Score" });
  await expect(scoreCard).toContainText("2 out of 5");
  await expect(scoreCard).toContainText("3 out of 5");
  await expect(scoreCard).toContainText(getFakeQuestion(0));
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
  await expect(page.getByText(FAKE_REPLY)).toBeVisible();

  // The rest of this chat has no session id, and a new chat tries again.
  await field.fill("A follow-up");
  await send.click();
  await expect(page.getByText(FAKE_REPLY)).toHaveCount(2);
  await page.getByRole("link", { name: "Next question" }).click();
  await expect(page).toHaveURL(/question=/);
  await expect(notice).toBeHidden();
  await field.filter({ visible: true }).fill("My second answer");
  await send.filter({ visible: true }).click();
  await expect(notice.filter({ visible: true })).toBeVisible();

  const [first, followUp, second] = requests.map((r) => r.sessionId);
  expect(first).toBeTruthy();
  expect(followUp).toBeUndefined();
  expect(second).toBeTruthy();
  expect(second).not.toBe(first);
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
  await expect(page.getByText(FAKE_REPLY)).toBeVisible();
});
