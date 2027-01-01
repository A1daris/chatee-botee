import { expect, test } from "@playwright/test";

test("the home page links to the progress page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Your progress" }).click();

  await expect(page).toHaveURL("/progress");
  await expect(
    page.getByRole("heading", { name: "Your progress" }),
  ).toBeVisible();
});

test("a new visitor sees all topics without a score", async ({ page }) => {
  // Without a visitor cookie, the page needs no database.
  await page.goto("/progress");
  const topics = page.getByRole("main").getByRole("listitem");
  await expect(topics).toHaveCount(5);
  await expect(topics.filter({ hasText: "No scores yet" })).toHaveCount(5);
});
