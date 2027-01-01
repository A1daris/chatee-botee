import { expect, test, type Page } from "@playwright/test";
import { FAKE_FEEDBACK } from "@/lib/ai/fake-model";
import type { SessionListItem } from "@/lib/schemas/session";

// Next.js hides a page when the user leaves it, and Back shows it again.

const getField = (page: Page) =>
  page.getByRole("textbox", { name: /^Your (answer|message)$/ });
// Chats that Next.js keeps hidden don't count.
const getFeedback = (page: Page) =>
  page.getByText(FAKE_FEEDBACK).filter({ visible: true });

async function goHome(page: Page) {
  await page.getByRole("link", { name: "ChateeBotee" }).click();
  await expect(page).toHaveURL("/");
}

async function sendAnswer(page: Page) {
  await getField(page).fill("My test answer");
  await page.getByRole("button", { name: "Send" }).click();
}

test("Back keeps the chat, and a link to the topic starts a new one", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "JavaScript" }).click();
  await sendAnswer(page);
  // In CI, this is the first test that uses the chat, so the dev server still has
  // to compile the route.
  await expect(getFeedback(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
  await getField(page).fill("My next message");

  await goHome(page);
  await page.goBack();
  await expect(getFeedback(page)).toBeVisible();
  await expect(getField(page)).toHaveValue("My next message");

  await goHome(page);
  await page.getByRole("link", { name: "JavaScript" }).click();
  await expect(getField(page)).toHaveValue("");
  await expect(getFeedback(page)).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveCount(0);
});

test("Back keeps the draft and its timer", async ({ page }) => {
  await page.goto("/practice/javascript");
  await getField(page).fill("My draft");
  await expect(page.getByRole("timer")).toHaveText(/^0:0[1-9]$/);
  await goHome(page);
  await page.goBack();
  await expect(getField(page)).toHaveValue("My draft");
  await expect(page.getByRole("timer")).toHaveText(/^0:0[2-9]$/);
});

test("leaving stops the reply, and after Back the chat still works", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "JavaScript" }).click();
  await sendAnswer(page);
  const firstWord = FAKE_FEEDBACK.split(" ")[0]!;
  await expect(
    page.getByRole("listitem").filter({ hasText: firstWord }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL("/");
  await page.goForward();
  await expect(page.getByText("My test answer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
  await getField(page).fill("My next message");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(getFeedback(page)).toBeVisible();
});

test("the field keeps its label with two practice pages", async ({ page }) => {
  await page.goto("/practice/javascript");
  await goHome(page);
  await page.getByRole("link", { name: "React" }).click();
  await expect(page).toHaveURL("/practice/react");
  await expect(page.getByRole("textbox")).toHaveAccessibleName("Your answer");
  await page.getByRole("textbox").fill("x");
  const ids = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[id]"), ({ id }) => id),
  );
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
});

test("an open delete dialog is closed after Back", async ({ page }) => {
  const question = "Why does the list render twice?";
  const session: SessionListItem = {
    id: "5b0c1b0e-6a4e-4f0e-9d55-0d6a3c1f7a01",
    topic: "react",
    question,
    updatedAt: "2026-12-30T10:00:00.000Z",
    score: null,
  };
  await page.route("/api/sessions", (route) =>
    route.fulfill({ json: { sessions: [session] } }),
  );
  await page.goto("/");
  await page.getByRole("link", { name: "Your sessions" }).click();
  await page.getByRole("button", { name: "Delete the React" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL("/");
  await page.goForward();
  await expect(page.getByText(question)).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});
