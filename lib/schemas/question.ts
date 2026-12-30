import { z } from "zod";

export const topicSchema = z.enum([
  "javascript",
  "typescript",
  "react",
  "browser",
  "architecture",
]);

export type Topic = z.infer<typeof topicSchema>;

export const levelSchema = z.enum(["middle", "senior"]);

export type Level = z.infer<typeof levelSchema>;

// Strict, so a typo in a field name is an error and not ignored.
export const questionSchema = z.strictObject({
  id: z.string().trim().min(1),
  topic: topicSchema,
  level: levelSchema,
  text: z.string().trim().min(1),
  // Not trimmed, because spaces at the start of a line matter in code.
  code: z.string().regex(/\S/, "Code can't be blank").optional(),
  keyPoints: z.array(z.string().trim().min(1)).min(1),
});

export type Question = z.infer<typeof questionSchema>;

export const questionBankSchema = z
  .array(questionSchema)
  .superRefine((questions, ctx) => {
    const seen = new Set<string>();
    questions.forEach(({ id }, index) => {
      if (seen.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "id"],
          message: `Duplicate id "${id}"`,
        });
      }
      seen.add(id);
    });
  });
