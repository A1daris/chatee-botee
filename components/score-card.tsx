import { useId, type Ref } from "react";
import { MAX_RATING, type Score } from "@/lib/schemas/score";

export type ScoreState =
  | { status: "loading" }
  | { status: "error"; message: string; canRetry: boolean }
  | { status: "done"; score: Score };

export function ScoreCard({
  ref,
  state,
  previousScore,
  isBusy,
  onRetry,
  onTryAgain,
}: {
  ref: Ref<HTMLElement>;
  state: ScoreState;
  /** The score of the previous attempt at the same question. */
  previousScore?: Score;
  /** True while a reply is written, so a new attempt has to wait. */
  isBusy: boolean;
  /** Asks for the same score again after an error. */
  onRetry: () => void;
  /** Starts a new attempt at the question. */
  onTryAgain: () => void;
}) {
  const headingId = useId();
  return (
    <section
      ref={ref}
      aria-labelledby={headingId}
      // Lets the "Score" and "Retry" buttons move the focus here.
      tabIndex={-1}
      // The scroll margin keeps the card clear of the sticky topic bar.
      className="mt-4 scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <h3 id={headingId} className="font-semibold">
        Score
      </h3>
      {state.status === "loading" && <Loading />}
      {state.status === "error" && (
        <>
          <p className="mt-2 text-red-800">{state.message}</p>
          {state.canRetry && (
            <button
              type="button"
              className="mt-3 rounded-full border border-slate-300 px-5 py-2 text-sm font-medium transition-colors hover:bg-slate-100"
              onClick={onRetry}
            >
              Retry
            </button>
          )}
        </>
      )}
      {state.status === "done" && (
        <>
          <Result score={state.score} />
          {previousScore && (
            <p className="mt-4 text-sm text-slate-600">
              Your last try: correctness {previousScore.correctness}, clarity{" "}
              {previousScore.clarity}.
            </p>
          )}
          <button
            type="button"
            className="mt-4 rounded-full border border-slate-300 px-5 py-2 text-sm font-medium transition-colors hover:bg-slate-100 disabled:bg-slate-200 disabled:text-slate-600"
            disabled={isBusy}
            onClick={onTryAgain}
          >
            Try again
          </button>
        </>
      )}
    </section>
  );
}

function Result({ score }: { score: Score }) {
  return (
    <dl className="mt-3 grid gap-4 sm:grid-cols-2">
      <Rating label="Correctness" value={score.correctness} />
      <Rating label="Clarity" value={score.clarity} />
      <div className="sm:col-span-2">
        <dt className="text-sm font-medium text-slate-600">One thing to fix</dt>
        <dd className="mt-1 leading-relaxed wrap-anywhere">{score.fix}</dd>
      </div>
    </dl>
  );
}

// About as tall as the result, so the page moves little when the score arrives.
function Loading() {
  return (
    <div className="mt-3 animate-pulse motion-reduce:animate-none">
      <p className="text-sm text-slate-600">Scoring your answer…</p>
      <div aria-hidden="true" className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="h-20 rounded-xl bg-slate-100 sm:col-span-2 sm:h-14" />
      </div>
    </div>
  );
}

function Rating({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd className="mt-1">
        <span className="font-semibold">{value}</span> out of {MAX_RATING}
        {/* Repeats the number above, so screen readers can skip it. */}
        <span aria-hidden="true" className="mt-2 flex gap-1">
          {Array.from({ length: MAX_RATING }, (_, index) => (
            <span
              key={index}
              className={`h-2 flex-1 rounded-full border ${
                index < value
                  ? "border-indigo-600 bg-indigo-600"
                  : "border-slate-400"
              }`}
            />
          ))}
        </span>
      </dd>
    </div>
  );
}
