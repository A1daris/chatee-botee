import type { Question } from "@/lib/schemas/question";

/**
 * The next question, in the order of the bank. It starts again after the last
 * one. Undefined if there is no other question.
 */
export function findNextQuestion(
  /** All questions of the topic. */
  questions: Question[],
  /** Not in the list if the question left the bank. */
  currentId: string,
): Question | undefined {
  const index = questions.findIndex(({ id }) => id === currentId);
  const next = questions[index + 1] ?? questions[0];
  return next?.id === currentId ? undefined : next;
}
