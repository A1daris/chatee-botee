import type { Judgment, Score } from "@/lib/schemas/score";

// With a wrong statement, correctness can't be higher than this.
const MAX_WITH_MISTAKE = 3;

/** Calculates the score with the rules from section 6 of docs/spec.md. */
export function toScore(judgment: Judgment, keyPointCount: number): Score {
  const { coveredPoints, wrongStatements, clarity, fix } = judgment;
  // The model can repeat a number or make one up.
  const covered = new Set(coveredPoints.filter((n) => n <= keyPointCount));
  const correctness = rateCoverage(covered.size / keyPointCount);
  return {
    correctness:
      wrongStatements.length > 0
        ? Math.min(correctness, MAX_WITH_MISTAKE)
        : correctness,
    clarity,
    fix,
  };
}

function rateCoverage(share: number) {
  if (share >= 0.8) return 5;
  if (share >= 0.6) return 4;
  if (share >= 0.4) return 3;
  if (share > 0) return 2;
  return 1;
}
