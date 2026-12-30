import { expect, test } from "@playwright/test";

test("the home page shows the topics", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Practice for your frontend interview" }),
  ).toBeVisible();

  for (const name of [
    "JavaScript",
    "TypeScript",
    "React",
    "Browser",
    "Architecture",
  ]) {
    await expect(page.getByRole("link", { name })).toBeVisible();
  }
});

test("the example shows a score and opens its question", async ({ page }) => {
  await page.goto("/");

  const example = page.getByRole("region", { name: "How feedback looks" });
  await expect(example).toContainText("2 out of 5");
  await example.getByRole("link", { name: "Try this question" }).click();

  await expect(
    page.getByRole("heading", { name: "A search field sends a request" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Your answer" }),
  ).toBeVisible();
});

test("the home page fits a phone 360 px wide", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");

  await expect(
    page.getByRole("region", { name: "How feedback looks" }),
  ).toBeVisible();
  const width = await page.evaluate(() => document.body.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});
