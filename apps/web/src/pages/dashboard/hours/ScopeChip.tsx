import { cn } from "../../../lib/cn";

export function ScopeChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition",
        active
          ? "border-transparent accent-bg"
          : "border-ink-200 bg-paper text-ink-600 hover:border-ink-300",
      )}
    >
      {children}
    </button>
  );
}
