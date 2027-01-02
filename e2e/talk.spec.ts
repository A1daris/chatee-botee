import { expect, test, type Page } from "@playwright/test";
import {
  FAKE_ANSWER,
  FAKE_FEEDBACK,
  FAKE_REPLY,
  getFakeQuestion,
} from "@/lib/ai/fake-model";
import { apiErrors } from "@/lib/api-error";

// Each answer to the fake model covers one more of the 5 key points.

const getCard = (page: Page) => page.getByRole("region", { name: "Score" });
const getField = (page: Page) => page.getByRole("textbox");
const getShowAnswer = (page: Page) =>
  getCard(page).getByRole("button", { name: "Show the answer" });

async function send(page: Page, text: string) {
  await getField(page).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await waitForEnd(page);
}

async function waitForEnd(page: Page) {
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
}

test("a talk goes from a weak answer to 4 of 5 and to the next question", async ({
  page,
}) => {
  await page.goto("/practice/javascript");
  const card = getCard(page);
  const nextLink = card.getByRole("link", { name: "Next question" });

  await send(page, "My weak answer");
  await expect(card).toContainText("2 out of 5");
  await expect(card).toContainText(getFakeQuestion(0));
  // The question is only on the card.
  await expect(page.getByText(getFakeQuestion(0))).toHaveCount(1);
  await expect(nextLink).toBeHidden();

  // A question to the bot doesn't change the score, and the same question stays.
  await send(page, "What is a microtask?");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("2 out of 5");
  await expect(card).toContainText(getFakeQuestion(0));

  await send(page, "One more point");
  await expect(card).toContainText("3 out of 5");
  await expect(card).toContainText(getFakeQuestion(2));
  await send(page, "And the last one");
  await expect(card).toContainText("4 out of 5");
  await expect(card).not.toContainText("?");
  await expect(getShowAnswer(page)).toBeVisible();

  const inBar = page.getByRole("link", { name: "Next question" }).first();
  const href = await inBar.getAttribute("href");
  expect(await nextLink.getAttribute("href")).toBe(href);
  await nextLink.click();
  await expect(page).toHaveURL(href ?? "");
  await expect(card.filter({ visible: true })).toHaveCount(0);
});

test("Show the answer ends the talk, and the score no longer changes", async ({
  page,
}) => {
  await page.goto("/practice/javascript");
  await send(page, "My weak answer");

  await getShowAnswer(page).click();
  // The button disappears, so the focus is in the field.
  await expect(getField(page)).toBeFocused();
  await waitForEnd(page);
  await expect(page.getByText(FAKE_ANSWER)).toBeVisible();
  const card = getCard(page);
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("2 out of 5");
  await expect(card.getByRole("link", { name: "Next question" })).toBeVisible();
  await expect(getShowAnswer(page)).toBeHidden();

  await send(page, "One more point");
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
  await expect(card).toContainText("2 out of 5");
});

test("a failed Show the answer leaves nothing in the chat and can be repeated", async ({
  page,
}) => {
  await page.goto("/practice/javascript");
  await send(page, "My weak answer");

  const { status, message } = apiErrors.AI_UNAVAILABLE;
  await page.route("/api/chat", (route) =>
    route.fulfill({
      status,
      json: { error: { code: "AI_UNAVAILABLE", message } },
    }),
  );
  await getShowAnswer(page).click();
  const alert = page.getByRole("alert").filter({ hasText: message });
  await expect(alert).toBeVisible();
  await expect(page.getByText("Show me the answer.")).toHaveCount(0);
  await expect(getField(page)).toHaveValue("");
  await expect(getCard(page)).toContainText(getFakeQuestion(0));

  await page.unroute("/api/chat");
  await getShowAnswer(page).click();
  await expect(page.getByText(FAKE_ANSWER)).toBeVisible();
  await expect(alert).toBeHidden();
});

test("the focus stays on the card when it moves to a new reply", async ({
  page,
}) => {
  await page.goto("/practice/javascript");
  await send(page, "My weak answer");
  await getField(page).fill("One more point");
  await getField(page).press("Enter");
  await getCard(page).focus();

  await expect(getCard(page)).toContainText("3 out of 5");
  await expect(getCard(page)).toBeFocused();
  await expect(page.getByText(FAKE_REPLY)).toHaveCount(2);
});

test.describe("on a touch screen", () => {
  test.use({ isMobile: true, hasTouch: true });

  test("Show the answer doesn't open the keyboard or lose the focus", async ({
    page,
  }) => {
    await page.goto("/practice/javascript");
    await send(page, "My weak answer");
    await getShowAnswer(page).tap();
    await expect(page.getByText(FAKE_ANSWER)).toBeVisible();
    await expect(getField(page)).not.toBeFocused();
    await expect(page.locator("body")).not.toBeFocused();
  });
});
