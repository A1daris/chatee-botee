import { useId, useLayoutEffect, useRef } from "react";

/** Asks for a confirmation first. */
export function DeleteSessionButton({
  description,
  onDelete,
}: {
  /** Tells the buttons in the list apart for screen readers. */
  description: string;
  /** Called after the dialog is closed, so it can move the focus. */
  onDelete: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const textId = useId();

  // Next.js keeps the page after Back, and then the dialog would still be open.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => dialog?.close();
  }, []);

  function confirm() {
    // Closing moves the focus back to the button.
    dialogRef.current?.close();
    onDelete();
  }

  return (
    <>
      <button
        type="button"
        className="absolute right-2 bottom-2 rounded-full px-3 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50"
        onClick={() => dialogRef.current?.showModal()}
      >
        Delete<span className="sr-only"> {description}</span>
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={headingId}
        aria-describedby={textId}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
      >
        <h2 id={headingId} className="font-semibold">
          Delete this chat?
        </h2>
        <p id={textId} className="mt-2 text-slate-600">
          This can&apos;t be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          {/* First, so it gets the focus when the dialog opens. */}
          <button
            type="button"
            className="rounded-full border border-slate-300 px-5 py-2 text-sm font-medium transition-colors hover:bg-slate-100"
            onClick={() => dialogRef.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="rounded-full bg-red-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-red-800"
            onClick={confirm}
          >
            Delete
          </button>
        </div>
      </dialog>
    </>
  );
}
