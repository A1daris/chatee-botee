import "server-only";
import { getDb } from "@/lib/db/client";

/** Deletes a session. Its messages are deleted with it. */
export async function deleteSession(sessionId: string) {
  await getDb().$client.query("delete from sessions where id = $1", [
    sessionId,
  ]);
}
