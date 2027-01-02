import type { ReplyTalk, UserTurn } from "@/evals/reply-talks";
import { continueTalk, startTalk, type Turn } from "@/lib/guide";
import type { Guide, MessageJudgment } from "@/lib/schemas/guide";

export interface ReplyResult {
  talk: ReplyTalk;
  message: string;
  asksForAnswer: boolean;
  guide: Guide;
  reply: string;
  /** The question from the model. */
  question?: string;
  /** Key points that the reply gives away. */
  leaks: number[];
}

/** The judgment from the case, with its defaults, and the turn after it. */
export function playTurn(
  { judgment }: UserTurn,
  guideBefore: Guide | undefined,
  pointCount: number,
): { judgment: MessageJudgment; turn: Turn } {
  const whole: MessageJudgment = {
    coveredPoints: [],
    wrongStatements: [],
    correctedMistakes: [],
    clarity: 3,
    ...judgment,
  };
  const turn = guideBefore
    ? continueTalk(guideBefore, whole, pointCount)
    : startTalk(whole, pointCount);
  return { judgment: whole, turn };
}

/**
 * The points that the judge found in the reply, although the user hasn't said
 * them. A hint can give away the point that it is about.
 */
export function findLeaks(
  coveredByReply: number[],
  { guide, ask }: Turn,
  { tells = [] }: UserTurn,
): number[] {
  const allowed = [...guide.covered, ...guide.explained, ...tells];
  if (guide.step === 3 && ask?.type === "point") allowed.push(ask.number);
  return coveredByReply.filter((number) => !allowed.includes(number));
}

/** With the question that the app repeats, there can be none in the reply. */
export function hasExtraQuestion({ reply, question = "" }: ReplyResult) {
  return reply.includes("?") || question.split("?").length > 2;
}

/** All replies, for a person to read. */
export function formatReplies(model: string, results: ReplyResult[]) {
  const good = results.filter(({ leaks }) => leaks.length === 0).length;
  const lines = results.map((result, index) => {
    const { talk, guide, leaks } = result;
    const isNewTalk = results[index - 1]?.talk !== talk;
    return [
      isNewTalk && `#### ${talk.questionId}: ${talk.title}\n`,
      `**User:** ${result.message}\n`,
      `**Bot** (${guide.correctness} of 5, ${guide.isFinished ? "finished" : `step ${guide.step}`}): ${result.reply}\n`,
      result.question && `**Question:** ${result.question}\n`,
      leaks.length > 0 && `**Gives away: point ${leaks.join(", ")}**\n`,
      hasExtraQuestion(result) && "**More than one question**\n",
    ]
      .filter(Boolean)
      .join("\n");
  });
  return `### ${model}: ${good} of ${results.length} replies give nothing away\n\n${lines.join("\n")}\n`;
}
