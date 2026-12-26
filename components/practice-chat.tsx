"use client";

import { useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { APICallError, DefaultChatTransport, type UIMessage } from "ai";
import { apiErrors } from "@/lib/api-error";
import { MAX_MESSAGE_LENGTH, MAX_MESSAGES } from "@/lib/schemas/chat";
import { errorCodeSchema, errorResponseSchema } from "@/lib/schemas/error";

export function PracticeChat({ questionId }: { questionId: string }) {
  const [input, setInput] = useState("");
  // A failed message whose text is back in the form. The next one replaces it.
  const [failedId, setFailedId] = useState<string>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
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

  function send() {
    if (!canSend) return;
    void sendMessage({ text: input.trim(), messageId: failedId });
    setInput("");
    setFailedId(undefined);
    // Send is disabled while the field is empty, so move the focus off it.
    inputRef.current?.focus();
  }

  return (
    <>
      {/* With aria-busy, screen readers can wait for the complete feedback. */}
      <div aria-live="polite" aria-busy={isBusy}>
        <ol className="space-y-4">
          {messages.map((message) => {
            const text = getMessageText(message);
            if (!text) return null;
            const isUser = message.role === "user";
            return (
              <li
                key={message.id}
                className={`rounded-xl border p-4 ${isUser ? "border-stone-200 bg-white" : "border-teal-200 bg-teal-50"}`}
              >
                <p className="text-sm font-medium text-teal-800">
                  {isUser ? "You" : "Interviewer"}
                </p>
                <p className="mt-1 leading-relaxed wrap-anywhere whitespace-pre-wrap">
                  {text}
                </p>
              </li>
            );
          })}
        </ol>
        {status === "submitted" && (
          <p className="mt-4 animate-pulse text-stone-600 motion-reduce:animate-none">
            Waiting for feedback…
          </p>
        )}
        {error && (
          <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
            {getErrorText(error)}
          </p>
        )}
      </div>
      <form
        className="mt-4 rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <label htmlFor="message" className="text-sm font-medium">
          {messages.length === 0 ? "Your answer" : "Your message"}
        </label>
        <textarea
          ref={inputRef}
          id="message"
          className="mt-2 block w-full resize-y rounded-lg border border-stone-400 p-3 focus:border-teal-700 focus:outline-2 focus:outline-teal-700"
          rows={4}
          maxLength={MAX_MESSAGE_LENGTH}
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
        <div className="mt-3 flex items-center justify-between gap-4">
          <p id="message-hint" className="text-sm text-stone-600">
            Enter sends, Shift+Enter adds a line.
          </p>
          <div className="flex gap-2">
            {isBusy && (
              <button
                type="button"
                className="rounded-lg border border-teal-700 px-5 py-2 font-medium text-teal-800 transition-colors hover:bg-teal-50"
                onClick={() => {
                  void stop();
                  // This button disappears, so keep the focus in the form.
                  inputRef.current?.focus();
                }}
              >
                Stop
              </button>
            )}
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-5 py-2 font-medium text-white transition-colors hover:bg-teal-800 disabled:bg-stone-200 disabled:text-stone-500"
              disabled={!canSend}
            >
              Send
            </button>
          </div>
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
