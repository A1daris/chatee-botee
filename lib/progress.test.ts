import { expect, test } from "vitest";
import { isWeakTopic, listTopics } from "@/lib/progress";

const names = (progress: Parameters<typeof listTopics>[0]) =>
  listTopics(progress).map(({ topic }) => topic);

test("the lowest average comes first, and topics without a score last", () => {
  const javascript = {
    topic: "javascript",
    average: 3.8,
    scoredSessions: 2,
  } as const;
  const react = { topic: "react", average: 3, scoredSessions: 2 } as const;
  const browser = { topic: "browser", average: 2, scoredSessions: 1 } as const;

  // The example from the spec.
  expect(listTopics([javascript, react, browser])).toEqual([
    { topic: "browser", progress: browser },
    { topic: "react", progress: react },
    { topic: "javascript", progress: javascript },
    { topic: "typescript", progress: undefined },
    { topic: "architecture", progress: undefined },
  ]);
});

test("equal topics are in the order of the home page", () => {
  expect(
    names([
      { topic: "browser", average: 5, scoredSessions: 1 },
      { topic: "typescript", average: 5, scoredSessions: 3 },
    ]),
  ).toEqual(["typescript", "browser", "javascript", "react", "architecture"]);
});

test.each([
  ["just under the limit", 3.4, 2, true],
  ["at the limit", 3.5, 2, false],
  ["just over the limit", 3.6, 2, false],
  ["too few sessions", 1, 1, false],
  ["many sessions", 3.4, 60, true],
])("weak topic: %s", (_name, average, scoredSessions, expected) => {
  expect(isWeakTopic({ average, scoredSessions })).toBe(expected);
});
