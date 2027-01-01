import type { Metadata } from "next";
import { ProgressList } from "@/components/progress-list";
import { readProgress } from "@/lib/db/progress";
import { MIN_SESSIONS_FOR_WEAK, WEAK_BELOW } from "@/lib/progress";
import { readVisitorId } from "@/lib/visitor";

export const metadata: Metadata = { title: "Your progress" };

export default async function ProgressPage() {
  const visitorId = await readVisitorId();
  const progress = visitorId ? await readProgress(visitorId) : [];
  if (progress === "unavailable") throw new Error("The database is down");

  return (
    <div className="py-8 sm:py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Your progress</h1>
      <p className="mt-2 text-slate-600">
        Your average score for each topic, from sessions of the last 90 days. A
        topic is weak if it has at least {MIN_SESSIONS_FOR_WEAK} scored sessions
        and an average below {WEAK_BELOW}.
      </p>
      <ProgressList progress={progress} />
    </div>
  );
}
