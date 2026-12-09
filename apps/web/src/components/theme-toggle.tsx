import { cn } from "../lib/cn";
import { useTheme } from "../lib/theme-mode";
import { MoonIcon, SunIcon } from "./icons";

export function ThemeToggle({ className }: { className?: string }) {
  const { mode, toggle } = useTheme();
  const label =
    mode === "dark" ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-500 transition hover:bg-ink-100 hover:text-ink-950",
        className,
      )}
    >
      {mode === "dark" ? <SunIcon size={17} /> : <MoonIcon size={17} />}
    </button>
  );
}
