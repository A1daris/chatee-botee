import { Profiler, type ComponentProps } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AnswerTimer } from "@/components/answer-timer";
import { PracticeChat } from "@/components/practice-chat";
import type { AnswerForm } from "@/components/answer-form";

const { onFormRender, onChatRender } = vi.hoisted(() => ({
  onFormRender: vi.fn(),
  onChatRender: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

// The form is in the same component as the messages and gets new functions each
// time, so it renders exactly when the messages do.
vi.mock("@/components/answer-form", async (importOriginal) => {
  const { AnswerForm: Form } =
    await importOriginal<typeof import("@/components/answer-form")>();
  return {
    AnswerForm: (props: ComponentProps<typeof AnswerForm>) => (
      <Profiler id="form" onRender={onFormRender}>
        <Form {...props} />
      </Profiler>
    ),
  };
});

const score = { correctness: 4, clarity: 3, fix: "Add an example." };

function useReply(chunks: object[]) {
  const body = chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("");
  vi.mocked(fetch).mockImplementation(
    async () =>
      new Response(body, { headers: { "Content-Type": "text/event-stream" } }),
  );
}

const useGoodReply = () =>
  useReply([
    { type: "start", messageId: "a1" },
    { type: "data-score", data: score },
    { type: "text-start", id: "1" },
    { type: "text-delta", id: "1", delta: "Good answer" },
    { type: "text-end", id: "1" },
    { type: "finish" },
  ]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("scrollTo", vi.fn());
  onFormRender.mockClear();
  onChatRender.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type ChatProps = Partial<ComponentProps<typeof PracticeChat>>;

function getChat(questionId: string, props: ChatProps = {}) {
  return (
    <Profiler id="chat" onRender={onChatRender}>
      {/* The page sets the key, so another question gets a new chat. */}
      <PracticeChat
        key={questionId}
        questionId={questionId}
        heading={<h1>React</h1>}
        questionInfo={<p>1 of 12</p>}
        nextLink={null}
        {...props}
      >
        <p>The question</p>
      </PracticeChat>
    </Profiler>
  );
}

const wait = (seconds: number) =>
  act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const type = (value: string) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
const queryTime = () => screen.queryByRole("timer")?.textContent;

async function send() {
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await wait(1);
}

test("the timer starts with typing, stops at Send and ignores a follow-up", async () => {
  useGoodReply();
  render(getChat("q1"));
  await wait(5);
  expect(queryTime()).toBeUndefined();

  type("M");
  expect(queryTime()).toBe("0:00");
  await wait(3);
  type("My answer");
  await wait(62);
  expect(queryTime()).toBe("1:05");
  // An empty field doesn't stop it.
  type("");
  await wait(2);
  type("My answer");

  await send();
  expect(screen.getByText("Good answer")).toBeTruthy();
  await wait(10);
  expect(queryTime()).toBe("1:07");
  type("A follow-up");
  await wait(10);
  expect(queryTime()).toBe("1:07");
});

test("Try again and another question reset the timer", async () => {
  useGoodReply();
  const { rerender } = render(getChat("q1"));
  type("My answer");
  await wait(4);
  await send();
  type("Text for later");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await wait(5);
  // The old text is still there, but the user hasn't typed yet.
  expect(queryTime()).toBeUndefined();
  type("Text for later!");
  await wait(2);
  expect(queryTime()).toBe("0:02");

  rerender(getChat("q2"));
  expect(queryTime()).toBeUndefined();
});

test.each([
  [
    "before the feedback",
    () => vi.mocked(fetch).mockRejectedValue(new TypeError("offline")),
  ],
  [
    "in the middle of the feedback",
    () =>
      useReply([
        { type: "start", messageId: "a1" },
        { type: "text-start", id: "1" },
        { type: "text-delta", id: "1", delta: "Partial" },
        { type: "error", errorText: "AI_UNAVAILABLE" },
      ]),
  ],
])(
  "after an error %s, the timer continues with typing",
  async (_when, fail) => {
    fail();
    render(getChat("q1"));
    type("My answer");
    await wait(4);
    await send();
    expect(screen.getByRole("alert")).toBeTruthy();
    // Waiting for the server and reading the error don't count.
    await wait(30);
    expect(queryTime()).toBe("0:04");
    type("My better answer");
    await wait(3);
    expect(queryTime()).toBe("0:07");
  },
);

test("a restored chat has a timer only for an answer without a reply", async () => {
  const message = (id: string, role: "user" | "assistant") => ({
    id,
    role,
    parts: [{ type: "text" as const, text: `Text ${id}` }],
  });
  const { unmount } = render(
    getChat("q1", {
      savedChat: {
        sessionId: crypto.randomUUID(),
        messages: [message("u1", "user"), message("a1", "assistant")],
      },
    }),
  );
  type("A follow-up");
  await wait(2);
  expect(queryTime()).toBeUndefined();
  unmount();

  const unanswered = { id: "u1", text: "My answer" };
  const savedChat = {
    sessionId: crypto.randomUUID(),
    messages: [],
    unanswered,
  };
  render(getChat("q1", { savedChat }));
  await wait(2);
  expect(queryTime()).toBeUndefined();
  type("My better answer");
  await wait(2);
  expect(queryTime()).toBe("0:02");
});

test("the messages don't render each second", async () => {
  vi.mocked(fetch).mockRejectedValue(new TypeError("offline"));
  render(getChat("q1"));
  type("My answer");
  await send();
  type("My better answer");
  // Now there is a message in the chat, and the timer is running.
  expect(screen.getAllByRole("listitem")).toHaveLength(1);

  onFormRender.mockClear();
  onChatRender.mockClear();
  // One by one, because React joins the updates of a single wait.
  for (let second = 0; second < 10; second++) await wait(1);
  expect(queryTime()).toBe("0:10");
  // The timer rendered inside the chat, but the messages didn't.
  expect(onChatRender.mock.calls.length).toBeGreaterThanOrEqual(10);
  expect(onFormRender).not.toHaveBeenCalled();
});

test("the timer isn't in a live region", () => {
  render(getChat("q1"));
  type("My answer");
  const timer = screen.getByRole("timer", { name: "Answer time" });
  expect(timer.closest("[aria-live], [role=status], [role=alert]")).toBeNull();
});

test("a slow clock tick doesn't lose time, and long times have hours", async () => {
  const startedAt = Date.now();
  render(<AnswerTimer time={{ elapsed: 59 * 60_000, startedAt }} />);
  expect(queryTime()).toBe("59:00");
  // As after a long time in a hidden tab, with only one tick.
  vi.setSystemTime(startedAt + 3 * 60_000 + 2000);
  await wait(1);
  expect(queryTime()).toBe("1:02:03");
});
