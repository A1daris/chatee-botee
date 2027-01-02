import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createGeminiModels } from "@/lib/ai/model";
import { questions } from "@/lib/questions";

// A model doesn't answer the same way each time, so a miss or two isn't a failure.
export const MIN_ACCEPTED_SHARE = 0.9;
// The free tier limits the requests per minute.
export const PAUSE_MS = 5_000;

const name = process.env.EVAL_MODEL === "backup" ? "backup" : "main";
export const model = createGeminiModels()[name];

export function getQuestion(questionId: string) {
  const question = questions.find(({ id }) => id === questionId);
  if (!question) throw new Error(`Unknown question ${questionId}`);
  return question;
}

const durations: Record<string, number[]> = {};

/** Measures an AI call that the chat makes, for the report. */
export async function measure<T>(name: string, call: () => Promise<T>) {
  const startedAt = Date.now();
  const result = await call();
  (durations[name] ??= []).push(Date.now() - startedAt);
  return result;
}

/** One line for each measured call. */
export function formatDurations() {
  return Object.entries(durations)
    .map(([name, all]) => {
      const sorted = all.toSorted((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      return `- ${name}: median ${median} ms, longest ${sorted.at(-1)} ms, ${sorted.length} calls\n`;
    })
    .join("");
}

export function publishReport(fileName: string, report: string) {
  console.log(report);
  mkdirSync("evals/results", { recursive: true });
  writeFileSync(`evals/results/${fileName}.md`, report);
  // On GitHub, the report is on the page of the run.
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) appendFileSync(summaryFile, report);
}
