import { simulateReadableStream, type UIMessageChunk } from "ai";
import { expect, test } from "vitest";
import { readVerdict, verdictToMessage } from "@/lib/ai/verdict";

const judgment = {
  coveredPoints: [1, 2],
  wrongStatements: ["A promise is a macrotask."],
  clarity: 4,
  fix: "Correct the order of the queues.",
};
const feedback = 'You said "macrotask".\n\nIt is a microtask: \u2713.';
const additions = ["A promise callback is a microtask."];
const json = JSON.stringify({ ...judgment, additions, feedback });

async function convert(deltas: string[]) {
  const chunks: UIMessageChunk[] = [
    { type: "text-start", id: "1" },
    ...deltas.map((delta) => ({ type: "text-delta" as const, id: "1", delta })),
    { type: "text-end", id: "1" },
  ];
  const stream = simulateReadableStream({
    chunks,
    initialDelayInMs: null,
    chunkDelayInMs: null,
  }).pipeThrough(verdictToMessage(5));
  const received: UIMessageChunk[] = [];
  await stream.pipeTo(
    new WritableStream({ write: (chunk) => void received.push(chunk) }),
  );
  return received;
}

function getText(chunks: UIMessageChunk[]) {
  return chunks
    .map((chunk) => (chunk.type === "text-delta" ? chunk.delta : ""))
    .join("");
}

test.each([
  ["one character at a time", [...json]],
  ["all at once", [json]],
])("the user gets the score, then only the feedback: %s", async (_, deltas) => {
  const chunks = await convert(deltas);
  expect(getText(chunks)).toBe(feedback);
  const scores = chunks.filter(({ type }) => type === "data-score");
  expect(scores).toEqual([
    {
      type: "data-score",
      data: { correctness: 3, clarity: 4, fix: judgment.fix },
    },
  ]);
  const types = chunks.map(({ type }) => type);
  expect(types.indexOf("data-score")).toBeLessThan(types.indexOf("text-delta"));
});

test("a judgment that doesn't match the schema gives no score", async () => {
  const chunks = await convert([
    JSON.stringify({ ...judgment, clarity: 6, feedback }),
  ]);
  expect(getText(chunks)).toBe(feedback);
  expect(chunks.map(({ type }) => type)).not.toContain("data-score");
});

test("an unfinished fix is not a judgment yet", async () => {
  const unfinished = json.slice(0, json.indexOf(" the queues"));
  expect(await readVerdict(unfinished)).toEqual({
    judgment: undefined,
    feedback: "",
  });
});

test("text that isn't JSON never reaches the user", async () => {
  expect(getText(await convert(["Sorry, ", "I can't."]))).toBe("");
});
