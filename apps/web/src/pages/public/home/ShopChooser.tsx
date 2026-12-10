import { useNavigate } from "react-router-dom";
import type { PublicShopSummary } from "@barberbook/shared";
import { Sheet } from "../../../components/ui";
import { CalendarIcon, ScissorsIcon } from "../../../components/icons";

/**
 * Customer-facing twin of the dashboard "Add to the queue" chooser. Tapping a
 * shop card opens this instead of jumping straight into the booking flow.
 */
export function ShopChooser({
  shop,
  open,
  onClose,
}: {
  shop: PublicShopSummary | null;
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  if (!shop) return null;

  const go = (mode: "walkin" | "appointment") => {
    onClose();
    navigate(mode === "walkin" ? `/walkin/${shop.slug}` : `/shop/${shop.slug}`);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={shop.name}
      description="Are you at the shop now, or booking ahead?"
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
              Walk in — join the queue
            </span>
            <span className="mt-0.5 block text-xs text-ink-500">
              Join today&apos;s live queue in arrival order and get a W-###
              ticket.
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
              Book an appointment
            </span>
            <span className="mt-0.5 block text-xs text-ink-500">
              Reserve a future time and get an A-### ticket.
            </span>
          </span>
        </button>
      </div>
    </Sheet>
  );
}
