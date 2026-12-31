import { z } from "zod";
import { errorResponse } from "@/lib/api-error";
import { deleteSession } from "@/lib/sessions";
import { readVisitorId } from "@/lib/visitor";

export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/sessions/[id]">,
) {
  const sessionId = z.uuid().safeParse((await params).id).data;
  const visitorId = await readVisitorId();
  if (!sessionId || !visitorId) return errorResponse("SESSION_NOT_FOUND");

  const result = await deleteSession(visitorId, sessionId);
  if (result === "missing") return errorResponse("SESSION_NOT_FOUND");
  if (result === "unavailable") return errorResponse("INTERNAL_ERROR");
  return new Response(null, { status: 204 });
}
