import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cn } from "../../lib/cn";
import { AlertIcon, CheckIcon, ScissorsIcon, XIcon } from "../icons";

type ToastTone = "success" | "error" | "info" | "welcome";
type ToastItem = { id: string; title: string; description?: string; tone: ToastTone };

type ToastContextValue = {
  push: (toast: { title: string; description?: string; tone?: ToastTone }) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const toastTones: Record<Exclude<ToastTone, "welcome">, string> = {
  success: "border-brand-200 bg-brand-50 text-brand-800",
  error: "border-danger-100 bg-danger-50 text-danger-600",
  info: "border-ink-200 bg-paper text-ink-800",
};

const toastLifetime: Record<ToastTone, number> = {
  success: 4200,
  error: 4200,
  info: 4200,
  welcome: 6000,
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
      }, toastLifetime[tone]);
    },
    [],
  );

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:top-[calc(1rem+env(safe-area-inset-top))]">
        {items.map((item) =>
          item.tone === "welcome" ? (
            <WelcomeCard
              key={item.id}
              title={item.title}
              description={item.description}
              onDismiss={() =>
                setItems((current) => current.filter((entry) => entry.id !== item.id))
              }
            />
          ) : (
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
          ),
        )}
      </div>
    </ToastContext.Provider>
  );
}

function WelcomeCard({
  title,
  description,
  onDismiss,
}: {
  title: string;
  description?: string;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="theme-dark pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-2xl border border-brand-400/30 bg-ink-50 px-4 py-3.5 text-ink-950 shadow-lift animate-fade-up"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-brand-500/25 blur-2xl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-4 bottom-0 border-t border-dashed border-ink-300/40"
      />
      <div className="relative flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-500 ring-1 ring-brand-400/40">
          <ScissorsIcon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold tracking-tight">{title}</p>
          {description ? (
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs font-medium text-brand-500">
              <span aria-hidden className="h-px w-3 shrink-0 bg-brand-500/60" />
              <span className="truncate">{description}</span>
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="-my-1 -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-300 transition hover:bg-ink-100 hover:text-ink-950"
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          <XIcon size={15} />
        </button>
      </div>
    </div>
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
