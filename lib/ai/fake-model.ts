import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type { Judgment, Score } from "@/lib/schemas/score";

export const FAKE_FEEDBACK =
  "The main idea is correct. An example is missing. A stronger answer explains the rule first and then shows it in a short piece of code.";

export const FAKE_JUDGMENT: Judgment = {
  coveredPoints: [1, 2, 3],
  wrongStatements: [],
  clarity: 3,
  fix: "Add a short example.",
};

/** The score for a question with 5 key points, such as the first one. */
export const FAKE_SCORE: Score = {
  correctness: 4,
  clarity: FAKE_JUDGMENT.clarity,
  fix: FAKE_JUDGMENT.fix,
};

// Slow enough to see the text arrive and to press Stop.
const WORD_DELAY_MS = 50;

const finishReason = { unified: "stop", raw: undefined } as const;
const usage = {
  inputTokens: {
    total: 0,
    noCache: 0,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 0, text: 0, reasoning: undefined },
};

// A first answer gets the judgment and the feedback in one reply.
const FAKE_VERDICT = JSON.stringify({
  ...FAKE_JUDGMENT,
  additions: [],
  feedback: FAKE_FEEDBACK,
});

/** Always gives the same feedback and judgment, without a network request. */
export function createFakeModel() {
  return new MockLanguageModelV4({
    // The chat endpoint streams its reply.
    doStream: async ({ responseFormat }) => ({
      stream: simulateReadableStream({
        chunkDelayInMs: WORD_DELAY_MS,
        chunks: [
          { type: "text-start", id: "1" },
          ...(responseFormat?.type === "json" ? FAKE_VERDICT : FAKE_FEEDBACK)
            .split(/(?<= )/)
            .map((delta) => ({
              type: "text-delta" as const,
              id: "1",
              delta,
            })),
          { type: "text-end", id: "1" },
          { type: "finish", finishReason, usage },
        ],
      }),
    }),
    // The score endpoint asks for the whole reply at once.
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(FAKE_JUDGMENT) }],
      finishReason,
      usage,
      warnings: [],
    }),
  });
}
