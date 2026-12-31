import { expect, test, type Page } from "@playwright/test";
import { apiErrors } from "@/lib/api-error";
import type { SessionListItem } from "@/lib/schemas/session";

// The browser tests have no database, so they use fixed API responses.
const scored: SessionListItem = {
  id: "5b0c1b0e-6a4e-4f0e-9d55-0d6a3c1f7a01",
  topic: "javascript",
  question: "Why does the page freeze?",
  updatedAt: "2026-12-30T10:00:00.000Z",
  score: { correctness: 4, clarity: 3 },
};
const removed: SessionListItem = {
  id: "5b0c1b0e-6a4e-4f0e-9d55-0d6a3c1f7a02",
  topic: "react",
  question: null,
  updatedAt: "2026-12-29T10:00:00.000Z",
  score: null,
};

const { status, message } = apiErrors.INTERNAL_ERROR;
const failure = {
  status,
  json: { error: { code: "INTERNAL_ERROR", message } },
};

const getSessions = (page: Page) =>
  page.getByRole("region", { name: "Saved sessions" }).getByRole("listitem");

test("the home page links to the list, and each session to its chat", async ({
  page,
}) => {
  await page.route("/api/sessions", (route) =>
    route.fulfill({ json: { sessions: [scored, removed] } }),
  );
  await page.goto("/");
  await page.getByRole("link", { name: "Your sessions" }).click();

  const [first, second] = [0, 1].map((n) => getSessions(page).nth(n)) as [
    ReturnType<typeof getSessions>,
    ReturnType<typeof getSessions>,
  ];
  await expect(first).toContainText("JavaScript");
  await expect(first).toContainText("Dec 30, 2026");
  await expect(first).toContainText("Why does the page freeze?");
  await expect(first).toContainText("Correctness 4 of 5, clarity 3 of 5");
  await expect(first.getByRole("link")).toHaveAttribute(
    "href",
    `/practice/javascript?session=${scored.id}`,
  );
  await expect(second).toContainText("This question is no longer available.");
  await expect(second).toContainText("No score");
});

test("a new visitor sees that there are no sessions", async ({ page }) => {
  // Without a visitor cookie, the real endpoint needs no database.
  await page.goto("/sessions");
  await expect(page.getByText("You have no saved sessions yet.")).toBeVisible();
  await page.getByRole("link", { name: "Pick a topic to start" }).click();
  await expect(page).toHaveURL("/");
});

test("Retry loads the list after an error", async ({ page }) => {
  let isDown = true;
  await page.route("/api/sessions", (route) =>
    route.fulfill(isDown ? failure : { json: { sessions: [scored] } }),
  );
  await page.goto("/sessions");
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByText("You have no saved sessions yet.")).toBeHidden();

  isDown = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(getSessions(page)).toHaveCount(1);
  await expect(page.getByText(message)).toBeHidden();
  await expect(
    page.getByRole("region", { name: "Saved sessions" }),
  ).toBeFocused();
});

test("Back shows the cached list at once, also if the refresh fails", async ({
  page,
}) => {
  let finishRefresh = () => {};
  const refresh = new Promise<void>((resolve) => (finishRefresh = resolve));
  let isBack = false;
  let isRefreshing = false;
  await page.route("/api/sessions", async (route) => {
    if (!isBack) return route.fulfill({ json: { sessions: [scored] } });
    isRefreshing = true;
    await refresh;
    return route.fulfill(failure);
  });
  await page.goto("/sessions");
  await expect(getSessions(page)).toHaveCount(1);
  // A link inside the app. A page load would also clear the cache.
  await page.getByRole("link", { name: "ChateeBotee" }).click();
  await expect(page).toHaveURL("/");
  isBack = true;
  await page.goBack();

  // The new request is still waiting.
  await expect(getSessions(page)).toHaveCount(1);
  await expect.poll(() => isRefreshing).toBe(true);
  await expect(page.getByText("Loading your sessions…")).toBeHidden();

  finishRefresh();
  await expect(page.getByText(message)).toBeVisible();
  await expect(getSessions(page)).toHaveCount(1);
});

test("the list fits a screen of 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const question = `${"A long question ".repeat(20)}${"x".repeat(100)}`;
  await page.route("/api/sessions", (route) =>
    route.fulfill({ json: { sessions: [{ ...scored, question }, removed] } }),
  );
  await page.goto("/sessions");
  await expect(getSessions(page)).toHaveCount(2);
  const width = await page.evaluate(() => document.body.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test.describe("delete", () => {
  const third: SessionListItem = {
    ...scored,
    id: "5b0c1b0e-6a4e-4f0e-9d55-0d6a3c1f7a03",
    topic: "browser",
  };

  /** Opens the list with three sessions. The caller answers each delete. */
  async function openList(page: Page) {
    const server = { sessions: [scored, removed, third] };
    await page.route("/api/sessions", (route) =>
      route.fulfill({ json: { sessions: server.sessions } }),
    );
    await page.goto("/sessions");
    await expect(getSessions(page)).toHaveCount(3);
    return server;
  }

  async function deleteChat(page: Page, topic: string) {
    await page
      .getByRole("button", { name: `Delete the ${topic} chat` })
      .click();
    await page
      .getByRole("dialog", { name: "Delete this chat?" })
      .getByRole("button", { name: "Delete" })
      .click();
  }

  const getLink = (page: Page, topic: string) =>
    getSessions(page).getByRole("link", { name: topic });

  test("Cancel and Escape delete nothing", async ({ page }) => {
    let isRequested = false;
    await page.route("/api/sessions/*", (route) => {
      isRequested = true;
      return route.fulfill({ status: 204 });
    });
    await openList(page);
    const button = page.getByRole("button", { name: "Delete the React chat" });
    const dialog = page.getByRole("dialog");

    await button.click();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    await expect(getSessions(page)).toHaveCount(3);
    expect(isRequested).toBe(false);
  });

  test("sessions disappear at once, and the focus stays in the list", async ({
    page,
  }) => {
    const server = await openList(page);
    let answer = () => {};
    const wait = new Promise<void>((resolve) => (answer = resolve));
    await page.route("/api/sessions/*", async (route) => {
      await wait;
      const id = route.request().url().split("/").at(-1);
      server.sessions = server.sessions.filter((s) => s.id !== id);
      return route.fulfill({ status: 204 });
    });

    // No request has an answer yet.
    await deleteChat(page, "React");
    await expect(getSessions(page)).toHaveCount(2);
    await expect(getLink(page, "Browser")).toBeFocused();
    await deleteChat(page, "Browser");
    await expect(getSessions(page)).toHaveCount(1);
    await expect(getLink(page, "JavaScript")).toBeFocused();
    await deleteChat(page, "JavaScript");
    await expect(
      page.getByText("You have no saved sessions yet."),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Saved sessions" }),
    ).toBeFocused();

    answer();
    await expect.poll(() => server.sessions.length).toBe(0);
    await expect(getSessions(page)).toHaveCount(0);
  });

  test("a failed delete puts the session back in its place", async ({
    page,
  }) => {
    const server = await openList(page);
    let isDown = true;
    await page.route("/api/sessions/*", async (route) => {
      // The other delete works.
      const id = route.request().url().split("/").at(-1);
      if (isDown && id === removed.id) return route.fulfill(failure);
      server.sessions = server.sessions.filter((s) => s.id !== id);
      return route.fulfill({ status: 204 });
    });

    await deleteChat(page, "React");
    const error = getSessions(page).nth(1).getByRole("alert");
    await expect(error).toContainText("This chat wasn't deleted.");
    await expect(getLink(page, "React")).toBeVisible();
    await deleteChat(page, "JavaScript");
    await expect(getSessions(page)).toHaveCount(2);
    await expect(getSessions(page).nth(0)).toContainText("React");

    isDown = false;
    await deleteChat(page, "React");
    await expect(getSessions(page)).toHaveCount(1);
    await expect(getSessions(page)).toContainText("Browser");
  });

  test("a session that is already deleted doesn't come back", async ({
    page,
  }) => {
    const server = await openList(page);
    const { status, message } = apiErrors.SESSION_NOT_FOUND;
    await page.route("/api/sessions/*", (route) => {
      server.sessions = [scored, third];
      return route.fulfill({
        status,
        json: { error: { code: "SESSION_NOT_FOUND", message } },
      });
    });
    const response = page.waitForResponse("/api/sessions/*");
    await deleteChat(page, "React");
    await response;
    await expect(getSessions(page)).toHaveCount(2);
    await expect(page.getByText("This chat wasn't deleted.")).toBeHidden();
  });

  test("a refresh from before the delete doesn't bring the session back", async ({
    page,
  }) => {
    const all = [scored, removed, third];
    let refresh: "none" | "old" | "failed" = "none";
    let sendOldList = () => {};
    const wait = new Promise<void>((resolve) => (sendOldList = resolve));
    let isOldListAsked = false;
    await page.route("/api/sessions", async (route) => {
      // The refresh after the delete fails, so it can't hide a wrong list.
      if (refresh === "failed") return route.fulfill(failure);
      if (refresh === "old") {
        isOldListAsked = true;
        await wait;
      }
      // The app can have cancelled the request.
      return route.fulfill({ json: { sessions: all } }).catch(() => {});
    });
    await page.route("/api/sessions/*", (route) => {
      refresh = "failed";
      return route.fulfill({ status: 204 });
    });
    await page.goto("/sessions");
    await expect(getSessions(page)).toHaveCount(3);
    await page.getByRole("link", { name: "ChateeBotee" }).click();
    await expect(page).toHaveURL("/");
    refresh = "old";
    await page.goBack();
    await expect.poll(() => isOldListAsked).toBe(true);

    await deleteChat(page, "React");
    await expect(page.getByText(message)).toBeVisible();
    sendOldList();
    await page.waitForTimeout(300);
    await expect(getSessions(page)).toHaveCount(2);
    await expect(getLink(page, "React")).toBeHidden();
  });
});
