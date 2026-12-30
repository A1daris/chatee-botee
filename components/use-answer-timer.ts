import { useState } from "react";

export interface AnswerTime {
  /** The time until the last stop, in milliseconds. */
  elapsed: number;
  /** Undefined while the timer is stopped. */
  startedAt?: number;
}

/**
 * Remembers when the answer was started and stopped. It changes only then, and
 * not each second, because the whole chat renders with it.
 */
export function useAnswerTimer() {
  // Undefined until the user starts typing.
  const [time, setTime] = useState<AnswerTime>();

  /** Continues after a stop. Does nothing if the timer is running. */
  function startTimer() {
    if (time?.startedAt !== undefined) return;
    setTime({ elapsed: time?.elapsed ?? 0, startedAt: Date.now() });
  }

  function stopTimer() {
    if (time?.startedAt === undefined) return;
    setTime({ elapsed: time.elapsed + Date.now() - time.startedAt });
  }

  function resetTimer() {
    setTime(undefined);
  }

  return { time, startTimer, stopTimer, resetTimer };
}
