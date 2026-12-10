import { useNavigate } from "react-router-dom";
import { Sheet } from "../../../components/ui";
import { CalendarIcon, ScissorsIcon } from "../../../components/icons";
import { useI18n } from "../../../lib/i18n";

/**
 * Customer-facing twin of the dashboard "Add to the queue" chooser. It opens
 * after tapping a shop, once the customer is already inside the shop page.
 */
export function ShopChooser({
  shop,
  open,
  onClose,
  onShopPage = false,
}: {
  shop: { name: string; slug: string } | null;
  open: boolean;
  onClose: () => void;
  /** On the shop page "Book an appointment" can scroll to the booking panel
   * instead of navigating to the page the customer is already on. */
  onShopPage?: boolean;
}) {
  const navigate = useNavigate();
  const { t } = useI18n();
  if (!shop) return null;

  const go = (mode: "walkin" | "appointment") => {
    onClose();
    if (mode === "walkin") {
      navigate(`/walkin/${shop.slug}`);
      return;
    }
    if (onShopPage) {
      window.setTimeout(() => {
        document
          .getElementById("book")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 200);
      return;
    }
    navigate(`/shop/${shop.slug}`);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={shop.name}
      description={t("Are you at the shop now, or booking ahead?")}
      variant="dialog"
      size="sm"
    >
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => go("walkin")}
          className="flex w-full items-start gap-3 rounded-2xl border border-ink-100 p-4 text-left transition hover:border-gold-400/70 hover:bg-gold-400/10"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/15 text-gold-600">
            <ScissorsIcon size={19} />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-ink-950">
              {t("Walk in — join the queue")}
            </span>
            <span className="mt-0.5 block text-xs text-ink-500">
              {t(
                "Join today's live queue in arrival order and get a W-### ticket.",
              )}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => go("appointment")}
          className="flex w-full items-start gap-3 rounded-2xl border border-ink-100 p-4 text-left transition hover:border-brand-300 hover:bg-brand-50/60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <CalendarIcon size={19} />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-ink-950">
              {t("Book an appointment")}
            </span>
            <span className="mt-0.5 block text-xs text-ink-500">
              {t("Reserve a future time and get an A-### ticket.")}
            </span>
          </span>
        </button>
      </div>
    </Sheet>
  );
}
