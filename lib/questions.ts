import "server-only";
import { z } from "zod";
import data from "@/data/questions.json";
import { questionBankSchema, type Question } from "@/lib/schemas/question";

// Runs when the module loads, so a wrong file stops `npm run build`.
function readQuestions(): Question[] {
  const parsed = questionBankSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `data/questions.json is not valid:\n${z.prettifyError(parsed.error)}`,
    );
  }
  return parsed.data;
}

// Contains `keyPoints`: never pass a whole question to a Client Component.
export const questions = readQuestions();
