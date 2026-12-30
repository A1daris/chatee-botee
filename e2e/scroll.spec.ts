import { expect, test, type Page } from "@playwright/test";
import { FAKE_FEEDBACK, FAKE_SCORE } from "@/lib/ai/fake-model";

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
    .getByText(FAKE_SCORE.fix, { exact: true });
}

/** How far the page is from its end, in pixels. */
function distanceToEnd(page: Page) {
  return page.evaluate(() => {
    const { scrollHeight, clientHeight } = document.documentElement;
    return Math.round(scrollHeight - window.scrollY - clientHeight);
  });
}

test("the chat follows new text to its end", async ({ page }) => {
  await sendLongAnswer(page);

  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
  await expect(getScore(page)).toBeInViewport();
  expect(await distanceToEnd(page)).toBeLessThan(10);
});

test("the chat stays in place after the user scrolls up", async ({ page }) => {
  await sendLongAnswer(page);
  await expect(page.getByText("The main idea is correct.")).toBeVisible();

  await page.mouse.move(195, 300);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => distanceToEnd(page)).toBeGreaterThan(200);
  const scrollY = await page.evaluate(() => window.scrollY);

  // The rest of the feedback and the score still arrive.
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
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
