import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { questionBankSchema } from "@/lib/schemas/question";

const questions = questionBankSchema.parse(
  JSON.parse(readFileSync("data/questions.json", "utf8")),
);
const getMenu = (page: Page) =>
  page.getByRole("combobox", { name: "Next questions" });
const getNextLink = (page: Page) =>
  page.getByRole("link", { name: "Next question" });
const getQuestionId = (page: Page) =>
  new URL(page.url()).searchParams.get("question");

test("with Senior, Next question shows only senior questions", async ({
  page,
}) => {
  const senior = questions
    .filter((q) => q.topic === "javascript" && q.level === "senior")
    .map(({ id }) => id);
  await page.goto(`/practice/javascript?question=${senior[0]}`);
  await getMenu(page).selectOption("Senior");

  // All of them in the order of the bank, and then the first one again.
  for (const id of [...senior.slice(1), senior[0]]) {
    await getNextLink(page).click();
    await expect.poll(() => getQuestionId(page)).toBe(id);
    await expect(
      page.getByText(/^Question \d+ of \d+ · senior$/),
    ).toBeVisible();
  }
});

test("a new level keeps the question and the typed answer", async ({
  page,
}) => {
  await page.goto("/practice/javascript");
  const heading = page.getByRole("heading", { name: "There are 50,000 rows" });
  await expect(heading).toBeVisible();
  await page.getByRole("textbox").fill("My draft");
  await getMenu(page).selectOption("Middle");
  await expect(heading).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue("My draft");
});

test("without another question of the level, a message replaces the link", async ({
  page,
}) => {
  await page.goto("/practice/architecture");
  await expect(getNextLink(page)).toBeVisible();
  await getMenu(page).selectOption("Middle");
  await expect(
    page.getByText("No middle questions in this topic."),
  ).toBeVisible();
  await expect(getNextLink(page)).toBeHidden();

  // The level applies to all topics. React has one middle question.
  const only = questions.find(
    (q) => q.topic === "react" && q.level === "middle",
  );
  await page.goto(`/practice/react?question=${only?.id}`);
  await expect(
    page.getByText("No other middle questions in this topic."),
  ).toBeVisible();
  await getMenu(page).selectOption("All levels");
  await expect(getNextLink(page)).toBeVisible();
});

test("the level can't be chosen before the scripts have loaded", async ({
  page,
}) => {
  let loadScripts = () => {};
  const wait = new Promise<void>((resolve) => (loadScripts = resolve));
  await page.route(/\.js(\?|$)/, async (route) => {
    await wait;
    await route.continue();
  });
  // The load event waits for the scripts.
  await page.goto("/practice/javascript", { waitUntil: "commit" });
  await expect(getMenu(page)).toBeDisabled();

  loadScripts();
  await expect(getMenu(page)).toBeEnabled();
  await getMenu(page).selectOption("Senior");
  await page.reload();
  await expect(getMenu(page)).toHaveValue("senior");
});

test("a refresh keeps the level without a hydration warning", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/practice/javascript");
  await getMenu(page).selectOption("Middle");
  await page.reload();
  await expect(getMenu(page)).toHaveValue("middle");
  expect(errors).toEqual([]);
});

test("the browser gets no key points", async ({ request }) => {
  for (const topic of new Set(questions.map((q) => q.topic))) {
    const url = `/practice/${topic}`;
    // The page, and the data that a click on a link loads.
    for (const kind of ["page", "data"]) {
      const headers = kind === "data" ? { RSC: "1" } : undefined;
      const response = await request.get(url, { headers });
      expect(response.ok()).toBe(true);
      const source = await response.text();
      const topicQuestions = questions.filter((q) => q.topic === topic);
      // The ids are there, so this is the right data.
      expect(source).toContain(topicQuestions[1]?.id);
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
