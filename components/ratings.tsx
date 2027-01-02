import { MAX_RATING, type Score } from "@/lib/schemas/score";

type Size = "full" | "short on phones";

/** Both ratings. On the score card, they are short on phones. */
export function Ratings({
  correctness,
  clarity,
  size = "full",
}: Pick<Score, "correctness" | "clarity"> & { size?: Size }) {
  return (
    <>
      <Rating
        label="Correctness"
        value={correctness}
        size={size}
        // It is the main number, and the topic bar has it too.
        isLabelHidden
      />
      <Rating label="Clarity" value={clarity} size={size} />
    </>
  );
}

function Rating({
  label,
  value,
  size,
  isLabelHidden = false,
}: {
  label: string;
  value: number;
  size: Size;
  /** Only where the ratings are short. Screen readers always get the label. */
  isLabelHidden?: boolean;
}) {
  const isShort = size === "short on phones";
  return (
    <div className={isShort ? "flex items-baseline gap-1 sm:block" : undefined}>
      <dt
        className={`text-sm font-medium text-slate-600 ${
          isShort && isLabelHidden ? "sr-only sm:not-sr-only" : ""
        }`}
      >
        {label}
      </dt>
      <dd className={isShort ? "sm:mt-1" : "mt-1"}>
        {isShort && (
          <span
            aria-hidden="true"
            className={`sm:hidden ${isLabelHidden ? "font-semibold" : "text-sm"}`}
          >
            {value}/{MAX_RATING}
          </span>
        )}
        <span className={isShort ? "sr-only sm:not-sr-only" : undefined}>
          <span className="font-semibold">{value}</span> out of {MAX_RATING}
        </span>
        {/* Repeats the number above, so screen readers can skip it. */}
        <span
          aria-hidden="true"
          className={`mt-2 gap-1 ${isShort ? "hidden sm:flex" : "flex"}`}
        >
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
