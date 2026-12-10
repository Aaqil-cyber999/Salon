import { useNavigate } from "react-router-dom";
import { ChevronLeftIcon } from "./icons";
import { useI18n } from "../lib/i18n";

/** Returns to the previous screen when there is history, otherwise to `to`.
 * BrowserRouter stores the position in history.state.idx. */
export function BackLink({ to = "/" }: { to?: string }) {
  const navigate = useNavigate();
  const { t } = useI18n();

  return (
    <button
      type="button"
      onClick={() => {
        const idx = (window.history.state as { idx?: number } | null)?.idx;
        if (typeof idx === "number" && idx > 0) navigate(-1);
        else navigate(to);
      }}
      className="-ml-1 inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-ink-600 transition duration-150 ease-out hover:bg-ink-100 hover:text-ink-950 active:scale-[0.97] active:bg-ink-200/60 motion-reduce:active:scale-100"
      aria-label={t("Go back")}
    >
      <ChevronLeftIcon size={17} />
      {t("Back")}
    </button>
  );
}
