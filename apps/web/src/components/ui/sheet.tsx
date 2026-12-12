import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/cn";
import { XIcon } from "../icons";

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  variant = "sheet",
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  variant?: "sheet" | "dialog";
}) {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const widths = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl" };

  return createPortal(
    /* `isolation: isolate` keeps the blurred backdrop and the animated panel in
     * one explicit stacking context. Without it iOS Safari can composite the
     * backdrop-filter layer above the panel, so the dialog appears to never
     * open even though it is in the DOM. */
    <div
      className={cn(
        "fixed inset-0 z-50 flex justify-center sm:items-center sm:p-6",
        variant === "dialog" ? "items-center p-4" : "items-end",
      )}
      style={{ isolation: "isolate" }}
    >
      <div
        className="absolute inset-0 z-0 bg-[#0d0c0a]/55"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "max-h-screen sm:max-h-sheet relative z-10 flex w-full flex-col overflow-hidden bg-paper shadow-lift",
          variant === "sheet"
            ? "rounded-t-3xl animate-sheet-up sm:rounded-3xl sm:animate-fade-up"
            : "rounded-3xl animate-fade-up",
          widths[size],
        )}
        style={{
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
      >
        {title ? (
          <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold text-ink-950">{title}</h2>
              {description ? (
                <p className="mt-0.5 text-sm text-ink-500">{description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="-m-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 active:bg-ink-100"
              aria-label="Close"
            >
              <XIcon size={20} />
            </button>
          </div>
        ) : null}
        <div
          className="min-h-0 flex-1 overflow-y-auto px-5 py-5"
          style={
            footer
              ? undefined
              : { paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }
          }
        >
          {children}
        </div>
        {footer ? (
          <div className="safe-bottom border-t border-ink-100 bg-paper px-5 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
