import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { questionBankSchema } from "@/lib/schemas/question";

const questions = questionBankSchema.parse(
  JSON.parse(readFileSync("data/questions.json", "utf8")),
);
const getNextLink = (page: Page) =>
  page.getByRole("link", { name: "Next question" });
const getQuestionId = (page: Page) =>
  new URL(page.url()).searchParams.get("question");

test("Next question goes through all questions of the topic", async ({
  page,
}) => {
  const ids = questions
    .filter((q) => q.topic === "javascript")
    .map(({ id }) => id);
  await page.goto("/practice/javascript");

  // All of them in the order of the bank, and then the first one again.
  for (const id of [...ids.slice(1), ids[0]]) {
    await getNextLink(page).click();
    await expect.poll(() => getQuestionId(page)).toBe(id);
  }
});

test("a level from an older version changes nothing", async ({ page }) => {
  // Until release 6, the user could choose a level.
  await page.addInitScript(() =>
    localStorage.setItem("level", '{"state":{"level":"middle"},"version":0}'),
  );
  // Architecture has no middle question, so the link would have been hidden.
  await page.goto("/practice/architecture");
  await getNextLink(page).click();
  const second = questions.filter((q) => q.topic === "architecture")[1];
  await expect.poll(() => getQuestionId(page)).toBe(second?.id);
  await expect(page.getByText(/^Question 2 of \d+ · senior$/)).toBeVisible();
});

test("the browser gets only the link to the next question", async ({
  request,
}) => {
  for (const topic of new Set(questions.map((q) => q.topic))) {
    const url = `/practice/${topic}`;
    // The page, and the data that a click on a link loads.
    for (const kind of ["page", "data"]) {
      const headers = kind === "data" ? { RSC: "1" } : undefined;
      const response = await request.get(url, { headers });
      expect(response.ok()).toBe(true);
      const source = await response.text();
      const topicQuestions = questions.filter((q) => q.topic === topic);
      // The link is there, so this is the right data.
      expect(source).toContain(topicQuestions[1]?.id);
      for (const { id } of topicQuestions.slice(2)) {
        expect(source).not.toContain(id);
      }
      expect(source).not.toContain("keyPoints");
      for (const point of topicQuestions.flatMap((q) => q.keyPoints)) {
        // The longest part without characters that HTML or JSON can escape.
        const [part = ""] = point
          .split(/[^\w ,.]/)
          .sort((a, b) => b.length - a.length);
        expect(part.length).toBeGreaterThan(5);
        expect(source).not.toContain(part);
      }
    }
  }
});
