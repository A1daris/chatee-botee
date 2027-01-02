import type { EvalCase } from "@/evals/cases";
import type { TalkCase } from "@/evals/talk-cases";
import type { Talk } from "@/lib/ai/judge";
import { continueTalk, startTalk } from "@/lib/guide";
import type { Guide, MessageJudgment } from "@/lib/schemas/guide";
import { rateCorrectness } from "@/lib/score";

const CLARITY_BEFORE = 3;

export interface JudgmentResult {
  questionId: string;
  group: string;
  message: string;
  judgment: MessageJudgment;
  /** The guide after the message. */
  guide: Guide;
  /** What a person wouldn't accept. Empty if the judgment is right. */
  problems: string[];
}

export function toTalk({
  answer,
  reply,
  message,
  mistakes,
}: TalkCase): Required<Talk> {
  return {
    messages: [
      { role: "user", text: answer },
      { role: "assistant", text: reply },
      { role: "user", text: message },
    ],
    mistakes: mistakes ?? [],
  };
}

/** Checks the judgment of a first answer by its correctness. */
export function checkAnswer(
  { questionId, kind, answer, correctness: [min, max] }: EvalCase,
  judgment: MessageJudgment,
  pointCount: number,
): JudgmentResult {
  const { guide } = startTalk(judgment, pointCount);
  const isRight = guide.correctness >= min && guide.correctness <= max;
  return {
    questionId,
    group: `first answer, ${kind}`,
    message: answer,
    judgment,
    guide,
    problems: isRight
      ? []
      : [`correctness ${guide.correctness}, not ${min} to ${max}`],
  };
}

/** Checks a later message by what it changes in the guide. */
export function checkMessage(
  talkCase: TalkCase,
  judgment: MessageJudgment,
  pointCount: number,
): JudgmentResult {
  const before = createGuide(talkCase, pointCount);
  const { guide } = continueTalk(before, judgment, pointCount);
  const { kind, covers = [], canCover = [], corrects = [] } = talkCase;
  const { maxClarity = 5, hasNewMistake = false } = talkCase;

  const gained = guide.covered.filter((n) => !before.covered.includes(n));
  const missing = covers.filter((n) => !gained.includes(n));
  const extra = gained.filter((n) => ![...covers, ...canCover].includes(n));
  const stillOpen = before.mistakes.filter(
    (_quote, index) => !corrects.includes(index + 1),
  );
  const lost = stillOpen.filter((quote) => !guide.mistakes.includes(quote));
  const left = before.mistakes.filter(
    (quote) => !stillOpen.includes(quote) && guide.mistakes.includes(quote),
  );
  const added = guide.mistakes.filter((q) => !before.mistakes.includes(q));

  const problems = [
    kind && kind !== judgment.kind && `kind ${judgment.kind}, not ${kind}`,
    missing.length > 0 && `point ${missing.join(", ")} doesn't count`,
    extra.length > 0 && `point ${extra.join(", ")} counts`,
    lost.length > 0 && `corrected, but it wasn't: ${lost.join("; ")}`,
    left.length > 0 && `not corrected, but it was: ${left.join("; ")}`,
    hasNewMistake && added.length === 0 && "the new mistake is missing",
    !hasNewMistake && added.length > 0 && `new mistake: ${added.join("; ")}`,
    guide.clarity > maxClarity && `clarity ${guide.clarity}`,
  ];
  return {
    questionId: talkCase.questionId,
    group: talkCase.group,
    message: talkCase.message,
    judgment,
    guide,
    problems: problems.filter((problem) => typeof problem === "string"),
  };
}

/** The guide that came with the bot's reply, at step 1. */
function createGuide(
  { covered, mistakes = [] }: TalkCase,
  pointCount: number,
): Guide {
  return {
    covered,
    explained: [],
    mistakes,
    step: 1,
    correctness: rateCorrectness(covered, pointCount, mistakes.length > 0),
    clarity: CLARITY_BEFORE,
    isFinished: false,
    isAnswerShown: false,
  };
}

/** A table for a person to read, with what the model said about each message. */
export function formatJudgments(title: string, results: JudgmentResult[]) {
  const right = results.filter(({ problems }) => problems.length === 0).length;
  const header = [
    "Question",
    "Case",
    "Message",
    "Kind",
    "Covers",
    "Mistakes",
    "Corrects",
    "Clarity",
    "Correctness after it",
    "Problems",
  ];
  const rows = results.map((result) => {
    const { judgment, guide, problems } = result;
    return [
      result.questionId,
      result.group,
      result.message,
      judgment.kind,
      judgment.coveredPoints.join(", "),
      judgment.wrongStatements.join("; "),
      judgment.correctedMistakes.join(", "),
      `${judgment.clarity}`,
      `${guide.correctness}`,
      problems.length > 0 ? `**${problems.join("; ")}**` : "",
    ];
  });
  // A line break, a pipe or a tag would break the table.
  const lines = [header, header.map(() => "---"), ...rows].map(
    (cells) =>
      `| ${cells.map((cell) => cell.replace(/[|\n<>]/g, " ")).join(" | ")} |`,
  );
  return `### ${title}: ${right} of ${results.length} judgments are right\n\n${lines.join("\n")}\n\n`;
}
