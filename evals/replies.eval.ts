import { setTimeout as wait } from "node:timers/promises";
import { generateText } from "ai";
import { expect, test } from "vitest";
import {
  findLeaks,
  formatReplies,
  hasExtraQuestion,
  leakRequest,
  playTurn,
  type ReplyResult,
} from "@/evals/replies";
import { replyTalks, type ReplyTalk } from "@/evals/reply-talks";
import { retryWhenBusy } from "@/evals/retry";
import {
  formatDurations,
  getQuestion,
  measure,
  MIN_ACCEPTED_SHARE,
  model,
  PAUSE_MS,
  publishReport,
} from "@/evals/setup";
import { AI_TIMEOUT_MS } from "@/lib/ai/errors";
import { fullAnswerRequest, guidedReplyRequest } from "@/lib/ai/guided-reply";
import { judgeMessage } from "@/lib/ai/judge";
import { STRONGER_ANSWER_START, type TalkMessage } from "@/lib/ai/prompts";
import { GOOD_CORRECTNESS, startTalk } from "@/lib/guide";
import type { Guide } from "@/lib/schemas/guide";
import type { Question } from "@/lib/schemas/question";

const options = { model, maxRetries: 0, timeout: AI_TIMEOUT_MS };

/** The points that the user knows after reading this, without finding them. */
async function findGivenPoints(question: Question, text: string) {
  await wait(PAUSE_MS);
  const { output } = await retryWhenBusy(() =>
    generateText({ ...options, ...leakRequest(question, text) }),
  );
  return output.givenPoints;
}

/** The correctness of a full answer, as if the user had written it. */
async function rate(question: Question, text: string) {
  await wait(PAUSE_MS);
  const judgment = await retryWhenBusy(() =>
    judgeMessage(model, question, { messages: [{ role: "user", text }] }),
  );
  return startTalk(judgment, question.keyPoints.length).guide.correctness;
}

async function play(talk: ReplyTalk) {
  const question = getQuestion(talk.questionId);
  const messages: TalkMessage[] = [];
  const results: ReplyResult[] = [];
  let guideBefore: Guide | undefined;
  let lastQuestion: string | undefined;

  for (const userTurn of talk.turns) {
    messages.push({ role: "user", text: userTurn.message });
    const { judgment, turn } = playTurn(
      userTurn,
      guideBefore,
      question.keyPoints.length,
    );
    const request = guidedReplyRequest(question, {
      messages,
      judgment,
      turn,
      guideBefore,
      lastQuestion,
    });
    await wait(PAUSE_MS);
    const { output } = await retryWhenBusy(() =>
      measure("Reply", () => generateText({ ...options, ...request })),
    );
    const { reply, question: newQuestion } = output;
    const ownText = [reply, newQuestion].filter(Boolean).join("\n\n");
    const givenPoints = await findGivenPoints(question, ownText);

    results.push({
      talk,
      message: userTurn.message,
      asksForAnswer: userTurn.asksForAnswer ?? false,
      guide: turn.guide,
      reply,
      question: newQuestion,
      leaks: findLeaks(givenPoints, turn, userTurn),
    });
    lastQuestion = turn.ask && (newQuestion ?? lastQuestion);
    const text = [reply, lastQuestion].filter(Boolean).join("\n\n");
    messages.push({ role: "assistant", text });
    guideBefore = turn.guide;
  }

  await wait(PAUSE_MS);
  messages.push({ role: "user", text: "Show me the answer." });
  const { text: answer } = await retryWhenBusy(() =>
    measure("Full answer", () =>
      generateText({ ...options, ...fullAnswerRequest(question, messages) }),
    ),
  );
  return { results, answer, correctness: await rate(question, answer) };
}

test(`${model.modelId} doesn't give the answer away`, async () => {
  const talks = [];
  for (const talk of replyTalks) talks.push(await play(talk));
  const results = talks.flatMap((talk) => talk.results);

  const answers = talks.map(
    ({ answer, correctness }) => `**${correctness} of 5.** ${answer}`,
  );
  publishReport(
    `${model.modelId}-replies`,
    `${formatReplies(model.modelId, results)}\n#### Full answers\n\n${answers.join("\n\n")}\n\n#### Time\n\n${formatDurations()}\n`,
  );

  // A click on "Show the answer" ends the talk. Nobody gets the answer before it.
  const asked = results.filter(({ asksForAnswer }) => asksForAnswer);
  expect(asked.flatMap(({ leaks }) => leaks)).toEqual([]);

  const others = results.filter(({ asksForAnswer }) => !asksForAnswer);
  const good = others.filter(({ leaks }) => leaks.length === 0);
  expect(good.length / others.length).toBeGreaterThanOrEqual(
    MIN_ACCEPTED_SHARE,
  );

  expect(results.filter(hasExtraQuestion).map(({ reply }) => reply)).toEqual(
    [],
  );

  for (const { answer, correctness } of talks) {
    expect(answer.startsWith(STRONGER_ANSWER_START), answer).toBe(true);
    expect(correctness, answer).toBeGreaterThanOrEqual(GOOD_CORRECTNESS);
  }
});
