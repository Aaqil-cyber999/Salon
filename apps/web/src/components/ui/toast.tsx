import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cn } from "../../lib/cn";
import { AlertIcon, CheckIcon, XIcon } from "../icons";

type ToastTone = "success" | "error" | "info";
type ToastItem = { id: string; title: string; description?: string; tone: ToastTone };

type ToastContextValue = {
  push: (toast: { title: string; description?: string; tone?: ToastTone }) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const toastTones: Record<ToastTone, string> = {
  success: "border-brand-200 bg-brand-50 text-brand-800",
  error: "border-danger-100 bg-danger-50 text-danger-600",
  info: "border-ink-200 bg-paper text-ink-800",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback(
    ({
      title,
      description,
      tone = "info",
    }: {
      title: string;
      description?: string;
      tone?: ToastTone;
    }) => {
      const id = crypto.randomUUID();
      setItems((current) => [...current, { id, title, description, tone }]);
      window.setTimeout(() => {
        setItems((current) => current.filter((item) => item.id !== id));
      }, 4200);
    },
    [],
  );

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:top-[calc(1rem+env(safe-area-inset-top))]">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 shadow-lift animate-fade-up",
              toastTones[item.tone],
            )}
          >
            <span className="mt-0.5 shrink-0">
              {item.tone === "success" ? (
                <CheckIcon size={18} />
              ) : item.tone === "error" ? (
                <AlertIcon size={18} />
              ) : (
                <SparkDot />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{item.title}</p>
              {item.description ? (
                <p className="mt-0.5 text-xs opacity-80">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              className="-my-1 -mr-1.5 ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-lg opacity-60 hover:bg-black/5 hover:opacity-100"
              onClick={() =>
                setItems((current) => current.filter((entry) => entry.id !== item.id))
              }
              aria-label="Dismiss"
            >
              <XIcon size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function SparkDot() {
  return <span className="mt-1 block h-2.5 w-2.5 rounded-full bg-current" />;
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
