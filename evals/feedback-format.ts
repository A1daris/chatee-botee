import { STRONGER_ANSWER_START } from "@/lib/ai/prompts";

// Titles that the model copied from an older prompt.
const PROMPT_TITLES =
  /^(what is (correct|wrong|missing)|a stronger answer in 2 or 3 sentences)/i;
const LIST_OR_HEADING = /^(#|\*|\d+\.\s)/;

/** Finds paragraphs that look like a template and not like an interviewer. */
export function findTitles(feedback: string) {
  return feedback
    .split("\n")
    .map((line) => line.trim())
    .filter(
      (line) =>
        PROMPT_TITLES.test(line) ||
        LIST_OR_HEADING.test(line) ||
        (line.endsWith(":") && line !== STRONGER_ANSWER_START),
    );
}
