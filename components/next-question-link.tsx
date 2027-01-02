import Link from "next/link";
import type { Question } from "@/lib/schemas/question";

export function NextQuestionLink({
  question,
}: {
  question: Pick<Question, "id" | "topic">;
}) {
  return (
    <Link
      href={`/practice/${question.topic}?question=${encodeURIComponent(question.id)}`}
      className="shrink-0 rounded-full border border-slate-300 bg-white px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-100 sm:px-4"
    >
      Next
      {/* On phones, the topic bar has no space for the full text. */}
      <span className="sr-only sm:not-sr-only"> question</span>
    </Link>
  );
}
