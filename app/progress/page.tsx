import { Suspense } from "react";
import type { Metadata } from "next";
import { ProgressErrorBoundary } from "@/components/progress-error";
import { ProgressList } from "@/components/progress-list";
import { ProgressLoading } from "@/components/progress-loading";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { readProgress } from "@/lib/db/progress";
import { MIN_SESSIONS_FOR_WEAK, WEAK_BELOW } from "@/lib/progress";
import { readVisitorId } from "@/lib/visitor";

export const metadata: Metadata = { title: "Your progress" };

export default function ProgressPage() {
  return (
    <div className="py-8 sm:py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Your progress</h1>
      <p className="mt-2 text-slate-600">
        Your average score for each topic, from your first answers in the last
        90 days. A topic is weak if it has at least {MIN_SESSIONS_FOR_WEAK}{" "}
        scored sessions and an average below {WEAK_BELOW}.
      </p>
      <section aria-label="Scores by topic" tabIndex={-1} className="mt-6">
        <RefreshOnReturn />
        <ProgressErrorBoundary>
          <Suspense fallback={<ProgressLoading />}>
            <Progress />
          </Suspense>
        </ProgressErrorBoundary>
      </section>
    </div>
  );
}

async function Progress() {
  const visitorId = await readVisitorId();
  const progress = visitorId ? await readProgress(visitorId) : [];
  if (progress === "unavailable") throw new Error("The database is down");
  return <ProgressList progress={progress} />;
}
