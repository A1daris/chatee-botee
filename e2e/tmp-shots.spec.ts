import { test, type Page } from "@playwright/test";
const guide = { covered: [1], explained: [], mistakes: [], step: 1, correctness: 2, clarity: 4, isFinished: false, isAnswerShown: false };
const replies = [
  { texts: ["Right, the order of the responses isn't guaranteed.", "The user types three letters, and three requests are on their way. What do you do with the first two?"], data: guide },
  { texts: ["Yes, abort() stops the old request, so its response can't win.", "What does the user see when a request was cancelled?"], data: { ...guide, covered: [1, 2], correctness: 3, clarity: 5 } },
  { texts: ["Exactly, it isn't a real failure. This is a good answer now, so you can go on with the next question."], data: { ...guide, covered: [1, 2, 3, 4], correctness: 4, clarity: 5, isFinished: true } },
];
async function run(page: Page, name: string) {
  let n = 0;
  await page.route("/api/chat", (route) => {
    const { texts, data } = replies[n++]!;
    const chunks = [{ type: "start", messageId: `a${n}` }, { type: "data-guide", data }, ...texts.flatMap((delta, i) => [{ type: "text-start", id: `${i}` }, { type: "text-delta", id: `${i}`, delta }, { type: "text-end", id: `${i}` }]), { type: "finish" }];
    return route.fulfill({ contentType: "text/event-stream", body: chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") });
  });
  await page.goto("/practice/javascript?question=js-request-race-1");
  const answers = ["Each request takes a different time, so the responses can come back in a different order.", "I would cancel them with an AbortController.", "Nothing. I ignore the AbortError, and I drop each response that isn't for the latest search."];
  for (const [i, a] of answers.entries()) {
    await page.getByRole("textbox").fill(a);
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByText(replies[i]!.texts[0]!).waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `shots/${name}-${i + 1}.png` });
  }
}
test.describe("phone", () => { test.use({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); test("shots", ({ page }) => run(page, "phone")); });
test.describe("desktop", () => { test.use({ viewport: { width: 1100, height: 800 } }); test("shots", ({ page }) => run(page, "desktop")); });
