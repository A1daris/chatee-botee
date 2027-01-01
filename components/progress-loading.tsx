// The cards have about the size of the real ones, so the page moves little when
// the scores arrive.
export function ProgressLoading() {
  return (
    <div className="animate-pulse motion-reduce:animate-none">
      <p role="status" className="sr-only">
        Loading your scores…
      </p>
      <div aria-hidden="true" className="space-y-3">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="h-26 rounded-2xl border border-slate-200 bg-slate-100"
          />
        ))}
      </div>
    </div>
  );
}
