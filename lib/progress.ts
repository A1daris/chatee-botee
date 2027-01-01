import type { TopicProgress } from "@/lib/db/progress";
import { topicSchema, type Topic } from "@/lib/schemas/question";

// From "Progress page" in section 5 of docs/spec.md.
export const WEAK_BELOW = 3.5;
export const MIN_SESSIONS_FOR_WEAK = 2;

/** One bad answer isn't enough to call a topic weak. */
export function isWeakTopic({
  average,
  scoredSessions,
}: Pick<TopicProgress, "average" | "scoredSessions">): boolean {
  return scoredSessions >= MIN_SESSIONS_FOR_WEAK && average < WEAK_BELOW;
}

export interface ListedTopic {
  topic: Topic;
  /** Undefined if the topic has no score yet. */
  progress?: TopicProgress;
}

/**
 * All topics for the progress page: the lowest average first, and topics without
 * a score last. Topics that are equal stay in the order of the home page.
 */
export function listTopics(progress: TopicProgress[]): ListedTopic[] {
  return topicSchema.options
    .map((topic) => ({
      topic,
      progress: progress.find((p) => p.topic === topic),
    }))
    .sort(
      (a, b) =>
        (a.progress?.average ?? Number.MAX_VALUE) -
        (b.progress?.average ?? Number.MAX_VALUE),
    );
}
