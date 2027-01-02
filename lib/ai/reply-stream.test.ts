import { simulateReadableStream, type UIMessageChunk } from "ai";
import { expect, test } from "vitest";
import {
  readGuidedReply,
  readPlainReply,
  replyToMessage,
  type ReplyReader,
} from "@/lib/ai/reply-stream";
import type { Guide } from "@/lib/schemas/guide";

const guide: Guide = {
  covered: [1],
  explained: [],
  mistakes: [],
  step: 1,
  correctness: 2,
  clarity: 3,
  isFinished: false,
  isAnswerShown: false,
};
const json = JSON.stringify({
  avoid: ["the secret word"],
  reply: 'Good, "that" counts.',
  question: "What comes next?",
});

/** Sends the text in parts. Without an end, the reply has broken off. */
async function convert(
  deltas: string[],
  read: ReplyReader,
  { hasEnd = true, hasGuide = true } = {},
) {
  const chunks: UIMessageChunk[] = [
    { type: "start" },
    { type: "text-start", id: "1" },
    ...deltas.map((delta) => ({ type: "text-delta" as const, id: "1", delta })),
    ...(hasEnd ? [{ type: "text-end" as const, id: "1" }] : []),
    { type: "finish" },
  ];
  const received: UIMessageChunk[] = [];
  await simulateReadableStream({
    chunks,
    initialDelayInMs: null,
    chunkDelayInMs: null,
  })
    .pipeThrough(replyToMessage(read, hasGuide ? guide : undefined))
    .pipeTo(new WritableStream({ write: (c) => void received.push(c) }));
  const texts: Record<string, string> = {};
  for (const chunk of received) {
    if (chunk.type !== "text-delta") continue;
    texts[chunk.id] = (texts[chunk.id] ?? "") + chunk.delta;
  }
  return { received, texts: Object.values(texts) };
}

test.each([
  ["one character at a time", [...json]],
  ["all at once", [json]],
])(
  "the browser gets the guide, the reply and then the question: %s",
  async (_, deltas) => {
    const { received, texts } = await convert(deltas, readGuidedReply());
    expect(texts).toEqual(['Good, "that" counts.', "What comes next?"]);
    expect(received.slice(0, 3)).toEqual([
      { type: "start" },
      { type: "data-guide", data: guide },
      { type: "text-start", id: "1" },
    ]);
    // The words to avoid would give the answer away.
    expect(JSON.stringify(received)).not.toContain("secret");
  },
);

test("the guide waits for the first text", async () => {
  const start = json.slice(0, json.indexOf("Good"));
  const { received } = await convert([start], readGuidedReply(), {
    hasEnd: false,
  });
  expect(received).toEqual([{ type: "start" }, { type: "finish" }]);
});

test("a question that isn't complete isn't sent", async () => {
  const part = json.slice(0, json.indexOf("next"));
  const stopped = await convert([part], readGuidedReply(), { hasEnd: false });
  expect(stopped.texts).toEqual(['Good, "that" counts.']);
  // The reply reached its length limit.
  const cut = await convert([part], readGuidedReply());
  expect(cut.texts).toEqual(['Good, "that" counts.']);
});

test("the last question is asked again, and a finished talk has none", async () => {
  const reply = JSON.stringify({ reply: "It is a request." });
  const kept = await convert([reply], readGuidedReply("And then?"));
  expect(kept.texts).toEqual(["It is a request.", "And then?"]);
  const finished = await convert([reply], readGuidedReply());
  expect(finished.texts).toEqual(["It is a request."]);
});

test("a plain reply stays as it is, also without a guide", async () => {
  const { received, texts } = await convert(
    ["You could ", "say: this"],
    readPlainReply,
    { hasGuide: false },
  );
  expect(texts).toEqual(["You could say: this"]);
  expect(received.map(({ type }) => type)).not.toContain("data-guide");
});
