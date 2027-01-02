import { MAX_RATING, type Score } from "@/lib/schemas/score";

export function Ratings({
  correctness,
  clarity,
}: Pick<Score, "correctness" | "clarity">) {
  return (
    <>
      <Rating label="Correctness" value={correctness} />
      <Rating label="Clarity" value={clarity} />
    </>
  );
}

function Rating({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd className="mt-1">
        <span className="font-semibold">{value}</span> out of {MAX_RATING}
        {/* Repeats the number above, so screen readers can skip it. */}
        <span aria-hidden="true" className="mt-2 flex gap-1">
          {Array.from({ length: MAX_RATING }, (_, index) => (
            <span
              key={index}
              className={`h-2 flex-1 rounded-full border ${
                index < value
                  ? "border-indigo-600 bg-indigo-600"
                  : "border-slate-400"
              }`}
            />
          ))}
        </span>
      </dd>
    </div>
  );
}
