import { errorResponse } from "@/lib/api-error";
import { questions } from "@/lib/questions";
import type { SessionListResponse } from "@/lib/schemas/session";
import { listSessions } from "@/lib/sessions";
import { readVisitorId } from "@/lib/visitor";

export async function GET() {
  const visitorId = await readVisitorId();
  const saved = visitorId ? await listSessions(visitorId) : [];
  if (saved === "unavailable") return errorResponse("INTERNAL_ERROR");

  const sessions = saved.map(({ id, questionId, topic, score, updatedAt }) => ({
    id,
    topic,
    // Only the text, because the browser can't get `keyPoints`.
    question: questions.find((q) => q.id === questionId)?.text ?? null,
    updatedAt: updatedAt.toISOString(),
    score: score && { correctness: score.correctness, clarity: score.clarity },
  }));
  return Response.json({ sessions } satisfies SessionListResponse, {
    // The list belongs to one visitor.
    headers: { "Cache-Control": "private, no-store" },
  });
}
