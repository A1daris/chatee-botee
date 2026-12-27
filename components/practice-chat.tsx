"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useChat } from "@ai-sdk/react";
import { APICallError, DefaultChatTransport, type UIMessage } from "ai";
import { apiErrors } from "@/lib/api-error";
import { MAX_MESSAGE_LENGTH, MAX_MESSAGES } from "@/lib/schemas/chat";
import { errorCodeSchema, errorResponseSchema } from "@/lib/schemas/error";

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
  const scrollRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLDivElement>(null);
  const [isQuestionHidden, setIsQuestionHidden] = useState(false);
  // False while the user has scrolled up to read earlier messages.
  const followRef = useRef(true);
  const { messages, sendMessage, stop, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ messages }) => ({
        body: { questionId, messages: messages.slice(-MAX_MESSAGES) },
      }),
    }),
    onFinish: ({ isError, messages }) => {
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

  // No dependencies: new text and a taller form both need a new position.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    // Before the first answer, a long question must stay at its start.
    if (!element || !followRef.current || messages.length === 0) return;
    element.scrollTop = element.scrollHeight;
  });

  function showQuestion() {
    followRef.current = false;
    scrollRef.current?.scrollTo({ top: 0 });
    // The button disappears, so move the focus to the area with the question.
    scrollRef.current?.focus();
  }

  function send() {
    if (!canSend) return;
    followRef.current = true;
    void sendMessage({ text: input.trim(), messageId: failedId });
    setInput("");
    setFailedId(undefined);
    // Send is disabled while the field is empty, so move the focus off it.
    inputRef.current?.focus();
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 pb-2">
        {heading}
        <div className="flex shrink-0 items-center gap-2">
          {isQuestionHidden && (
            <button
              type="button"
              aria-label="Show the question"
              className="rounded-full px-3 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-50"
              onClick={showQuestion}
            >
              Question
            </button>
          )}
          {nextLink}
        </div>
      </div>
      {/* tabIndex lets keyboard users scroll the messages. "relative" keeps the
          sr-only labels inside, or they make the whole page scroll. */}
      <div
        ref={scrollRef}
        role="region"
        aria-label="Question and chat messages"
        tabIndex={0}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-slate-200 px-1 py-3 focus-visible:-outline-offset-2"
        onScroll={({ currentTarget: element }) => {
          const { scrollHeight, scrollTop, clientHeight } = element;
          followRef.current = scrollHeight - scrollTop - clientHeight < 10;
          const question = questionRef.current;
          if (!question) return;
          setIsQuestionHidden(
            scrollTop >= question.offsetTop + question.offsetHeight,
          );
        }}
      >
        <div ref={questionRef} className="mb-6">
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
                // This button disappears, so keep the focus in the form.
                inputRef.current?.focus();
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
    </>
  );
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
