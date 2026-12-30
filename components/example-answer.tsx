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
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <h2 id="example" className="text-sm font-medium text-indigo-700">
        Example
      </h2>
      <p className="mt-1 leading-relaxed font-medium">{question.text}</p>
      <div className="mt-4 ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-indigo-600 px-4 py-3 text-sm leading-relaxed text-white">
        <p className="sr-only">Answer</p>
        <p>{ANSWER}</p>
      </div>
      <div className="mt-4 border-t border-slate-200 pt-1 text-sm">
        <h3 className="sr-only">Score</h3>
        <ScoreResult score={SCORE} />
      </div>
      <Link
        href={`/practice/${question.topic}?question=${encodeURIComponent(question.id)}`}
        className="mt-5 inline-block rounded-full bg-indigo-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
      >
        Answer it better
      </Link>
    </section>
  );
}
