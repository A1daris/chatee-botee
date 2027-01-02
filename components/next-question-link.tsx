import Link from "next/link";
import type { Question } from "@/lib/schemas/question";

export function NextQuestionLink({
  question,
  isMainAction = false,
}: {
  question: Pick<Question, "id" | "topic">;
  /** True on the card of a finished talk. There it is bright. */
  isMainAction?: boolean;
}) {
  const textClass = isMainAction ? undefined : "sr-only sm:not-sr-only";
  return (
    <Link
      href={`/practice/${question.topic}?question=${encodeURIComponent(question.id)}`}
      className={`shrink-0 rounded-full border text-sm font-medium transition-colors ${
        isMainAction
          ? "border-transparent bg-indigo-600 px-5 py-2 text-white hover:bg-indigo-700"
          : "border-slate-300 bg-white px-3 py-2 hover:bg-slate-100 sm:px-4"
      }`}
    >
      Next
      {/* On phones, the topic bar has no space for the full text. */}
      <span className={textClass}> question</span>
    </Link>
  );
}
