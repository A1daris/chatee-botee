import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PracticeChat } from "@/components/practice-chat";
import { apiErrors } from "@/lib/api-error";
import type { RestoredChat } from "@/lib/restore-chat";
import type { Guide } from "@/lib/schemas/guide";

// The whole way, with the server and the fake model, is in e2e/talk.spec.ts.

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const guide: Guide = {
  covered: [1],
  explained: [],
  mistakes: ["a wrong quote"],
  step: 1,
  correctness: 2,
  clarity: 3,
  isFinished: false,
  isAnswerShown: false,
};
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

function toResponse(chunks: object[]) {
  return new Response(
    chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join(""),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}

let replyCount = 0;
function reply(text: string, question?: string, data: Guide | null = guide) {
  const id = `reply-${++replyCount}`;
  return toResponse([
    { type: "start", messageId: id },
    ...(data ? [{ type: "data-guide", data }] : []),
    ...[text, question].flatMap((delta, index) =>
      delta
        ? [
            { type: "text-start", id: `${index}` },
            { type: "text-delta", id: `${index}`, delta },
            { type: "text-end", id: `${index}` },
          ]
        : [],
    ),
    { type: "finish" },
  ]);
}

const failure = () =>
  Response.json(
    {
      error: {
        code: "AI_UNAVAILABLE",
        message: apiErrors.AI_UNAVAILABLE.message,
      },
    },
    { status: 502 },
  );

function renderChat(savedChat?: RestoredChat) {
  render(
    <PracticeChat
      questionId="js-long-task-1"
      savedChat={savedChat && { ...savedChat, sessionId: crypto.randomUUID() }}
      heading={<h1>JavaScript</h1>}
      questionInfo={<p>1 of 12</p>}
      nextQuestion={{ id: "js-2", topic: "javascript" }}
    >
      <p>The question</p>
    </PracticeChat>,
  );
}

const field = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const card = () => screen.getByRole("region", { name: "Score" });
const showAnswer = () =>
  screen.getByRole("button", { name: "Show the answer" });

async function send(text: string) {
  fireEvent.change(field(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await settle();
}

/** Waits until the reply, or the error, is complete. */
const settle = () =>
  act(async () => {
    await waitFor(() => screen.getByRole("button", { name: "Send" }));
  });

const sent = () =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));

test("each message goes with the guide of the last reply", async () => {
  const better = { ...guide, covered: [1, 2], correctness: 3 };
  fetchMock
    .mockResolvedValueOnce(reply("Good.", "And then?"))
    .mockResolvedValueOnce(reply("Better.", "What else?", better))
    .mockResolvedValueOnce(reply("Yes."));
  renderChat();
  await send("One");
  await send("Two");
  // Only the newest question is on the card.
  expect(card().textContent).toContain("3 out of 5");
  expect(card().textContent).toContain("What else?");
  expect(screen.getByText(/^Good\.\s+And then\?$/)).toBeTruthy();
  expect(screen.getByText("Better.")).toBeTruthy();

  await send("Three");
  expect(sent().map((body) => [body.guided, body.guide])).toEqual([
    [true, undefined],
    [true, guide],
    [true, better],
  ]);
});

test("a message that is sent again goes with the guide before it", async () => {
  const partial = { ...guide, correctness: 5 };
  fetchMock
    .mockResolvedValueOnce(reply("Good.", "And then?"))
    .mockResolvedValueOnce(
      toResponse([
        { type: "start", messageId: "broken" },
        { type: "data-guide", data: partial },
        { type: "text-start", id: "1" },
        { type: "text-delta", id: "1", delta: "Half" },
        { type: "error", errorText: "AI_UNAVAILABLE" },
      ]),
    )
    .mockResolvedValueOnce(reply("Yes."));
  renderChat();
  await send("One");
  await send("Two");
  expect(field().value).toBe("Two");
  await send("Two again");
  expect(sent()[2].guide).toEqual(guide);
  expect(sent()[2].messages.at(-1).id).toBe(sent()[1].messages.at(-1).id);
  expect(screen.queryByText("Half")).toBeNull();
});

test("a failed Show the answer leaves the chat as it was", async () => {
  fetchMock
    .mockResolvedValueOnce(reply("Good.", "And then?"))
    .mockResolvedValueOnce(failure())
    .mockResolvedValueOnce(
      reply("You could say: this", undefined, {
        ...guide,
        isFinished: true,
        isAnswerShown: true,
      }),
    );
  renderChat();
  await send("One");
  fireEvent.change(field(), { target: { value: "My draft" } });
  showAnswer().focus();
  fireEvent.click(showAnswer());
  expect(document.activeElement).toBe(field());
  await settle();

  expect(screen.getByRole("alert").textContent).toBe(
    apiErrors.AI_UNAVAILABLE.message,
  );
  expect(screen.queryByText("Show me the answer.")).toBeNull();
  expect(field().value).toBe("My draft");
  expect(card().textContent).toContain("And then?");

  fireEvent.click(showAnswer());
  await settle();
  expect(sent()[2]).toMatchObject({ showAnswer: true, guide });
  expect(screen.getByText("You could say: this")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("button", { name: "Show the answer" })).toBeNull();
  expect(card().textContent).toContain("2 out of 5");
});

test("after Show the answer, a failed message before it isn't replaced", async () => {
  fetchMock
    .mockResolvedValueOnce(reply("Good.", "And then?"))
    .mockResolvedValueOnce(failure())
    .mockResolvedValueOnce(reply("You could say: this"))
    .mockResolvedValueOnce(reply("Yes."));
  renderChat();
  await send("One");
  await send("Two");
  fireEvent.click(showAnswer());
  await settle();
  await send("Two again");
  // The answer is still there.
  expect(screen.getByText(/You could say: this/)).toBeTruthy();
});

test("a chat from before the guided talk keeps its score under the last reply", async () => {
  const text = (text: string) => ({ type: "text" as const, text });
  const score = { correctness: 5, clarity: 4, fix: "Add an example." };
  renderChat({
    messages: [
      { id: "u1", role: "user", parts: [text("Old answer")] },
      {
        id: "a1",
        role: "assistant",
        parts: [{ type: "data-score", data: score }, text("Old feedback")],
      },
    ],
  });
  expect(card().textContent).toContain("5 out of 5");
  expect(card().textContent).not.toContain(score.fix);
  expect(screen.queryByRole("button", { name: "Show the answer" })).toBeNull();

  fetchMock.mockResolvedValueOnce(reply("More", undefined, null));
  await send("Tell me more");
  expect(sent()[0].guide).toBeUndefined();
  expect(card().closest("li")?.textContent).toContain("More");
  expect(card().textContent).toContain("5 out of 5");
});

test("without a score, an older chat has no card", () => {
  const parts = [{ type: "text" as const, text: "Old feedback" }];
  renderChat({ messages: [{ id: "a1", role: "assistant", parts }] });
  expect(screen.queryByRole("region", { name: "Score" })).toBeNull();
});
