"use client";

import Link from "next/link";
import { useLevelStore } from "@/lib/level-store";
import { findNextQuestion, type QuestionSummary } from "@/lib/next-question";
import type { Topic } from "@/lib/schemas/question";

export function NextQuestionLink({
  topic,
  questions,
  currentId,
}: {
  topic: Topic;
  /** All questions of the topic. */
  questions: QuestionSummary[];
  currentId: string;
}) {
  const level = useLevelStore((state) => state.level);
  const next = findNextQuestion(questions, currentId, level);
  if (!next) return null;
  return (
    <Link
      href={`/practice/${topic}?question=${encodeURIComponent(next.id)}`}
      className="shrink-0 rounded-full border border-slate-300 bg-white px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-100 sm:px-4"
    >
      Next
      {/* On phones, the topic bar has no space for the full text. */}
      <span className="sr-only sm:not-sr-only"> question</span>
    </Link>
  );
}
