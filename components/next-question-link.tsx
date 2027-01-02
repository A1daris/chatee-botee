import Link from "next/link";
import type { Question } from "@/lib/schemas/question";

export function NextQuestionLink({
  question,
  isBright = false,
  isLong = false,
}: {
  question: Pick<Question, "id" | "topic">;
  /** True when the talk is finished, and this is the next thing to do. */
  isBright?: boolean;
  /** True if there is space for the full text on phones too. */
  isLong?: boolean;
}) {
  const textClass = isLong ? undefined : "sr-only sm:not-sr-only";
  return (
    <Link
      href={`/practice/${question.topic}?question=${encodeURIComponent(question.id)}`}
      className={`inline-block shrink-0 rounded-full border px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${
        isBright
          ? "border-transparent bg-indigo-600 text-white hover:bg-indigo-700"
          : "border-slate-300 bg-white hover:bg-slate-100"
      }`}
    >
      Next
      <span className={textClass}> question</span>
    </Link>
  );
}
