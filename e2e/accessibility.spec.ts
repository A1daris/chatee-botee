import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { FAKE_FEEDBACK } from "@/lib/ai/fake-model";
import { apiErrors } from "@/lib/api-error";

const WCAG_22_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoViolations(page: Page) {
  // A colour that is still changing can have too little contrast for a moment.
  await page.addStyleTag({ content: "* { transition: none !important; }" });
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG_22_AA)
    .analyze();
  // Only the rule and the elements, so a failed test is easy to read.
  const found = violations.map(({ id, help, nodes }) => ({
    id,
    help,
    elements: nodes.map(({ html }) => html),
  }));
  expect(found).toEqual([]);
}

async function sendAnswer(page: Page) {
  await page.goto("/practice/javascript");
  await page.getByRole("textbox").fill("My test answer");
  await page.getByRole("button", { name: "Send" }).click();
}

async function failRequests(page: Page, path: string) {
  const { status, message } = apiErrors.AI_UNAVAILABLE;
  await page.route(path, (route) =>
    route.fulfill({
      status,
      json: { error: { code: "AI_UNAVAILABLE", message } },
    }),
  );
  return message;
}

for (const [name, viewport] of [
  ["desktop", { width: 1280, height: 800 }],
  ["phone", { width: 360, height: 740 }],
] as const) {
  test.describe(name, () => {
    test.use({ viewport });

    test("home page", async ({ page }) => {
      await page.goto("/");
      await expectNoViolations(page);
    });

    test("progress page", async ({ page }) => {
      await page.goto("/progress");
      await expect(page.getByText("You have no scores yet.")).toBeVisible();
      await expectNoViolations(page);
    });

    test("progress page error", async ({ page, context }) => {
      // Without a database, the scores of a visitor can't be read.
      await context.addCookies([
        {
          name: "visitor-id",
          value: "5b0c1b0e-6a4e-4f0e-9d55-0d6a3c1f7a01",
          url: "http://localhost:3000",
        },
      ]);
      await page.goto("/progress");
      await expect(
        page.getByText(apiErrors.INTERNAL_ERROR.message),
      ).toBeVisible();
      await expectNoViolations(page);
    });

    test("session list", async ({ page }) => {
      const session = {
        id: "5b0c1b0e-6a4e-4f0e-9d55-0d6a3c1f7a01",
        topic: "react",
        question: "Why does the list render twice?",
        updatedAt: "2026-12-30T10:00:00.000Z",
        score: { correctness: 4, clarity: 3 },
      };
      await page.route("/api/sessions", (route) =>
        route.fulfill({ json: { sessions: [session] } }),
      );
      await page.goto("/sessions");
      await expect(page.getByText(session.question)).toBeVisible();
      await expectNoViolations(page);

      // The dialog, and then the error after a failed delete.
      await failRequests(page, "/api/sessions/*");
      await page.getByRole("button", { name: "Delete the React" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expectNoViolations(page);
      await dialog.getByRole("button", { name: "Delete" }).click();
      await expect(page.getByText("This chat wasn't deleted.")).toBeVisible();
      await expectNoViolations(page);
    });

    test("empty session list", async ({ page }) => {
      await page.goto("/sessions");
      await expect(
        page.getByText("You have no saved sessions yet."),
      ).toBeVisible();
      await expectNoViolations(page);
    });

    test("session list error", async ({ page }) => {
      const message = await failRequests(page, "/api/sessions");
      await page.goto("/sessions");
      await expect(page.getByText(message)).toBeVisible();
      await expectNoViolations(page);
    });

    test("question with code", async ({ page }) => {
      await page.goto("/practice/javascript");
      await expect(
        page.getByRole("region", { name: "Code for the question" }),
      ).toBeVisible();
      await expectNoViolations(page);
    });

    test("no other question of the level", async ({ page }) => {
      await page.goto("/practice/architecture");
      await page
        .getByRole("combobox", { name: "Next questions" })
        .selectOption("Middle");
      await expect(
        page.getByText("No middle questions in this topic."),
      ).toBeVisible();
      await expectNoViolations(page);
    });

    test("running timer", async ({ page }) => {
      await page.goto("/practice/architecture");
      await page.getByRole("textbox").fill("My draft");
      await expect(page.getByRole("timer")).toHaveText("0:01");
      await expectNoViolations(page);
    });

    test("privacy notice", async ({ page }) => {
      await page.goto("/practice/javascript");
      const line = page.getByText("Answers are saved and sent to Google.");
      const details = page.getByText("Don't enter personal data.");
      await expect(line).toBeVisible();
      await expect(details).toBeHidden();
      // One line of small text has a height of 16 px, plus 8 px of padding.
      expect((await line.boundingBox())?.height).toBeLessThanOrEqual(24);

      await line.click();
      await expect(details).toBeVisible();
      await expectNoViolations(page);
    });

    test("feedback and score card", async ({ page }) => {
      await sendAnswer(page);
      await expect(page.getByRole("region", { name: "Score" })).toContainText(
        "out of 5",
      );
      // The score comes first, so wait for the end of the feedback too.
      await expect(page.getByText(FAKE_FEEDBACK)).toBeVisible();
      await expectNoViolations(page);
    });

    test("chat error", async ({ page }) => {
      const message = await failRequests(page, "/api/chat");
      await sendAnswer(page);
      await expect(
        page.getByRole("alert").filter({ hasText: message }),
      ).toBeVisible();
      await expectNoViolations(page);
    });

    test("score error", async ({ page }) => {
      // The app requests a score only if the feedback came without one.
      const chunks = [
        { type: "text-start", id: "1" },
        { type: "text-delta", id: "1", delta: "Feedback without a score" },
        { type: "text-end", id: "1" },
      ];
      await page.route("/api/chat", (route) =>
        route.fulfill({
          contentType: "text/event-stream",
          body: chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join(""),
        }),
      );
      const message = await failRequests(page, "/api/score");
      await sendAnswer(page);
      await expect(page.getByRole("region", { name: "Score" })).toContainText(
        message,
      );
      await expectNoViolations(page);
    });
  });
}
