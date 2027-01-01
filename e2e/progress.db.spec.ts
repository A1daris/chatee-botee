import { expect, type Page } from "@playwright/test";
import { FAKE_FEEDBACK } from "@/lib/ai/fake-model";
import { test } from "./testing/visitors";

async function finishSession(page: Page) {
  await page.getByRole("textbox").fill("My test answer");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByText(FAKE_FEEDBACK).filter({ visible: true }),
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
  const react = page.getByRole("listitem").filter({ hasText: "React" });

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
