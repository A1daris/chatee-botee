"use client";

import { useRef, useState, type ReactNode } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { AnswerForm } from "@/components/answer-form";
import { ScoreCard } from "@/components/score-card";
import { useAnswerScore } from "@/components/use-answer-score";
import { useChatScroll } from "@/components/use-chat-scroll";
import { getChatErrorText } from "@/lib/chat-error";
import { MAX_MESSAGES, sessionStatusSchema } from "@/lib/schemas/chat";
import { scoreSchema } from "@/lib/schemas/score";
import { isTouchScreen } from "@/lib/touch-screen";
import { getMessageText, type ChatMessage } from "@/lib/ui-message";

export function PracticeChat({
  questionId,
  heading,
  nextLink,
  children,
}: {
  questionId: string;
  heading: ReactNode;
  nextLink: ReactNode;
  /** The question. It scrolls with the messages. */
  children: ReactNode;
}) {
  const [input, setInput] = useState("");
  // A failed message whose text is back in the form. The next one replaces it.
  const [failedId, setFailedId] = useState<string>();
  // The chat is saved under this id. Undefined after a failed save, so the rest
  // of this chat doesn't get a wrong 404 when the database is back.
  const [sessionId, setSessionId] = useState<string | undefined>(() =>
    crypto.randomUUID(),
  );
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const {
    getScoring,
    previousScore,
    scoreFirstAnswer,
    retryScore,
    startNewAttempt,
  } = useAnswerScore({
    questionId,
    sessionId,
    onNotSaved: () => setSessionId(undefined),
  });
  const {
    messages,
    setMessages,
    sendMessage,
    stop,
    status,
    error,
    clearError,
  } = useChat<ChatMessage>({
    dataPartSchemas: { score: scoreSchema, session: sessionStatusSchema },
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ messages, body }) => ({
        body: { ...body, questionId, messages: messages.slice(-MAX_MESSAGES) },
      }),
    }),
    onData: (part) => {
      if (part.type === "data-session" && !part.data.saved) {
        setSessionId(undefined);
      }
    },
    onFinish: ({ isError, message, messages }) => {
      if (!isError) scoreFirstAnswer(message, messages);
      // Don't overwrite text that was typed while waiting for the reply.
      if (!isError || input.trim() !== "") return;
      const failed = messages.findLast((message) => message.role === "user");
      if (!failed) return;
      setInput(getMessageText(failed));
      setFailedId(failed.id);
    },
  });

  const scoring = getScoring(messages);
  const isBusy = status === "submitted" || status === "streaming";
  const canSend = !isBusy && input.trim() !== "";
  const {
    barRef,
    questionRef,
    isQuestionHidden,
    followEnd,
    showElement,
    showQuestion,
  } = useChatScroll({ hasMessages: messages.length > 0, inputRef });

  function retry() {
    // The button disappears, so move the focus to the card.
    cardRef.current?.focus({ preventScroll: true });
    retryScore();
  }

  // Starts a new attempt at the same question. The chat gets empty, so the user
  // can't read the stronger answer while writing. Typed text stays in the form.
  function tryAgain() {
    if (isBusy || scoring?.state.status !== "done") return;
    startNewAttempt(scoring.state.score);
    setSessionId(crypto.randomUUID());
    setMessages([]);
    clearError();
    setFailedId(undefined);
    followEnd();
    window.scrollTo(0, 0);
    // The button disappears, so move the focus. On touch screens, the text field
    // would open the keyboard before the user can read the question.
    const target = isTouchScreen() ? questionRef.current : inputRef.current;
    target?.focus({ preventScroll: true });
  }

  function send() {
    if (!canSend) return;
    followEnd();
    // useChat keeps the transport of the first render, so the id goes with each
    // message.
    void sendMessage(
      { text: input.trim(), messageId: failedId },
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
        className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 py-2"
      >
        {heading}
        <div className="flex shrink-0 items-center gap-2">
          {isQuestionHidden && (
            <BarButton label="Show the question" onClick={showQuestion}>
              Question
            </BarButton>
          )}
          {scoring?.state.status === "done" && (
            <BarButton
              label="Show the score"
              onClick={() => showElement(cardRef.current)}
            >
              Score
            </BarButton>
          )}
          {nextLink}
        </div>
      </div>
      <div className="flex-1 py-4">
        <div ref={questionRef} tabIndex={-1} className="mb-6">
          {children}
        </div>
        {messages.length === 0 && (
          <p className="text-center text-slate-600">
            Write your answer below to get feedback.
          </p>
        )}
        {/* With aria-busy, screen readers can wait for the complete feedback. */}
        <div aria-live="polite" aria-busy={isBusy}>
          <ol className="space-y-6">
            {messages.map((message) => {
              const text = getMessageText(message);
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
                  {scoring?.messageId === message.id && (
                    <ScoreCard
                      ref={cardRef}
                      state={scoring.state}
                      previousScore={previousScore}
                      isBusy={isBusy}
                      onRetry={retry}
                      onTryAgain={tryAgain}
                    />
                  )}
                </li>
              );
            })}
          </ol>
          {status === "submitted" && (
            <p className="mt-6 animate-pulse text-slate-600 motion-reduce:animate-none">
              Waiting for feedback…
            </p>
          )}
        </div>
      </div>
      <div className="sticky bottom-0 z-10 bg-slate-50 pb-3">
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
        <AnswerForm
          inputRef={inputRef}
          label={messages.length === 0 ? "Your answer" : "Your message"}
          value={input}
          isBusy={isBusy}
          canSend={canSend}
          onChange={setInput}
          onSend={send}
          onStop={() => {
            void stop();
            resetFocus();
          }}
        />
        <p className="mt-2 text-center text-xs text-slate-600">
          Your answers are sent to Google&apos;s Gemini API. Google can use them
          to improve its products. Your chats are also saved for 90 days after
          the last message. After that they can&apos;t be opened, and the next
          cleanup deletes them. Clearing cookies removes your access to them.
          Don&apos;t enter personal data.
        </p>
      </div>
    </>
  );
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
      className="rounded-full px-2 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-50 sm:px-3"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
