import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { ProgressList } from "@/components/progress-list";

test("each topic shows its average and the number of scored sessions", () => {
  render(
    <ProgressList
      progress={[
        { topic: "react", average: 3, scoredSessions: 2 },
        { topic: "browser", average: 2.4, scoredSessions: 1 },
      ]}
    />,
  );

  const items = screen.getAllByRole("listitem");
  expect(items.map((item) => item.textContent)).toEqual([
    "Browser2.4 of 51 scored session",
    "React3.0 of 52 scored sessions",
    "JavaScriptNo scores yet",
    "TypeScriptNo scores yet",
    "ArchitectureNo scores yet",
  ]);
});

test("the bar shows the average as a part of 5", () => {
  render(
    <ProgressList
      progress={[{ topic: "react", average: 3, scoredSessions: 2 }]}
    />,
  );

  // The bar is hidden from screen readers, so it has no role to search for.
  const widths = screen
    .getAllByRole("listitem")
    .map((item) => item.querySelector<HTMLElement>("[style]")?.style.width);
  // A topic without a score has no bar.
  expect(widths).toEqual(["60%", undefined, undefined, undefined, undefined]);
});
