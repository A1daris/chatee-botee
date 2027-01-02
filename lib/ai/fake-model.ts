import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { FULL_ANSWER_TASK } from "@/lib/ai/guided-reply";
import type { MessageJudgment } from "@/lib/schemas/guide";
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

// As long as the feedback, so a test can press Stop.
export const FAKE_REPLY =
  "Good, that is one more point. You said it clearly and in your own words, so there is not much more to add here.";
export const FAKE_ANSWER =
  "You could say: The rule comes first, and then a short example shows it.";

/** The question after this number of replies. */
export const getFakeQuestion = (replyCount: number) =>
  `What comes next in part ${replyCount + 1}?`;

type CallOptions = Parameters<MockLanguageModelV4["doStream"]>[0];

/** True if the model has to fill in this field. */
function asksFor({ responseFormat }: CallOptions, field: string) {
  return (
    responseFormat?.type === "json" &&
    field in (responseFormat.schema?.properties ?? {})
  );
}

function getPrompt({ prompt }: CallOptions) {
  return prompt
    .flatMap(({ role, content }) => (role === "user" ? content : []))
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("\n");
}

/**
 * Judges a message of a talk. Each answer covers the next key point, so a test
 * can play a whole talk.
 */
function judgeMessage(prompt: string): MessageJudgment {
  const message = /<message>\n(.*)\n<\/message>/s.exec(prompt)?.[1] ?? "";
  const earlier = [...prompt.matchAll(/^User: (.*)$/gm)].map(
    ([, text]) => text,
  );
  const answers = earlier.filter((text) => getKind(text ?? "") === "answer");
  const kind = getKind(message);
  return {
    kind,
    coveredPoints: kind === "answer" ? [answers.length + 1] : [],
    wrongStatements: [],
    correctedMistakes: [],
    clarity: 3,
  };
}

function getKind(message: string): MessageJudgment["kind"] {
  if (message.trim().endsWith("?")) return "question";
  return message.startsWith("I don't know") ? "stuck" : "answer";
}

function getStreamedText(options: CallOptions) {
  // A first answer in the old way.
  if (asksFor(options, "feedback")) return FAKE_VERDICT;
  const prompt = getPrompt(options);
  if (asksFor(options, "reply")) {
    const replyCount = prompt.match(/^Interviewer \(you\): /gm)?.length ?? 0;
    return JSON.stringify(
      asksFor(options, "question")
        ? {
            avoid: [],
            reply: FAKE_REPLY,
            question: getFakeQuestion(replyCount),
          }
        : { reply: FAKE_REPLY },
    );
  }
  return prompt.includes(FULL_ANSWER_TASK) ? FAKE_ANSWER : FAKE_FEEDBACK;
}

/** Always gives the same replies, without a network request. */
export function createFakeModel() {
  return new MockLanguageModelV4({
    // The chat endpoint streams its reply.
    doStream: async (options) => ({
      stream: simulateReadableStream({
        chunkDelayInMs: WORD_DELAY_MS,
        chunks: [
          { type: "text-start", id: "1" },
          ...getStreamedText(options)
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
    // A judgment is there at once.
    doGenerate: async (options) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(
            asksFor(options, "kind")
              ? judgeMessage(getPrompt(options))
              : FAKE_JUDGMENT,
          ),
        },
      ],
      finishReason,
      usage,
      warnings: [],
    }),
  });
}
