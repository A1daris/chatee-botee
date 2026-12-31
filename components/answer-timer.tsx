import { useEffect, useState } from "react";
import type { AnswerTime } from "@/components/use-answer-timer";

/** The only component that renders each second. */
export function AnswerTimer({ time }: { time: AnswerTime }) {
  const { elapsed, startedAt } = time;
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (startedAt === undefined) return;
    // Reads the clock, because browsers slow down timers in hidden tabs.
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [startedAt]);

  // Until the first tick, `now` is from before the start.
  const running = startedAt === undefined ? 0 : Math.max(now - startedAt, 0);
  return (
    // Screen readers don't announce changes of a timer, but can read it.
    <span
      role="timer"
      aria-label="Answer time"
      className="text-xs whitespace-nowrap text-slate-600 tabular-nums sm:text-sm"
    >
      {formatTime(elapsed + running)}
    </span>
  );
}

/** 0:05, 12:34 or 1:02:03. */
function formatTime(milliseconds: number) {
  const total = Math.floor(milliseconds / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}
