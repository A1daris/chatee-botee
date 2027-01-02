import { expect, test, type Locator, type Page } from "@playwright/test";
import type { Guide } from "@/lib/schemas/guide";

// The smallest screen that the app is made for.
test.use({
  viewport: { width: 360, height: 640 },
  isMobile: true,
  hasTouch: true,
});

// As long as the app allows.
const QUESTION = `${"What happens with the old request ".repeat(6)}?`.slice(
  -200,
);
const REPLY =
  "Right, the order isn't guaranteed. You also said why a slow response can win, and that is the main point here. Debounce isn't enough yet.";

const guide: Guide = {
  covered: [1],
  explained: [],
  mistakes: [],
  step: 1,
  correctness: 3,
  clarity: 4,
  isFinished: false,
  isAnswerShown: false,
};

async function useReply(page: Page, texts: string[], data: Guide) {
  const chunks = [
    { type: "start", messageId: "a1" },
    { type: "data-guide", data },
    ...texts.flatMap((delta, index) => [
      { type: "text-start", id: `${index}` },
      { type: "text-delta", id: `${index}`, delta },
      { type: "text-end", id: `${index}` },
    ]),
    { type: "finish" },
  ];
  await page.route("/api/chat", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join(""),
    }),
  );
}

async function sendAnswer(page: Page) {
  await page
    .getByRole("textbox")
    .fill("One more line of my answer.\n".repeat(20));
  await page.getByRole("button", { name: "Send" }).tap();
  await expect(getCard(page)).toBeVisible();
}

const getCard = (page: Page) => page.getByRole("region", { name: "Score" });
const getBar = (page: Page) =>
  page.getByRole("heading", { level: 1 }).locator("xpath=ancestor::div[3]");

async function getBox(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("It isn't visible");
  return { ...box, bottom: box.y + box.height, middle: box.y + box.height / 2 };
}

test("the card is two lines, and everything that the user needs is on one screen", async ({
  page,
}) => {
  await useReply(page, [REPLY, QUESTION], guide);
  // The topic with the longest name.
  await page.goto("/practice/architecture");
  await page.getByRole("textbox").fill("x");
  await expect(page.getByRole("timer")).toBeVisible();
  const barBefore = await getBox(getBar(page));
  await sendAnswer(page);

  const card = getCard(page);
  const correctness = await getBox(card.getByText("3/5"));
  const clarity = await getBox(card.getByText("4/5"));
  const button = await getBox(
    card.getByRole("button", { name: "Show the answer" }),
  );
  expect(Math.abs(correctness.middle - button.middle)).toBeLessThan(6);
  expect(Math.abs(clarity.middle - button.middle)).toBeLessThan(6);
  expect((await getBox(card.getByText(QUESTION))).y).toBeGreaterThanOrEqual(
    button.middle,
  );

  // The card, the form and the end of the reply are visible together.
  await expect(card).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
  const bar = await getBox(getBar(page));
  const reply = await getBox(page.getByText(REPLY));
  expect(reply.bottom).toBeGreaterThan(bar.bottom + 24);

  expect(bar.height).toBe(barBefore.height);
  await expect(page.getByRole("button", { name: "Show the score" })).toHaveText(
    "3/5",
  );
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBe(360);
});

test("Next turns bright when the talk is finished", async ({ page }) => {
  await useReply(page, [REPLY], { ...guide, correctness: 4, isFinished: true });
  await page.goto("/practice/javascript");
  const inBar = getBar(page).getByRole("link", { name: "Next question" });
  const quiet = await inBar.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await sendAnswer(page);

  const inCard = getCard(page).getByRole("link", { name: "Next question" });
  await expect(inCard).toBeInViewport({ ratio: 1 });
  const bright = await inCard.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  expect(bright).not.toBe(quiet);
  await expect(inBar).toHaveCSS("background-color", bright);
});
