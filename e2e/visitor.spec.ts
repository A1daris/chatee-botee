import { expect, test, type BrowserContext } from "@playwright/test";
import { FAKE_FEEDBACK } from "@/lib/ai/fake-model";

/** Sends an answer in a new tab. Returns the visitor cookie after the reply. */
async function sendAnswer(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto("/practice/javascript");
  await page.getByRole("textbox", { name: "Your answer" }).fill("My answer");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();

  expect(await page.evaluate(() => document.cookie)).not.toContain(
    "visitor-id",
  );
  const cookies = await context.cookies();
  const cookie = cookies.find(({ name }) => name === "visitor-id");
  if (!cookie) throw new Error("There is no visitor-id cookie");
  return cookie;
}

test("each browser has its own visitor id and keeps it", async ({
  browser,
  context,
}) => {
  const first = await sendAnswer(context);
  expect(first.httpOnly).toBe(true);

  const second = await sendAnswer(context);
  expect(second.value).toBe(first.value);
  // The second request starts the 90 days again.
  expect(second.expires).toBeGreaterThan(first.expires);

  const otherBrowser = await browser.newContext();
  const other = await sendAnswer(otherBrowser);
  expect(other.value).not.toBe(first.value);
  await otherBrowser.close();
});
