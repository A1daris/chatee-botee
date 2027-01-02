import {
  MAX_MISTAKE_LENGTH,
  MAX_MISTAKES,
  type Guide,
  type MessageJudgment,
} from "@/lib/schemas/guide";
import { rateCorrectness } from "@/lib/score";

// The rules of the talk, from "Guided chat" in section 5 of docs/spec.md.

/** From this correctness on, the bot stops asking. */
export const GOOD_CORRECTNESS = 4;
const LAST_STEP = 3;

/** What the bot can ask about or explain. */
export type Target =
  { type: "mistake"; quote: string } | { type: "point"; number: number };

/** What the next reply of the bot is about. */
export interface Turn {
  guide: Guide;
  /** Set if three questions about it didn't help, so the bot explains it. */
  explain?: Target;
  /** What the bot asks about, with the help of `guide.step`. */
  ask?: Target;
}

/** What is done and what is open. The code works out the rest of a guide. */
type Progress = Pick<Guide, "covered" | "explained" | "mistakes">;

const NO_PROGRESS: Progress = { covered: [], explained: [], mistakes: [] };

/** The first message of a chat is always an answer. */
export function startTalk(
  judgment: MessageJudgment,
  /** The number of key points of the question. */
  pointCount: number,
): Turn {
  const progress = addAnswer(NO_PROGRESS, judgment, pointCount);
  return createTurn(progress, 1, judgment.clarity, pointCount);
}

/** Works out the next turn from the judgment of the user's last message. */
export function continueTalk(
  guide: Guide,
  judgment: MessageJudgment,
  pointCount: number,
): Turn {
  const { step } = guide;
  if (judgment.kind === "question" || judgment.kind === "other") {
    return createTurn(guide, step, guide.clarity, pointCount);
  }

  const isAnswer = judgment.kind === "answer";
  const progress = isAnswer ? addAnswer(guide, judgment, pointCount) : guide;
  const clarity = isAnswer ? judgment.clarity : guide.clarity;
  const isStuck =
    progress.covered.length === guide.covered.length &&
    guide.mistakes.every((quote) => progress.mistakes.includes(quote));

  const asked = findTarget(guide, pointCount);
  if (asked && isStuck && step === LAST_STEP) {
    const closed = closeTarget(progress, asked);
    return { ...createTurn(closed, 1, clarity, pointCount), explain: asked };
  }
  // The target changes when the user answers the question, and when a new mistake
  // comes before the open point.
  if (!isSameTarget(asked, findTarget(progress, pointCount))) {
    return createTurn(progress, 1, clarity, pointCount);
  }
  const nextStep = isStuck && asked ? (step === 1 ? 2 : 3) : step;
  return createTurn(progress, nextStep, clarity, pointCount);
}

/** The guide after "Show the answer". From now on, the score stays the same. */
export function finishTalk(guide: Guide, pointCount: number): Guide {
  const { step, clarity } = guide;
  return {
    ...createTurn(guide, step, clarity, pointCount).guide,
    isFinished: true,
    isAnswerShown: true,
  };
}

/** Calculates the other fields, so they never come from the browser. */
function createTurn(
  { covered, explained, mistakes }: Progress,
  step: Guide["step"],
  clarity: number,
  pointCount: number,
): Turn {
  const progress = { covered, explained, mistakes };
  const ask = findTarget(progress, pointCount);
  return {
    guide: {
      ...progress,
      step,
      correctness: getCorrectness(progress, pointCount),
      clarity,
      isFinished: ask === undefined,
      isAnswerShown: false,
    },
    ask,
  };
}

function getCorrectness({ covered, mistakes }: Progress, pointCount: number) {
  return rateCorrectness(covered, pointCount, mistakes.length > 0);
}

/** The oldest mistake, and then the first key point that is still open. */
function findTarget(
  progress: Progress,
  pointCount: number,
): Target | undefined {
  if (getCorrectness(progress, pointCount) >= GOOD_CORRECTNESS) return;
  const [quote] = progress.mistakes;
  if (quote !== undefined) return { type: "mistake", quote };
  const closed = [...progress.covered, ...progress.explained];
  for (let number = 1; number <= pointCount; number++) {
    if (!closed.includes(number)) return { type: "point", number };
  }
}

function isSameTarget(a: Target | undefined, b: Target | undefined) {
  if (a?.type === "mistake" && b?.type === "mistake") {
    return a.quote === b.quote;
  }
  if (a?.type === "point" && b?.type === "point") return a.number === b.number;
  return a === b;
}

/** An explained mistake no longer limits the score. */
function closeTarget(progress: Progress, target: Target): Progress {
  const { explained, mistakes } = progress;
  return target.type === "mistake"
    ? { ...progress, mistakes: mistakes.filter((q) => q !== target.quote) }
    : { ...progress, explained: [...explained, target.number] };
}

function addAnswer(
  before: Progress,
  { coveredPoints, wrongStatements, correctedMistakes }: MessageJudgment,
  pointCount: number,
): Progress {
  const covered = [...before.covered];
  for (const number of coveredPoints) {
    // The model can repeat a number or make one up.
    const isKnown = number <= pointCount && !covered.includes(number);
    if (isKnown && !before.explained.includes(number)) covered.push(number);
  }

  const mistakes = before.mistakes.filter(
    (_quote, index) => !correctedMistakes.includes(index + 1),
  );
  // After a 4, a new mistake doesn't count, so correctness never goes down.
  if (getCorrectness(before, pointCount) < GOOD_CORRECTNESS) {
    for (const statement of wrongStatements) {
      const quote = statement.trim().slice(0, MAX_MISTAKE_LENGTH).trim();
      const hasSpace = mistakes.length < MAX_MISTAKES;
      if (quote && hasSpace && !mistakes.includes(quote)) mistakes.push(quote);
    }
  }
  return { ...before, covered, mistakes };
}
