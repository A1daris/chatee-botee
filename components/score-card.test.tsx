import { createRef, type ComponentProps } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ScoreCard } from "@/components/score-card";
import type { ScoreCardState } from "@/lib/talk";

const open: ScoreCardState = {
  ratings: { correctness: 2, clarity: 3 },
  question: "And then?",
  isFinished: false,
  isAnswerShown: false,
};
const nextQuestion = { id: "react-effects-1", topic: "react" } as const;

function renderCard(
  state: Partial<ScoreCardState> = {},
  props: Partial<ComponentProps<typeof ScoreCard>> = {},
) {
  const onShowAnswer = vi.fn();
  render(
    <ScoreCard
      ref={createRef()}
      state={{ ...open, ...state }}
      nextQuestion={nextQuestion}
      isBusy={false}
      onShowAnswer={onShowAnswer}
      {...props}
    />,
  );
  return { card: screen.getByRole("region", { name: "Score" }), onShowAnswer };
}

const queryShowAnswer = () =>
  screen.queryByRole("button", { name: "Show the answer" });
const queryNext = () =>
  screen.queryByRole("link", { name: /^Next ?question$/ });

test("an open talk has the ratings, the question and Show the answer", () => {
  const { card, onShowAnswer } = renderCard();
  const ratings = [...card.querySelectorAll("dl > div")].map((rating) =>
    // The short form for phones, which screen readers skip.
    rating.textContent.replace(/\d\/5/, ""),
  );
  expect(ratings).toEqual(["Correctness2 out of 5", "Clarity3 out of 5"]);
  expect(card.textContent).toContain("And then?");
  expect(queryNext()).toBeNull();
  fireEvent.click(queryShowAnswer()!);
  expect(onShowAnswer).toHaveBeenCalledOnce();
});

test("Show the answer waits while a reply is written", () => {
  const { onShowAnswer } = renderCard({}, { isBusy: true });
  fireEvent.click(queryShowAnswer()!);
  expect(onShowAnswer).not.toHaveBeenCalled();
});

test("a finished talk has Next question in place of the question", () => {
  renderCard({ question: undefined, isFinished: true });
  expect(queryNext()?.getAttribute("href")).toBe(
    "/practice/react?question=react-effects-1",
  );
  expect(queryShowAnswer()).not.toBeNull();
});

test("without Show the answer: it is shown, or the question left the bank", () => {
  renderCard({ isFinished: true, isAnswerShown: true });
  expect(queryShowAnswer()).toBeNull();
  expect(queryNext()).not.toBeNull();
});

test("a question that left the bank has no Show the answer", () => {
  renderCard({}, { onShowAnswer: undefined });
  expect(queryShowAnswer()).toBeNull();
});
