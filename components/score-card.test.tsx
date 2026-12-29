import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ScoreCard, type ScoreState } from "@/components/score-card";

function renderCard(state: ScoreState) {
  const onRetry = vi.fn();
  render(<ScoreCard ref={createRef()} state={state} onRetry={onRetry} />);
  const card = screen.getByRole("region", { name: "Score" });
  return { card, onRetry };
}

function queryRetry() {
  return screen.queryByRole("button", { name: "Retry" });
}

test("shows both ratings and the thing to fix", () => {
  const fix = "Name the microtask queue.";
  const { card } = renderCard({
    status: "done",
    score: { correctness: 4, clarity: 3, fix },
  });

  expect(card.textContent).toContain("Correctness4 out of 5");
  expect(card.textContent).toContain("Clarity3 out of 5");
  expect(card.textContent).toContain(fix);
  expect(queryRetry()).toBeNull();
});

test("shows only the loading text while the score is loading", () => {
  const { card } = renderCard({ status: "loading" });

  expect(card.textContent).toContain("Scoring your answer…");
  expect(card.textContent).not.toContain("out of");
  expect(queryRetry()).toBeNull();
});

test("shows the error, and Retry asks for the score again", () => {
  const message = "The score didn't come through. Try again.";
  const { card, onRetry } = renderCard({
    status: "error",
    message,
    canRetry: true,
  });

  expect(card.textContent).toContain(message);
  expect(onRetry).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(onRetry).toHaveBeenCalledOnce();
});

test("shows the error without Retry when a retry can't work", () => {
  const message = "You reached today's limit. Come back tomorrow.";
  const { card } = renderCard({ status: "error", message, canRetry: false });

  expect(card.textContent).toContain(message);
  expect(queryRetry()).toBeNull();
});
