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
