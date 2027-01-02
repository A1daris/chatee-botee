import { expect, type Page } from "@playwright/test";
import {
  FAKE_FEEDBACK,
  FAKE_REPLY,
  getFakeQuestion,
} from "@/lib/ai/fake-model";
import { apiErrors } from "@/lib/api-error";
import { saveOldChat, test } from "./testing/visitors";

// The whole way: browser, server, database and back. e2e/sessions.spec.ts has
// the details of the list, with fixed API responses.

/** Sends an answer and returns the address of the saved chat. */
async function saveChat(page: Page, topic: string, answer: string) {
  await page.goto(`/practice/${topic}`);
  await page.getByRole("textbox").fill(answer);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/session=/);
  await waitForReplies(page, 1);
  return page.url();
}

/** The stream ends only after the reply is saved, and then Stop disappears. */
async function waitForReplies(page: Page, count: number) {
  await expect(page.getByText(FAKE_REPLY)).toHaveCount(count);
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
}

const getSessions = (page: Page) =>
  page.getByRole("region", { name: "Saved sessions" }).getByRole("listitem");

async function deleteChat(page: Page, topic: string) {
  await page.getByRole("button", { name: `Delete the ${topic} chat` }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete" })
    .click();
}

const isDelete = (method: string) => method === "DELETE";

test("a refresh in the middle of a talk shows the same card, and the talk goes on", async ({
  openBrowser,
}) => {
  const page = await openBrowser();
  await saveChat(page, "javascript", "My saved answer");
  const field = page.getByRole("textbox");
  await field.fill("My second answer");
  await page.getByRole("button", { name: "Send" }).click();
  await waitForReplies(page, 2);

  const aiRequests: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/(chat|score)/.test(request.url())) {
      aiRequests.push(request.url());
    }
  });
  const card = page.getByRole("region", { name: "Score" });
  const before = await card.innerText();
  expect(before).toContain(getFakeQuestion(1));
  await page.reload();

  await expect(page.getByRole("main").getByRole("listitem")).toContainText([
    "My saved answer",
    // Only the last question is on the card.
    `${FAKE_REPLY} ${getFakeQuestion(0)}`,
    "My second answer",
    FAKE_REPLY,
  ]);
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("3 out of 5");
  expect(await card.innerText()).toBe(before);
  expect(aiRequests).toEqual([]);

  await field.fill("My third answer");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(card).toContainText("4 out of 5");
});

test("a chat from before the guided talk opens with its score", async ({
  openBrowser,
}) => {
  const page = await openBrowser();
  const sessionId = await saveOldChat(page);
  await page.goto(`/practice/javascript?session=${sessionId}`);
  await expect(page.getByText("My old answer")).toBeVisible();
  const card = page.getByRole("region", { name: "Score" });
  await expect(card).toContainText("5 out of 5");
  await expect(card).toContainText("4 out of 5");
  await expect(card.getByRole("link", { name: "Next question" })).toBeVisible();
  // The reply has the whole answer already.
  await expect(card.getByRole("button")).toHaveCount(0);

  // The chat still works, and the score stays.
  await page.getByRole("textbox").fill("Tell me more");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
  await expect(card).toContainText("5 out of 5");
  await page.reload();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
  await expect(card).toContainText("5 out of 5");
});

test("a refresh at the end of a chat keeps the Question button", async ({
  openBrowser,
}) => {
  const page = await openBrowser();
  await page.setViewportSize({ width: 390, height: 640 });
  await saveChat(page, "javascript", "One more line.\n".repeat(30));
  const button = page.getByRole("button", { name: "Show the question" });
  await expect(button).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { level: 2 })).not.toBeInViewport();
  await expect(button).toBeVisible();
});

test("a deleted chat is gone, and the other one stays", async ({
  openBrowser,
}) => {
  const page = await openBrowser();
  const keptUrl = await saveChat(page, "javascript", "Keep this");
  const deletedUrl = await saveChat(page, "react", "Delete this");

  await page.goto("/sessions");
  await expect(getSessions(page)).toHaveCount(2);
  const response = page.waitForResponse((r) => isDelete(r.request().method()));
  await deleteChat(page, "React");
  expect((await response).status()).toBe(204);

  await page.reload();
  await expect(getSessions(page)).toHaveCount(1);
  await expect(getSessions(page)).toContainText("JavaScript");
  await page.goto(deletedUrl);
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await page.goto(keptUrl);
  await expect(page.getByText("Keep this")).toBeVisible();
});

test("a failed delete puts the chat back, and a second try works", async ({
  openBrowser,
}) => {
  const page = await openBrowser();
  await saveChat(page, "javascript", "First");
  await saveChat(page, "react", "Second");
  await page.goto("/sessions");
  await expect(getSessions(page)).toHaveCount(2);

  let isDown = true;
  const { status, message } = apiErrors.INTERNAL_ERROR;
  await page.route("/api/sessions/*", (route) =>
    isDown
      ? route.fulfill({
          status,
          json: { error: { code: "INTERNAL_ERROR", message } },
        })
      : route.continue(),
  );
  await deleteChat(page, "React");
  // The newest chat is the first one again.
  await expect(getSessions(page).nth(0).getByRole("alert")).toContainText(
    "This chat wasn't deleted.",
  );
  await expect(getSessions(page).nth(0)).toContainText("React");
  await page.reload();
  await expect(getSessions(page)).toHaveCount(2);

  isDown = false;
  const response = page.waitForResponse((r) => isDelete(r.request().method()));
  await deleteChat(page, "React");
  expect((await response).status()).toBe(204);
  await page.reload();
  await expect(getSessions(page)).toHaveCount(1);
  await expect(getSessions(page)).toContainText("JavaScript");
});

test("a second browser can't open the chat", async ({ openBrowser }) => {
  const page = await openBrowser();
  const url = await saveChat(page, "javascript", "My private answer");

  const other = await openBrowser();
  // With a visitor id, because without one there is no database query.
  await saveChat(other, "react", "Another answer");
  const response = await other.goto(url);
  await expect(other.getByText("This page could not be found.")).toBeVisible();
  expect(await response?.text()).not.toContain("My private answer");
  await other.goto("/sessions");
  await expect(getSessions(other)).toHaveCount(1);
  await expect(getSessions(other)).toContainText("React");

  await page.reload();
  await expect(page.getByText("My private answer")).toBeVisible();
});

test("a chat that is kept for Back still gets its session URL", async ({
  openBrowser,
}) => {
  const page = await openBrowser();
  await page.goto("/practice/javascript");
  await page.getByRole("textbox").fill("My draft");
  await page.getByRole("link", { name: "ChateeBotee" }).click();
  await expect(page).toHaveURL("/");
  await page.goBack();

  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/session=/);
  await waitForReplies(page, 1);

  // The server sent this page before it had a session. Back must not load it
  // again, because that would lose the draft.
  await page.getByRole("textbox").fill("My next draft");
  await page.getByRole("link", { name: "ChateeBotee" }).click();
  await expect(page).toHaveURL("/");
  await page.goBack();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("textbox")).toHaveValue("My next draft");

  await page.reload();
  await expect(page.getByText("My draft")).toBeVisible();
});
