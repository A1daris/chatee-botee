import { GUIDED_MAIN_TIMEOUT_MS } from "@/lib/ai/backup";
import {
  followUpRequest,
  fullAnswerRequest,
  guidedReplyRequest,
  keepsQuestion,
} from "@/lib/ai/guided-reply";
import { judgeMessage } from "@/lib/ai/judge";
import { getModel } from "@/lib/ai/model";
import type { TalkMessage } from "@/lib/ai/prompts";
import {
  readGuidedReply,
  readPlainReply,
  type ReplyReader,
} from "@/lib/ai/reply-stream";
import { continueTalk, finishTalk, startTalk } from "@/lib/guide";
import type { ChatRequest } from "@/lib/schemas/chat";
import type { Guide } from "@/lib/schemas/guide";
import type { Question } from "@/lib/schemas/question";
import { getMessageQuestion, getMessageText } from "@/lib/ui-message";

/** What the second AI call of a guided message needs, and what goes with it. */
export interface GuidedReplyPlan {
  request: ReturnType<
    | typeof guidedReplyRequest
    | typeof fullAnswerRequest
    | typeof followUpRequest
  >;
  read: ReplyReader;
  /** The guide after this reply. An older chat has none. */
  guide?: Guide;
}

/** Judges the message if the talk is open, and plans the reply. */
export async function planGuidedReply(
  question: Question,
  {
    messages,
    guide,
    showAnswer,
  }: Pick<ChatRequest, "messages" | "guide" | "showAnswer">,
  abortSignal: AbortSignal,
): Promise<GuidedReplyPlan> {
  const pointCount = question.keyPoints.length;
  const talk: TalkMessage[] = messages.map((message) => ({
    role: message.role,
    text: getMessageText(message),
  }));
  const lastReply = messages.findLast(({ role }) => role === "assistant");
  // A first answer has no guide, whatever the browser sends.
  const guideBefore = lastReply && guide;

  if (lastReply && (!guideBefore || guideBefore.isAnswerShown)) {
    return {
      request: followUpRequest(question, talk),
      read: readPlainReply,
      guide: guideBefore,
    };
  }
  if (guideBefore && showAnswer) {
    return {
      request: fullAnswerRequest(question, talk),
      read: readPlainReply,
      guide: finishTalk(guideBefore, pointCount),
    };
  }

  const judgment = await judgeMessage(
    getModel(undefined, GUIDED_MAIN_TIMEOUT_MS),
    question,
    { messages: talk, mistakes: guideBefore?.mistakes },
    abortSignal,
  );
  const turn = guideBefore
    ? continueTalk(guideBefore, judgment, pointCount)
    : startTalk(judgment, pointCount);
  const lastQuestion = lastReply && getMessageQuestion(lastReply);
  const context = {
    messages: talk,
    judgment,
    turn,
    guideBefore,
    lastQuestion,
  };
  return {
    request: guidedReplyRequest(question, context),
    read: readGuidedReply(keepsQuestion(context) ? lastQuestion : undefined),
    guide: turn.guide,
  };
}
