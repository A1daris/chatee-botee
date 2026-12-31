import type { LevelChoice } from "@/lib/level-store";
import type { Question } from "@/lib/schemas/question";

/** All that the browser gets about the other questions of a topic. */
export type QuestionSummary = Pick<Question, "id" | "level">;

/**
 * The next question of the level, in the order of the bank. It starts again
 * after the last one. Undefined if there is no other question of the level.
 */
export function findNextQuestion(
  questions: QuestionSummary[],
  /** Not in the list if the question left the bank. */
  currentId: string,
  level: LevelChoice,
): QuestionSummary | undefined {
  const index = questions.findIndex(({ id }) => id === currentId);
  const others = [
    ...questions.slice(index + 1),
    ...questions.slice(0, Math.max(index, 0)),
  ];
  return others.find((q) => level === "all" || q.level === level);
}
