import { expect, type Page } from "@playwright/test";
import { FAKE_REPLY } from "@/lib/ai/fake-model";
import { expectNoViolations, viewports } from "./testing/accessibility";
import { saveScores, test } from "./testing/visitors";

// React is weak. JavaScript has a low average too, but only one session.
const WITH_WEAK_TOPIC = [
  { topic: "react", correctness: 1, clarity: 2 },
  { topic: "react", correctness: 2, clarity: 3 },
  { topic: "javascript", correctness: 1, clarity: 2 },
] as const;

const getTopic = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ hasText: name });

async function finishSession(page: Page) {
  await page.getByRole("textbox").fill("My test answer");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByText(FAKE_REPLY).filter({ visible: true }),
  ).toBeVisible();
  // The stream ends only after the score is saved.
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
}

test("a new score shows on the next visit, also with Back", async ({
  openBrowser,
}) => {
  const page = await openBrowser();
  await page.goto("/practice/react");
  await finishSession(page);
  async function goHome() {
    await page.getByRole("link", { name: "ChateeBotee" }).click();
    await expect(page).toHaveURL("/");
  }
  const react = getTopic(page, "React");

  await goHome();
  await page.getByRole("link", { name: "Your progress" }).click();
  await expect(react).toContainText("1 scored session");

  // By a link.
  await goHome();
  await page.getByRole("link", { name: "React" }).click();
  await finishSession(page);
  await goHome();
  await page.getByRole("link", { name: "Your progress" }).click();
  await expect(react).toContainText("2 scored sessions");

  // With Back, from a page that was opened after the progress page.
  await goHome();
  await page.getByRole("link", { name: "React" }).click();
  await finishSession(page);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await page.goBack();
  await expect(page).toHaveURL("/progress");
  await expect(react).toContainText("3 scored sessions");
});

test("two browsers never see each other's scores", async ({ openBrowser }) => {
  const [page, other] = [await openBrowser(), await openBrowser()];
  await page.goto("/practice/react");
  await finishSession(page);
  await other.goto("/practice/browser");
  await finishSession(other);

  for (const [visitor, topic] of [
    [page, "React"],
    [other, "Browser"],
    // Again, in case the server kept the page of the other visitor.
    [page, "React"],
  ] as const) {
    await visitor.goto("/progress");
    const scored = visitor
      .getByRole("listitem")
      .filter({ hasText: "scored session" });
    await expect(scored).toHaveCount(1);
    await expect(scored).toContainText(topic);
  }
});

test("a finished session changes the average", async ({ openBrowser }) => {
  const page = await openBrowser();
  await saveScores(page, [{ topic: "javascript", correctness: 1, clarity: 2 }]);
  await page.goto("/progress");
  await expect(getTopic(page, "JavaScript")).toContainText("1.5 of 5");

  await page.goto("/practice/javascript");
  await finishSession(page);
  await page.goto("/progress");
  // A first answer to the fake model gets 2 and 3, so 2.5 for this session.
  await expect(getTopic(page, "JavaScript")).toContainText("2.0 of 5");
});

test("a weak topic links to its practice page", async ({ openBrowser }) => {
  const page = await openBrowser();
  await saveScores(page, [...WITH_WEAK_TOPIC]);
  await page.goto("/progress");
  const link = page.getByRole("link", { name: /^Practise / });
  await expect(link).toHaveCount(1);
  await expect(page.getByText("Weak topic")).toHaveCount(1);
  await expect(getTopic(page, "React")).toContainText("Weak topic");

  await link.click();
  await expect(page).toHaveURL("/practice/react");
  await expect(
    page.getByRole("heading", { name: "React", exact: true }),
  ).toBeVisible();
});

test("the scores are in the HTML from the server", async ({ openBrowser }) => {
  const page = await openBrowser();
  await saveScores(page, [...WITH_WEAK_TOPIC]);
  const response = await page.request.get("/progress");
  // Next.js also sends the data of a page in scripts, and that isn't enough.
  const html = (await response.text()).replace(
    /<script\b[\s\S]*?<\/script>/g,
    "",
  );
  expect(html).toContain(">2.0</span>"); // React
  expect(html).toContain(">1.5</span>"); // JavaScript
  expect(html).toContain("Weak topic");
  expect(html).toContain('href="/practice/react"');
});

for (const [name, viewport] of viewports) {
  test(`axe finds no problem in a list with a weak topic, ${name}`, async ({
    openBrowser,
  }) => {
    const page = await openBrowser();
    await page.setViewportSize(viewport);
    await saveScores(page, [...WITH_WEAK_TOPIC]);
    await page.goto("/progress");
    await expect(page.getByText("Weak topic")).toBeVisible();
    await expectNoViolations(page);
  });
}
