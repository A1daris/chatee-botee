import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { apiErrors } from "@/lib/api-error";

test("the home page links to the progress page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Your progress" }).click();

  await expect(page).toHaveURL("/progress");
  await expect(
    page.getByRole("heading", { name: "Your progress" }),
  ).toBeVisible();
});

test("a new visitor sees a link to the topics", async ({ page }) => {
  // Without a visitor cookie, the page needs no database.
  await page.goto("/progress");
  await expect(page.getByText("You have no scores yet.")).toBeVisible();
  await page.getByRole("link", { name: "Pick a topic to start" }).click();
  await expect(page).toHaveURL("/");
});

test("Retry loads the scores after an error", async ({ page, context }) => {
  // These tests have no database, so the scores of a visitor can't be read.
  await context.addCookies([
    { name: "visitor-id", value: randomUUID(), url: "http://localhost:3000" },
  ]);
  await page.goto("/progress");
  const scores = page.getByRole("region", { name: "Scores by topic" });
  const error = scores.getByRole("alert");
  await expect(error).toContainText(apiErrors.INTERNAL_ERROR.message);
  await expect(
    page.getByRole("heading", { name: "Your progress" }),
  ).toBeVisible();

  // Still down.
  await error.getByRole("button", { name: "Retry" }).click();
  await expect(scores).toBeFocused();
  await expect(error).toBeVisible();

  // A new visitor needs no database, so now it works.
  await context.clearCookies();
  await error.getByRole("button", { name: "Retry" }).click();
  await expect(scores).toContainText("You have no scores yet.");
  await expect(error).toBeHidden();
  await expect(scores).toBeFocused();
});
