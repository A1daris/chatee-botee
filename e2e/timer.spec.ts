import { expect, test } from "@playwright/test";
import { FAKE_FEEDBACK } from "@/lib/ai/fake-model";

test("the time stops at Send and fits the bar of a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.clock.install();
  // The topic with the longest name.
  await page.goto("/practice/architecture");
  const timer = page.getByRole("timer", { name: "Answer time" });
  const field = page.getByRole("textbox");
  await expect(timer).toBeHidden();

  await field.fill("My test answer");
  await page.clock.fastForward("12:34");
  await expect(timer).toHaveText(/^12:3\d$/);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
  const time = await timer.textContent();

  // The bar has the most buttons at the end of the chat.
  await page.setViewportSize({ width: 360, height: 400 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(
    page.getByRole("button", { name: "Show the question" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Show the score" }),
  ).toBeVisible();
  // A second line for the time would make the bar higher.
  const heading = (await page
    .getByRole("heading", { level: 1 })
    .boundingBox())!;
  const box = (await timer.boundingBox())!;
  expect(Math.abs(box.y - heading.y)).toBeLessThan(heading.height);
  const width = await page.evaluate(() => document.body.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
  await page.clock.fastForward("01:00");
  await expect(timer).toHaveText(time ?? "");
});
