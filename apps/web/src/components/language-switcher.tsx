import { useEffect, useState } from "react";
import { cn } from "../lib/cn";
import { languageNames, useI18n, type Lang } from "../lib/i18n";
import { CheckIcon, ChevronDownIcon, GlobeIcon } from "./icons";

const options: Lang[] = ["en", "si", "ta"];

const shortCode: Record<Lang, string> = { en: "EN", si: "සිං", ta: "த" };

export function LanguageSwitcher({
  className,
  compact = false,
}: {
  className?: string;
  /** Icon-only trigger, for tight headers and sidebars. */
  compact?: boolean;
}) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const label = t("Change language");

  return (
    <div className={cn("relative shrink-0", className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={label}
        title={`${label} · ${languageNames[lang]}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-ink-500 transition hover:bg-ink-100 hover:text-ink-950",
          open && "bg-ink-100 text-ink-950",
          compact && "w-9 justify-center px-0",
        )}
      >
        <GlobeIcon size={17} />
        {compact ? null : (
          <>
            <span className="text-[11px] font-semibold uppercase tracking-wide">
              {shortCode[lang]}
            </span>
            <ChevronDownIcon size={12} className="hidden text-ink-400 sm:block" />
          </>
        )}
      </button>

      {open ? (
        <>
          <div
            className="fixed inset-0 z-40"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <ul
            role="listbox"
            aria-label={t("Language")}
            className="absolute right-0 z-50 mt-1 w-40 overflow-hidden rounded-xl border border-ink-100 bg-paper p-1 shadow-lift"
          >
            {options.map((option) => {
              const selected = option === lang;
              return (
                <li key={option}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      setLang(option);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition",
                      selected
                        ? "font-semibold text-brand-700"
                        : "text-ink-700 hover:bg-ink-50",
                    )}
                  >
                    {languageNames[option]}
                    {selected ? <CheckIcon size={14} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}
