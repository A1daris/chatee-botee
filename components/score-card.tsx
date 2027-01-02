import { useId, type FocusEventHandler, type Ref } from "react";
import { NextQuestionLink } from "@/components/next-question-link";
import { Ratings } from "@/components/ratings";
import type { Question } from "@/lib/schemas/question";
import { SHOW_ANSWER_LABEL } from "@/lib/show-answer";
import type { ScoreCardState } from "@/lib/talk";

/** The one card of a chat, under the bot's last reply. */
export function ScoreCard({
  ref,
  state: { ratings, question, isFinished, isAnswerShown },
  nextQuestion,
  isBusy,
  onShowAnswer,
  onFocus,
  onBlur,
}: {
  ref: Ref<HTMLElement>;
  state: ScoreCardState;
  nextQuestion?: Pick<Question, "id" | "topic">;
  /** True while a reply is written. */
  isBusy: boolean;
  /** Undefined if the question is no longer in the bank. */
  onShowAnswer?: () => void;
  onFocus?: FocusEventHandler;
  onBlur?: FocusEventHandler;
}) {
  const headingId = useId();
  const canShowAnswer = onShowAnswer && !isAnswerShown;
  const nextLink = isFinished && nextQuestion;
  return (
    <section
      ref={ref}
      aria-labelledby={headingId}
      // Lets the "Score" button move the focus here.
      tabIndex={-1}
      onFocus={onFocus}
      onBlur={onBlur}
      // The scroll margin keeps the card clear of the sticky topic bar.
      className="mt-4 scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <h3 id={headingId} className="font-semibold">
        Score
      </h3>
      <dl className="mt-3 grid gap-4 sm:grid-cols-2">
        <Ratings {...ratings} />
      </dl>
      {question && (
        <p className="mt-4 leading-relaxed font-medium wrap-anywhere">
          {question}
        </p>
      )}
      {(nextLink || canShowAnswer) && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          {nextLink && <NextQuestionLink question={nextLink} isMainAction />}
          {canShowAnswer && (
            <button
              type="button"
              className="rounded-full py-2 text-sm font-medium text-indigo-700 underline underline-offset-4 transition-colors hover:text-indigo-900 disabled:text-slate-600 disabled:no-underline"
              disabled={isBusy}
              onClick={onShowAnswer}
            >
              {SHOW_ANSWER_LABEL}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
