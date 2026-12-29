import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { ScoreCard } from "@/components/score-card";

test("the score card shows the thing to fix", () => {
  const fix = "Name the microtask queue.";
  render(
    <ScoreCard
      ref={createRef()}
      state={{ status: "done", score: { correctness: 4, clarity: 3, fix } }}
      onRetry={() => {}}
    />,
  );

  const card = screen.getByRole("region", { name: "Score" });
  expect(card.textContent).toContain(fix);
});
