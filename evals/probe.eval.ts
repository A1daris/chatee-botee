import { setTimeout as wait } from "node:timers/promises";
import { createGoogle } from "@ai-sdk/google";
import { APICallError, defaultSettingsMiddleware, wrapLanguageModel } from "ai";
import { test } from "vitest";
import { cases } from "@/evals/cases";
import { judgeAnswer } from "@/lib/ai/judge";
import { questions } from "@/lib/questions";

const google = createGoogle({ apiKey: process.env.GEMINI_API_KEY });

test("probe", async () => {
  for (const id of ["gemini-3.1-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash"]) {
    const model = wrapLanguageModel({
      model: google(id),
      middleware: defaultSettingsMiddleware({
        settings: { providerOptions: { google: { thinkingConfig: { thinkingLevel: "minimal" } } } },
      }),
    });
    for (const index of [0, 6, 11, 12, 1, 7]) {
      const c = cases[index];
      const question = questions.find((q) => q.id === c.questionId)!;
      const start = Date.now();
      let result = "ok";
      try {
        await judgeAnswer(model, question, c.answer);
      } catch (error) {
        result = APICallError.isInstance(error)
          ? `status ${error.statusCode}`
          : (error as Error).name;
      }
      console.log(`PROBE ${id} ${c.questionId} ${result} ${Date.now() - start} ms`);
      await wait(3_000);
    }
  }
});
