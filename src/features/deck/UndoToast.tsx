import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

/** Kept mounted so screen readers announce the message when it appears. */
export function UndoToast({
  message,
  onUndo,
  disabled = false,
  takeFocus = false,
}: {
  message: ReactNode;
  onUndo: () => void;
  disabled?: boolean;
  /** Moves focus to Undo when the message appears, for a release that removed the focused control. */
  takeFocus?: boolean;
}) {
  const undo = useRef<HTMLButtonElement>(null);
  const shown = Boolean(message);
  useEffect(() => {
    if (takeFocus && shown) undo.current?.focus();
  }, [takeFocus, shown]);

  return (
    <div role="status" className="self-center">
      {message && (
        <div className="bg-frame text-frame-foreground mt-4 flex items-center gap-3 rounded-full py-1.5 pr-1.5 pl-4">
          <span className="min-w-0">{message}</span>
          <button
            ref={undo}
            type="button"
            disabled={disabled}
            onClick={onUndo}
            className="bg-card text-card-foreground focus-visible:outline-frame-foreground min-h-11 shrink-0 rounded-full px-3.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
