import { errorResponse } from "@/lib/api-error";
import { questions } from "@/lib/questions";
import { chatRequestSchema, type ChatResponse } from "@/lib/schemas/chat";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse("INVALID_REQUEST");

  const question = questions.find((q) => q.id === parsed.data.questionId);
  if (!question) return errorResponse("INVALID_REQUEST");

  // Task 1.12 replaces this with the model's answer.
  return Response.json({
    reply: "This is a fixed reply. AI feedback is coming soon.",
  } satisfies ChatResponse);
}
