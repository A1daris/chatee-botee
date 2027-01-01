"use client";

import { useTransition, type MouseEvent } from "react";
import { catchError, type ErrorInfo } from "next/error";
import { ProgressLoading } from "@/components/progress-loading";
import { apiErrors } from "@/lib/api-error";

/** Shows an error in place of its children, for example without a database. */
export const ProgressErrorBoundary = catchError(
  (_props: object, { retry }: ErrorInfo) => <ProgressError retry={retry} />,
);

function ProgressError({ retry }: { retry: () => void }) {
  const [isPending, startTransition] = useTransition();

  function handleRetry(event: MouseEvent<HTMLButtonElement>) {
    // The button disappears, so move the focus to the section around it.
    event.currentTarget.closest("section")?.focus({ preventScroll: true });
    startTransition(retry);
  }

  if (isPending) return <ProgressLoading />;
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800"
    >
      <p>{apiErrors.INTERNAL_ERROR.message}</p>
      <button
        type="button"
        className="mt-3 rounded-full border border-red-300 bg-white px-5 py-2 text-sm font-medium transition-colors hover:bg-red-100"
        onClick={handleRetry}
      >
        Retry
      </button>
    </div>
  );
}
