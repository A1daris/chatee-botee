import Link from "next/link";
import { ScoreResult } from "@/components/score-result";
import type { Question } from "@/lib/schemas/question";
import type { Score } from "@/lib/schemas/score";

export const EXAMPLE_QUESTION_ID = "js-request-race-1";

// A real answer and its real score from the live app, on December 30, 2026.
const ANSWER =
  "Each request takes a different time, so the responses can come back in a different order. I would debounce the field, so it sends fewer requests.";
const SCORE: Score = {
  correctness: 2,
  clarity: 4,
  fix: "Mention how you handle out-of-order responses using an AbortController or by tracking the latest request ID, as debouncing alone does not guarantee the correct order.",
};

/** Shows what a visitor gets for an answer, before they write one. */
export function ExampleAnswer({ question }: { question: Question }) {
  return (
    <section
      aria-labelledby="example"
      className="border-t border-slate-300 pt-8"
    >
      <h2 id="example" className="text-2xl font-semibold tracking-tight">
        How feedback looks
      </h2>
      <div className="mt-4 grid gap-x-8 gap-y-4 text-sm md:grid-cols-2">
        <div>
          <p className="leading-relaxed font-medium">{question.text}</p>
          <div className="mt-4 rounded-2xl bg-indigo-100 px-4 py-3 leading-relaxed">
            <p className="font-medium text-indigo-800">Sample answer</p>
            <p className="mt-1">{ANSWER}</p>
          </div>
        </div>
        {/* Cancels the top margin of the result, to line up with the question. */}
        <div className="md:-mt-3">
          <h3 className="sr-only">Score</h3>
          <ScoreResult score={SCORE} />
        </div>
      </div>
      <Link
        href={`/practice/${question.topic}?question=${encodeURIComponent(question.id)}`}
        className="mt-4 inline-block py-1 text-sm font-medium text-indigo-700 underline underline-offset-4 hover:text-indigo-900"
      >
        Try this question <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
