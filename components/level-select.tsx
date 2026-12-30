"use client";

import { useId, useSyncExternalStore } from "react";
import {
  levelChoiceSchema,
  useLevelStore,
  type LevelChoice,
} from "@/lib/level-store";
import { findNextQuestion, type QuestionSummary } from "@/lib/next-question";

const levelNames: Record<LevelChoice, string> = {
  all: "All levels",
  middle: "Middle",
  senior: "Senior",
};

/** Changes only the next questions, not the current one. */
export function LevelSelect({
  questions,
  currentId,
}: {
  /** All questions of the topic. */
  questions: QuestionSummary[];
  currentId: string;
}) {
  const { level, setLevel } = useLevelStore();
  const isReady = useIsHydrated();
  const selectId = useId();
  // Explains why there is no link to the next question.
  const isLast =
    level !== "all" && !findNextQuestion(questions, currentId, level);
  const hasLevel = questions.some((question) => question.level === level);

  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
      <label htmlFor={selectId}>Next questions:</label>
      <select
        id={selectId}
        value={level}
        // React drops a choice from before the scripts have loaded.
        disabled={!isReady}
        // On iPhones, a font under 16 px makes the browser zoom in.
        className="rounded-lg border border-slate-400 bg-white px-2 py-1 text-base text-slate-900 disabled:text-slate-600 sm:text-sm"
        onChange={(event) =>
          setLevel(levelChoiceSchema.parse(event.target.value))
        }
      >
        {levelChoiceSchema.options.map((option) => (
          <option key={option} value={option}>
            {levelNames[option]}
          </option>
        ))}
      </select>
      <p role="status">
        {isLast &&
          `No ${hasLevel ? "other " : ""}${level} questions in this topic.`}
      </p>
    </div>
  );
}

const subscribe = () => () => {};

/** False on the server and until React handles the events of the page. */
function useIsHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
