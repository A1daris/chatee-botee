import { useId, type Ref } from "react";
import { useIsHydrated } from "@/components/use-is-hydrated";
import { MAX_MESSAGE_LENGTH } from "@/lib/schemas/limits";

/** The text field with Send, or Stop while a reply is written. */
export function AnswerForm({
  inputRef,
  label,
  value,
  isBusy,
  canSend,
  onChange,
  onSend,
  onStop,
}: {
  inputRef: Ref<HTMLTextAreaElement>;
  label: string;
  value: string;
  /** True while a reply is written. */
  isBusy: boolean;
  canSend: boolean;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
}) {
  const isReady = useIsHydrated();
  const inputId = useId();
  const hintId = useId();
  return (
    <form
      className="flex items-end gap-2 rounded-3xl border border-slate-400 bg-white p-1.5 sm:block sm:p-2 shadow-sm focus-within:border-indigo-600 focus-within:ring-1 focus-within:ring-indigo-600"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <textarea
        ref={inputRef}
        id={inputId}
        // The field grows with its text. The form's border shows the focus.
        className="block field-sizing-content max-h-40 w-full min-w-0 flex-1 resize-none px-3 py-2 sm:min-h-12 outline-none placeholder:text-slate-500"
        rows={1}
        maxLength={MAX_MESSAGE_LENGTH}
        placeholder={label}
        aria-describedby={hintId}
        value={value}
        // Before the scripts have loaded, only a restored message is here. React
        // would undo a change to it.
        readOnly={!isReady && value !== ""}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // During text composition (IME), Enter accepts the typed word.
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            onSend();
          }
        }}
      />
      <div className="flex shrink-0 items-center justify-between gap-4 sm:pl-3">
        {/* Little use on a phone keyboard, so the chat gets the space. */}
        <p id={hintId} className="hidden text-xs text-slate-600 sm:block">
          Enter sends, Shift+Enter adds a line.
        </p>
        {isBusy ? (
          <button
            key="stop"
            type="button"
            className="rounded-full border border-slate-300 px-5 py-2 text-sm font-medium transition-colors hover:bg-slate-100"
            onClick={onStop}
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
  );
}
