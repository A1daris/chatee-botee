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

test.describe("on a touch screen", () => {
  test.use({ isMobile: true, hasTouch: true });

  const getInput = (page: Page) =>
    page.getByRole("textbox", { name: /^Your (answer|message)$/ });

  /** The score can arrive a moment before the reply ends. */
  const waitForEnd = (page: Page) =>
    expect(page.getByRole("button", { name: "Stop" })).toBeHidden();

  const scrollTo = (page: Page, y: number) =>
    page.evaluate(async (top) => {
      window.scrollTo(0, top);
      // The scroll event comes with the next frame.
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
    }, y);

  // Safari on iOS puts the text cursor in the wrong place in a sticky form. No
  // browser here has an on-screen keyboard, so this checks only the form.
  test("the form scrolls with the page while the user types", async ({
    page,
  }) => {
    await sendLongAnswer(page);
    await expect(getScore(page)).toBeInViewport();
    await waitForEnd(page);
    await scrollTo(page, 100_000);
    const input = getInput(page);
    const place = await input.boundingBox();

    await input.focus();
    // The form stays where it is until the user scrolls.
    await page.waitForTimeout(100);
    expect(await input.boundingBox()).toEqual(place);
    await scrollTo(page, 100);
    await expect(input).not.toBeInViewport();
    await scrollTo(page, 100_000);
    await expect(input).toBeInViewport();

    await scrollTo(page, 100);
    await input.blur();
    await expect(input).toBeInViewport();
  });

  // In the middle of the chat, the keyboard would cover the form on an iPhone.
  test("a tap on the field goes to the end of the chat", async ({ page }) => {
    await sendLongAnswer(page);
    await expect(getScore(page)).toBeInViewport();
    await waitForEnd(page);
    await scrollTo(page, 100);
    const input = getInput(page);
    const place = await input.boundingBox();

    await input.tap();
    await expect(input).toBeFocused();
    await expect.poll(() => distanceToEnd(page)).toBeLessThan(10);
    // The form itself doesn't move under the finger.
    expect(await input.boundingBox()).toEqual(place);
  });

  test("new text doesn't push the form away while the user types", async ({
    page,
  }) => {
    await sendLongAnswer(page);
    await expect(page.getByText("The main idea is correct.")).toBeVisible();
    // Chromium would keep the focused field in place by itself.
    await page.addStyleTag({ content: "* { overflow-anchor: none; }" });
    await scrollTo(page, 100_000);
    await getInput(page).focus();
    const top = (await getInput(page).boundingBox())?.y;

    await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
    expect((await getInput(page).boundingBox())?.y).toBe(top);

    await waitForEnd(page);
    // Not at the end of the page now, so the form must not jump there.
    await page.waitForTimeout(100);
    expect((await getInput(page).boundingBox())?.y).toBe(top);
    await scrollTo(page, 100_000);
    await scrollTo(page, 100);
    await expect(getInput(page)).not.toBeInViewport();
  });
});
