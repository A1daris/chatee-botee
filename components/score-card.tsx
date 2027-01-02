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
      // On phones: one line with the ratings and "Show the answer", and under it
      // the question or "Next question".
      className="mt-4 flex scroll-mt-20 flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-slate-200 bg-white px-4 py-2 shadow-xs sm:gap-y-4 sm:p-4"
    >
      <h3 id={headingId} className="sr-only font-semibold sm:not-sr-only">
        Score
      </h3>
      <dl className="flex items-baseline gap-3 sm:-mt-1 sm:grid sm:w-full sm:grid-cols-2 sm:gap-4">
        <Ratings {...ratings} size="short on phones" />
      </dl>
      {question && (
        <p className="order-1 w-full pb-1 leading-relaxed font-medium wrap-anywhere sm:order-none sm:pb-0">
          {question}
        </p>
      )}
      {nextLink && (
        <div className="order-1 w-full pb-1 sm:order-none sm:w-auto sm:pb-0">
          <NextQuestionLink question={nextLink} isBright isLong />
        </div>
      )}
      {canShowAnswer && (
        <button
          type="button"
          className="ml-auto rounded-full py-2 text-sm font-medium text-indigo-700 underline underline-offset-4 transition-colors hover:text-indigo-900 disabled:text-slate-600 disabled:no-underline sm:ml-0"
          disabled={isBusy}
          onClick={onShowAnswer}
        >
          {SHOW_ANSWER_LABEL}
        </button>
      )}
    </section>
  );
}
