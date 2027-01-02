import { Ratings } from "@/components/ratings";
import type { Score } from "@/lib/schemas/score";

/** The result of the old way, for the example on the home page. */
export function ScoreResult({ score }: { score: Score }) {
  return (
    <dl className="mt-3 grid gap-4 sm:grid-cols-2">
      <Ratings correctness={score.correctness} clarity={score.clarity} />
      <div className="sm:col-span-2">
        <dt className="text-sm font-medium text-slate-600">One thing to fix</dt>
        <dd className="mt-1 leading-relaxed wrap-anywhere">{score.fix}</dd>
      </div>
    </dl>
  );
}
