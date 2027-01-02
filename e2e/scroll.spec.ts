import { expect, test, type Page } from "@playwright/test";
import { FAKE_REPLY, getFakeQuestion } from "@/lib/ai/fake-model";

// Taller than the screen, so the page has to scroll.
const LONG_ANSWER = "One more line of my answer.\n".repeat(30);

test.use({ viewport: { width: 390, height: 640 } });

async function sendLongAnswer(page: Page) {
  await page.goto("/practice/javascript");
  await page.getByRole("textbox", { name: "Your answer" }).fill(LONG_ANSWER);
  await page.getByRole("button", { name: "Send" }).click();
}

function getScore(page: Page) {
  return page
    .getByRole("region", { name: "Score" })
    .getByText(getFakeQuestion(0), { exact: true });
}

/** How far the page is from its end, in pixels. */
function distanceToEnd(page: Page) {
  return page.evaluate(() => {
    const { scrollHeight, clientHeight } = document.documentElement;
    return Math.round(scrollHeight - window.scrollY - clientHeight);
  });
}

/** After the reply, because the chat follows new text to its end. */
async function scrollToStart(page: Page) {
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
}

test("the chat follows new text to its end", async ({ page }) => {
  await sendLongAnswer(page);

  await expect(page.getByText(FAKE_REPLY)).toBeVisible();
  await expect(getScore(page)).toBeInViewport();
  expect(await distanceToEnd(page)).toBeLessThan(10);
});

test("the chat stays in place after the user scrolls up", async ({ page }) => {
  await sendLongAnswer(page);
  await expect(page.getByText("Good, that is one more point.")).toBeVisible();

  await page.mouse.move(195, 300);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => distanceToEnd(page)).toBeGreaterThan(200);
  const scrollY = await page.evaluate(() => window.scrollY);

  // The rest of the feedback and the score still arrive.
  await expect(page.getByText(FAKE_REPLY)).toBeVisible();
  await expect(getScore(page)).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
});

test("Question and Score move between the two", async ({ page }) => {
  await sendLongAnswer(page);
  await expect(getScore(page)).toBeInViewport();
  const question = page.getByRole("heading", { level: 2 });
  await expect(question).not.toBeInViewport();

  await page.getByRole("button", { name: "Show the question" }).click();
  await expect(question).toBeInViewport();

  await page.getByRole("button", { name: "Show the score" }).click();
  await expect(getScore(page)).toBeInViewport();
  await expect(page.getByRole("region", { name: "Score" })).toBeFocused();
});

test("the form stays in view while the user reads", async ({ page }) => {
  await sendLongAnswer(page);
  await expect(getScore(page)).toBeInViewport();
  await scrollToStart(page);

  await expect(page.getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(page.getByRole("textbox")).toBeInViewport();
});

test.describe("on a touch screen", () => {
  test.use({ isMobile: true, hasTouch: true });

  // Safari on iOS draws the text cursor in the wrong place in a sticky form.
  test("the form is at the end of the chat", async ({ page }) => {
    await sendLongAnswer(page);
    await expect(getScore(page)).toBeInViewport();
    await expect(page.getByRole("textbox")).toBeInViewport();

    await scrollToStart(page);
    await expect(page.getByRole("textbox")).not.toBeInViewport();
  });
});
