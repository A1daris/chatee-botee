"use client";

import { apiErrors } from "@/lib/api-error";

/** Shown when a saved session can't be read, for example without a database. */
export default function PracticeError({ retry }: { retry: () => void }) {
  return (
    <div className="py-16 text-center">
      <h1 className="font-semibold">{apiErrors.INTERNAL_ERROR.message}</h1>
      <button
        type="button"
        className="mt-4 rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-medium transition-colors hover:bg-slate-100"
        onClick={retry}
      >
        Retry
      </button>
    </div>
  );
}
