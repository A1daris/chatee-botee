"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useChat } from "@ai-sdk/react";
import { APICallError, DefaultChatTransport, type UIMessage } from "ai";
import { ScoreCard, type ScoreState } from "@/components/score-card";
import { apiErrors } from "@/lib/api-error";
import { MAX_MESSAGE_LENGTH, MAX_MESSAGES } from "@/lib/schemas/chat";
import { errorCodeSchema, errorResponseSchema } from "@/lib/schemas/error";
import { scoreResponseSchema, type Score } from "@/lib/schemas/score";

/** On touch screens, focus in the text field opens the on-screen keyboard. */
function isTouchScreen() {
  return window.matchMedia("(pointer: coarse)").matches;
}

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
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLDivElement>(null);
  const [isQuestionHidden, setIsQuestionHidden] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  // Only the first answer gets a score. Later messages are follow-ups.
  const isScoreRequestedRef = useRef(false);
  const [scoring, setScoring] = useState<{
    messageId: string;
    answer: string;
    state: ScoreState;
  }>();
  // The score before the last "Try again".
  const [previousScore, setPreviousScore] = useState<Score>();
  // False while the user has scrolled up to read earlier messages.
  const followRef = useRef(true);
  const {
    messages,
    setMessages,
    sendMessage,
    stop,
    status,
    error,
    clearError,
  } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ messages }) => ({
        body: { questionId, messages: messages.slice(-MAX_MESSAGES) },
      }),
    }),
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

  const isBusy = status === "submitted" || status === "streaming";
  const canSend = !isBusy && input.trim() !== "";
  const inputLabel = messages.length === 0 ? "Your answer" : "Your message";

  useEffect(() => {
    let lastScrollY = window.scrollY;

    function handleScroll() {
      const { scrollHeight, clientHeight } = document.documentElement;
      const isAtEnd = scrollHeight - window.scrollY - clientHeight < 10;
      // Only a move up stops following. New text also adds space below, but
      // the user didn't ask for that.
      if (isAtEnd) followRef.current = true;
      else if (window.scrollY < lastScrollY) followRef.current = false;
      lastScrollY = window.scrollY;

      const bar = barRef.current;
      const question = questionRef.current;
      if (!bar || !question) return;
      setIsQuestionHidden(
        question.getBoundingClientRect().bottom <=
          bar.getBoundingClientRect().bottom,
      );
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // No dependencies: new text and a taller form both need a new position.
  useLayoutEffect(() => {
    // Before the first answer, a long question must stay at its start.
    if (!followRef.current || messages.length === 0) return;
    // While the keyboard is open, Safari on iOS scrolls past the end of the page
    // and leaves a gap under the form.
    if (isTouchScreen() && document.activeElement === inputRef.current) return;
    window.scrollTo(0, document.documentElement.scrollHeight);
  });

  function scoreFirstAnswer(feedback: UIMessage, messages: UIMessage[]) {
    // Without text, the user stopped before the feedback started.
    if (isScoreRequestedRef.current || !getMessageText(feedback)) return;
    const answer = messages.findLast((message) => message.role === "user");
    if (!answer) return;
    isScoreRequestedRef.current = true;
    void requestScore(feedback.id, getMessageText(answer));
  }

  async function requestScore(messageId: string, answer: string) {
    setScoring({ messageId, answer, state: { status: "loading" } });
    const state = await fetchScore(questionId, answer);
    setScoring({ messageId, answer, state });
  }

  function retryScore() {
    if (!scoring) return;
    // The button disappears, so move the focus to the card.
    cardRef.current?.focus({ preventScroll: true });
    void requestScore(scoring.messageId, scoring.answer);
  }

  // Starts a new attempt at the same question. The chat gets empty, so the user
  // can't read the stronger answer while writing. Typed text stays in the form.
  function tryAgain() {
    if (isBusy || scoring?.state.status !== "done") return;
    setPreviousScore(scoring.state.score);
    setScoring(undefined);
    isScoreRequestedRef.current = false;
    setMessages([]);
    clearError();
    setFailedId(undefined);
    followRef.current = true;
    window.scrollTo(0, 0);
    // The button disappears, so move the focus. On touch screens, the text field
    // would open the keyboard before the user can read the question.
    const target = isTouchScreen() ? questionRef.current : inputRef.current;
    target?.focus({ preventScroll: true });
  }

  function showScore() {
    followRef.current = false;
    cardRef.current?.scrollIntoView();
    cardRef.current?.focus({ preventScroll: true });
  }

  function showQuestion() {
    followRef.current = false;
    window.scrollTo(0, 0);
    // The button disappears, so move the focus to the question.
    questionRef.current?.focus({ preventScroll: true });
  }

  function send() {
    if (!canSend) return;
    followRef.current = true;
    void sendMessage({ text: input.trim(), messageId: failedId });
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
            <BarButton label="Show the score" onClick={showScore}>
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
                      onRetry={retryScore}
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
        {/* Outside the messages, so it is visible at any scroll position. */}
        {error && (
          <p
            role="alert"
            className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {getErrorText(error)}
          </p>
        )}
        <form
          className="flex items-end gap-2 rounded-3xl border border-slate-400 bg-white p-1.5 sm:block sm:p-2 shadow-sm focus-within:border-indigo-600 focus-within:ring-1 focus-within:ring-indigo-600"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <label htmlFor="message" className="sr-only">
            {inputLabel}
          </label>
          <textarea
            ref={inputRef}
            id="message"
            // The field grows with its text. The form's border shows the focus.
            className="block field-sizing-content max-h-40 w-full min-w-0 flex-1 resize-none px-3 py-2 sm:min-h-12 outline-none placeholder:text-slate-500"
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder={inputLabel}
            aria-describedby="message-hint"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              // During text composition (IME), Enter accepts the typed word.
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
          />
          <div className="flex shrink-0 items-center justify-between gap-4 sm:pl-3">
            {/* Little use on a phone keyboard, so the chat gets the space. */}
            <p
              id="message-hint"
              className="hidden text-xs text-slate-600 sm:block"
            >
              Enter sends, Shift+Enter adds a line.
            </p>
            {isBusy ? (
              <button
                key="stop"
                type="button"
                className="rounded-full border border-slate-300 px-5 py-2 text-sm font-medium transition-colors hover:bg-slate-100"
                onClick={() => {
                  void stop();
                  resetFocus();
                }}
              >
                Stop
              </button>
            ) : (
              <button
                key="send"
                type="submit"
                className="rounded-full border border-transparent bg-indigo-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-600"
                disabled={!canSend}
              >
                Send
              </button>
            )}
          </div>
        </form>
        <p className="mt-2 text-center text-xs text-slate-600">
          Your answers are sent to Google&apos;s Gemini API. Google can use them
          to improve its products. Don&apos;t enter personal data.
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

async function fetchScore(
  questionId: string,
  answer: string,
): Promise<ScoreState> {
  let response: Response;
  try {
    response = await fetch("/api/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId, answer }),
    });
  } catch {
    return {
      status: "error",
      message: "No connection. Check your internet and try again.",
      canRetry: true,
    };
  }

  const body: unknown = await response.json().catch(() => null);
  const score = scoreResponseSchema.safeParse(body).data?.score;
  if (score) return { status: "done", score };

  const code =
    errorResponseSchema.safeParse(body).data?.error.code ?? "INTERNAL_ERROR";
  return {
    status: "error",
    message: apiErrors[code].message,
    // Another request on the same day can't work.
    canRetry: code !== "DAILY_LIMIT",
  };
}

function getMessageText({ parts }: UIMessage) {
  return parts.map((part) => (part.type === "text" ? part.text : "")).join("");
}

function getErrorText(error: Error) {
  // fetch() rejects with a TypeError when there is no connection.
  if (error instanceof TypeError) {
    return "No connection. Check your internet and send again.";
  }
  if (APICallError.isInstance(error)) {
    return (
      readErrorBody(error.responseBody) ?? apiErrors.INTERNAL_ERROR.message
    );
  }
  // The stream failed after it started. The server sends the code as the text.
  const code = errorCodeSchema.safeParse(error.message).data;
  return apiErrors[code ?? "AI_UNAVAILABLE"].message;
}

function readErrorBody(body = "") {
  try {
    return errorResponseSchema.safeParse(JSON.parse(body)).data?.error.message;
  } catch {
    return undefined;
  }
}
