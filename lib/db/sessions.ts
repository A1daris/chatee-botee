import "server-only";
import { getDb } from "@/lib/db/client";

/**
 * Deletes a session of this visitor. Returns false if there is no such session.
 * Both ids are UUIDs that the caller has already checked.
 */
export async function deleteSession(sessionId: string, visitorId: string) {
  const { rowCount } = await getDb().$client.query(
    "delete from sessions where id = $1 and visitor_id = $2",
    [sessionId, visitorId],
  );
  return rowCount === 1;
}
