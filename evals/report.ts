import type { EvalCase } from "@/evals/cases";
import type { Score } from "@/lib/schemas/score";

export interface EvalResult {
  evalCase: EvalCase;
  score: Score;
  wrongStatements: string[];
}

export function isAccepted({ evalCase, score }: EvalResult) {
  const [min, max] = evalCase.correctness;
  return score.correctness >= min && score.correctness <= max;
}

/** A Markdown table with the summary first, for a person to read. */
export function formatReport(model: string, results: EvalResult[]) {
  const accepted = results.filter(isAccepted).length;
  const rows = results.map((result) => {
    const { evalCase, score, wrongStatements } = result;
    const [min, max] = evalCase.correctness;
    return [
      evalCase.questionId,
      evalCase.kind,
      min === max ? `${min}` : `${min} to ${max}`,
      `${score.correctness}`,
      `${score.clarity}`,
      isAccepted(result) ? "yes" : "**no**",
      // A line break or a pipe would break the table.
      wrongStatements.join("; ").replace(/[|\n]/g, " "),
    ];
  });
  const header = [
    "Question",
    "Answer",
    "Expected",
    "Correctness",
    "Clarity",
    "In range",
    "Mistakes found",
  ];
  const lines = [header, header.map(() => "---"), ...rows].map(
    (cells) => `| ${cells.join(" | ")} |`,
  );
  return `### ${model}: ${accepted} of ${results.length} scores in the expected range\n\n${lines.join("\n")}\n`;
}
