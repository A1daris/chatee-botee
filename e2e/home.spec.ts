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
