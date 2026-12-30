import { useId, type Ref } from "react";
import { ScoreResult } from "@/components/score-result";
import type { Score } from "@/lib/schemas/score";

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
  /** Starts a new attempt. Undefined if the question can't be answered again. */
  onTryAgain?: () => void;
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
          <ScoreResult score={state.score} />
          {previousScore && (
            <p className="mt-4 text-sm text-slate-600">
              Your last try: correctness {previousScore.correctness}, clarity{" "}
              {previousScore.clarity}.
            </p>
          )}
          {onTryAgain && (
            <button
              type="button"
              className="mt-4 rounded-full border border-slate-300 px-5 py-2 text-sm font-medium transition-colors hover:bg-slate-100 disabled:bg-slate-200 disabled:text-slate-600"
              disabled={isBusy}
              onClick={onTryAgain}
            >
              Try again
            </button>
          )}
        </>
      )}
    </section>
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
