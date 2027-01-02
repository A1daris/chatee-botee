"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { AnswerForm } from "@/components/answer-form";
import { AnswerTimer } from "@/components/answer-timer";
import { NextQuestionLink } from "@/components/next-question-link";
import { ScoreCard } from "@/components/score-card";
import { useAnswerTimer } from "@/components/use-answer-timer";
import { useChatScroll } from "@/components/use-chat-scroll";
import { getChatErrorText } from "@/lib/chat-error";
import type { RestoredChat } from "@/lib/restore-chat";
import { MAX_MESSAGES, sessionStatusSchema } from "@/lib/schemas/chat";
import { guideSchema } from "@/lib/schemas/guide";
import type { Question } from "@/lib/schemas/question";
import { MAX_RATING, scoreSchema } from "@/lib/schemas/score";
import { SHOW_ANSWER_MESSAGE } from "@/lib/show-answer";
import { findLastReply, getScoreCard } from "@/lib/talk";
import { isTouchScreen } from "@/lib/touch-screen";
import {
  getMessageGuide,
  getMessageText,
  getReplyText,
  hasText,
  type ChatMessage,
} from "@/lib/ui-message";

export function PracticeChat({
  questionId,
  savedChat,
  isReadOnly = false,
  heading,
  questionInfo,
  nextQuestion,
  children,
}: {
  questionId: string;
  /** The session from the URL. Without it, the chat starts empty. */
  savedChat?: RestoredChat & { sessionId: string };
  /** True if the question is no longer in the bank. */
  isReadOnly?: boolean;
  heading: ReactNode;
  /** The line under the heading. */
  questionInfo: ReactNode;
  /** Only what the link needs. The browser gets nothing else about it. */
  nextQuestion?: Pick<Question, "id" | "topic">;
  /** The question. It scrolls with the messages. */
  children: ReactNode;
}) {
  const [input, setInput] = useState(savedChat?.unanswered?.text ?? "");
  // A message without a reply, whose text is back in the form. The next one
  // replaces it.
  const [failedId, setFailedId] = useState(savedChat?.unanswered?.id);
  // The chat is saved under this id. Undefined after a failed save, so the rest
  // of this chat doesn't get a wrong 404 when the database is back.
  const [sessionId, setSessionId] = useState<string | undefined>(
    () => savedChat?.sessionId ?? crypto.randomUUID(),
  );
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isLeavingRef = useIsLeaving();
  const { time, startTimer, stopTimer } = useAnswerTimer();
  useReloadForOtherSession(savedChat?.sessionId, sessionId);
  const cardRef = useRef<HTMLElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const isShowingAnswerRef = useRef(false);
  const { messages, setMessages, sendMessage, stop, status, error } =
    useChat<ChatMessage>({
      messages: savedChat?.messages,
      dataPartSchemas: {
        score: scoreSchema,
        session: sessionStatusSchema,
        guide: guideSchema,
      },
      transport: new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ messages, body }) => ({
          body: {
            ...body,
            questionId,
            messages: messages.slice(-MAX_MESSAGES),
            guided: true,
            // The talk goes on from the last reply before this message.
            guide: getLastGuide(messages),
          },
        }),
      }),
      onData: (part) => {
        if (part.type !== "data-session") return;
        if (!part.data.saved) setSessionId(undefined);
        else if (sessionId && !isLeavingRef.current) {
          replaceQuery({ session: sessionId });
        }
      },
      onFinish: ({ isError, message, messages }) => {
        const isShowingAnswer = isShowingAnswerRef.current;
        isShowingAnswerRef.current = false;
        const failed = messages.findLast((message) => message.role === "user");
        if (isShowingAnswer) {
          // Without any text, the click leaves nothing behind, and the button is
          // there again.
          if (hasText(message)) return;
          setMessages(
            messages.slice(
              0,
              messages.findIndex((m) => m === failed),
            ),
          );
          return;
        }
        // Don't overwrite text that was typed while waiting for the reply.
        if (!isError || !failed || input.trim() !== "") return;
        setInput(getMessageText(failed));
        setFailedId(failed.id);
      },
    });

  const card = getScoreCard(messages);
  const cardFocus = useCardFocus(cardRef, card?.messageId);
  const isBusy = status === "submitted" || status === "streaming";
  const canSend = !isBusy && input.trim() !== "";
  // The timer is only for the first answer, also if it has to be sent again.
  // Text for a follow-up can already be typed while the reply is written.
  const isFirstAnswer =
    !isBusy &&
    (messages.every((m) => m.role === "user" || !getMessageText(m)) ||
      messages[0]?.id === failedId);
  const {
    barRef,
    questionRef,
    isQuestionHidden,
    followEnd,
    showElement,
    showQuestion,
  } = useChatScroll({ hasMessages: messages.length > 0, inputRef });

  function changeInput(text: string) {
    setInput(text);
    if (isFirstAnswer) startTimer();
  }

  useEffect(() => {
    // Text that was typed before the scripts had loaded. React keeps it in the
    // field, but sends no event for it.
    const typed = inputRef.current?.value;
    if (typed && typed !== input) changeInput(typed);
    // Only when the page appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function showAnswer() {
    if (isBusy) return;
    isShowingAnswerRef.current = true;
    // The next message can't replace a failed one that is before the answer.
    setFailedId(undefined);
    followEnd();
    void sendMessage(
      { text: SHOW_ANSWER_MESSAGE },
      { body: { sessionId, showAnswer: true } },
    );
    // The button gets disabled and then disappears. On touch screens, the text
    // field would open the keyboard.
    const target = isTouchScreen() ? chatRef.current : inputRef.current;
    target?.focus({ preventScroll: true });
  }

  function send() {
    if (!canSend) return;
    stopTimer();
    followEnd();
    // useChat keeps the transport of the first render, so the id goes with each
    // message.
    const text = input.trim();
    const isInChat = messages.some(({ id }) => id === failedId);
    void sendMessage(
      // useChat can replace only a message that is in the chat. A restored one
      // isn't, but it keeps its id, so the server replaces the saved text.
      failedId && !isInChat
        ? { id: failedId, role: "user", parts: [{ type: "text", text }] }
        : { text, messageId: failedId },
      { body: { sessionId } },
    );
    setInput("");
    setFailedId(undefined);
    resetFocus();
  }

  // Send and Stop can't keep the focus: one gets disabled, the other disappears.
  // On touch screens, close the keyboard to leave the screen to the feedback.
  function resetFocus() {
    if (isTouchScreen()) inputRef.current?.blur();
    else inputRef.current?.focus();
  }

  return (
    <>
      <div
        ref={barRef}
        className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 py-2"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            {heading}
            {time && <AnswerTimer time={time} />}
          </div>
          {questionInfo}
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {isQuestionHidden && (
            <BarButton label="Show the question" onClick={showQuestion}>
              Question
            </BarButton>
          )}
          {card && (
            <BarButton
              // It starts with the visible text, for users who speak commands.
              label={`${card.ratings.correctness}/${MAX_RATING}, show the score`}
              onClick={() => showElement(cardRef.current)}
            >
              {card.ratings.correctness}/{MAX_RATING}
            </BarButton>
          )}
          {nextQuestion && (
            <NextQuestionLink
              question={nextQuestion}
              isBright={card?.isFinished}
            />
          )}
        </div>
      </div>
      <div className="flex-1 py-4">
        <div ref={questionRef} tabIndex={-1} className="mb-6">
          {children}
        </div>
        {messages.length === 0 && !isReadOnly && (
          <p className="text-center text-slate-600">
            Write your answer below to get feedback.
          </p>
        )}
        {/* With aria-busy, screen readers can wait for the complete feedback. */}
        <div
          ref={chatRef}
          tabIndex={-1}
          aria-live="polite"
          aria-busy={isBusy}
          className="outline-none"
        >
          <ol className="space-y-6">
            {messages.map((message) => {
              const hasCard = card?.messageId === message.id;
              // The question is on the card, until the next reply comes.
              const text =
                hasCard && card.question
                  ? getReplyText(message)
                  : getMessageText(message);
              if (!text) return null;
              const isUser = message.role === "user";
              return (
                <li
                  key={message.id}
                  className={
                    isUser
                      ? "ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-indigo-600 px-4 py-3 text-white"
                      : undefined
                  }
                >
                  <p
                    className={
                      isUser
                        ? "sr-only"
                        : "mb-1 text-sm font-medium text-indigo-700"
                    }
                  >
                    {isUser ? "You" : "Interviewer"}
                  </p>
                  <p className="leading-relaxed wrap-anywhere whitespace-pre-wrap">
                    {text}
                  </p>
                  {hasCard && (
                    <ScoreCard
                      ref={cardRef}
                      state={card}
                      nextQuestion={nextQuestion}
                      isBusy={isBusy}
                      onShowAnswer={isReadOnly ? undefined : showAnswer}
                      {...cardFocus}
                    />
                  )}
                </li>
              );
            })}
          </ol>
          {status === "submitted" && (
            <p className="mt-6 animate-pulse text-slate-600 motion-reduce:animate-none">
              Waiting for a reply…
            </p>
          )}
        </div>
      </div>
      {/* Not sticky on touch screens: after a scroll, Safari on iOS would draw the
          text cursor outside the field. */}
      <div className="bg-slate-50 pb-3 pointer-fine:sticky pointer-fine:bottom-0 pointer-fine:z-10">
        <div role="status">
          {sessionId === undefined && (
            <p className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              This session isn&apos;t being saved. A refresh will lose new
              messages.
            </p>
          )}
        </div>
        {/* Outside the messages, so it is visible at any scroll position. */}
        {error && (
          <p
            role="alert"
            className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {getChatErrorText(error)}
          </p>
        )}
        {!isReadOnly && (
          <AnswerForm
            inputRef={inputRef}
            label={messages.length === 0 ? "Your answer" : "Your message"}
            value={input}
            isBusy={isBusy}
            canSend={canSend}
            onChange={changeInput}
            onSend={send}
            onStop={() => {
              void stop();
              resetFocus();
            }}
          />
        )}
        <details className="mt-2 text-center text-xs text-slate-600">
          {/* One line on a phone, so the chat keeps the space. */}
          <summary className="cursor-pointer list-none py-1 [&::-webkit-details-marker]:hidden">
            Answers are saved and sent to Google.{" "}
            <span className="underline">Privacy details</span>
          </summary>
          <p className="mt-1">
            Your answers are sent to Google&apos;s Gemini API. Google can use
            them to improve its products. Your chats are also saved for 90 days
            after the last message. After that they can&apos;t be opened, and
            the next cleanup deletes them. You can delete them earlier in{" "}
            <Link href="/sessions" className="underline">
              Your sessions
            </Link>
            . Clearing cookies removes your access to them, so delete them
            first. Don&apos;t enter personal data.
          </p>
        </details>
      </div>
    </>
  );
}

/** The guide of the last reply. A first answer has none, and an older chat too. */
function getLastGuide(messages: ChatMessage[]) {
  const reply = findLastReply(messages);
  return reply && getMessageGuide(reply);
}

/**
 * The card moves to each new reply. In the document, that is a new element, so the
 * focus has to move with it.
 */
function useCardFocus(
  cardRef: RefObject<HTMLElement | null>,
  messageId: string | undefined,
) {
  const hasFocusRef = useRef(false);
  useLayoutEffect(() => {
    const isLost = document.activeElement === document.body;
    if (hasFocusRef.current && isLost) {
      cardRef.current?.focus({ preventScroll: true });
    }
  }, [cardRef, messageId]);
  return {
    onFocus: () => void (hasFocusRef.current = true),
    onBlur: () => void (hasFocusRef.current = false),
  };
}

/** Changes the URL without a page load, so a running reply continues. */
function replaceQuery(query: Record<string, string>) {
  window.history.replaceState(null, "", `?${new URLSearchParams(query)}`);
}

/**
 * After Back, Next.js can show the page as the server first sent it, but
 * replaceQuery() can have changed the URL since then. Loads the page for the
 * URL if they don't match. If Next.js kept the chat, it has the session already.
 */
function useReloadForOtherSession(
  loadedSessionId: string | undefined,
  currentSessionId: string | undefined,
) {
  const router = useRouter();
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const session = query.get("session") ?? undefined;
    if (session !== loadedSessionId && session !== currentSessionId) {
      router.refresh();
    }
    // Only when the page appears. Later, this component changes the URL itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/**
 * True after a click on a link to another page of the app. While that page
 * loads, replaceQuery() would cancel the navigation.
 */
function useIsLeaving() {
  const isLeavingRef = useRef(false);
  useEffect(() => {
    // Next.js keeps the chat, so this also runs when the user comes back.
    isLeavingRef.current = false;
    // On the window, so Next.js has already handled the click. It prevents the
    // default only if it opens the page itself, so not for a new tab.
    function handleClick(event: MouseEvent) {
      if (!event.defaultPrevented || !(event.target instanceof Element)) return;
      if (event.target.closest("a")) isLeavingRef.current = true;
    }
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, []);
  return isLeavingRef;
}

function BarButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="rounded-full px-1 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-50 sm:px-3"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
