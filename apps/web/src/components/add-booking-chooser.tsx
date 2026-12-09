import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { useActiveShopId } from "../lib/shop";
import { useShopHome } from "../lib/dashboard";
import { cn } from "../lib/cn";
import { Sheet } from "./ui";
import { CalendarIcon, ScissorsIcon } from "./icons";

type AddChooserContextValue = { open: () => void };

const AddChooserContext = createContext<AddChooserContextValue | null>(null);

export function useAddChooser(): AddChooserContextValue {
  const value = useContext(AddChooserContext);
  if (!value) throw new Error("useAddChooser must be used inside AddBookingChooserProvider");
  return value;
}

/**
 * Modal over the current page (translucent backdrop) that asks whether the
 * customer is a walk-in being served now or a future appointment.
 */
export function AddBookingChooserProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const allowWalkIns = home.data?.settings.allowWalkIns ?? true;

  const show = useCallback(() => setOpen(true), []);
  const value = useMemo(() => ({ open: show }), [show]);

  const go = (mode: "walkin" | "appointment") => {
    setOpen(false);
    navigate(`/dashboard/add?mode=${mode}`);
  };

  return (
    <AddChooserContext.Provider value={value}>
      {children}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Add to the queue"
        description="Is this customer here now, or booking ahead?"
        variant="dialog"
        size="sm"
      >
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={!allowWalkIns}
            onClick={() => go("walkin")}
            className={cn(
              "flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition",
              allowWalkIns
                ? "border-ink-100 hover:border-gold-400/70 hover:bg-gold-400/10"
                : "cursor-not-allowed border-ink-100 opacity-50",
            )}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/15 text-gold-600">
              <ScissorsIcon size={19} />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-ink-950">
                Walk in — serve now
              </span>
              <span className="mt-0.5 block text-xs text-ink-500">
                Joins today&apos;s queue in arrival order and gets a W-### ticket.
              </span>
              {!allowWalkIns ? (
                <span className="mt-1 block text-xs font-medium text-danger-600">
                  Walk-ins are turned off for this shop.
                </span>
              ) : null}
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
                Reserves a future time and gets an A-### ticket.
              </span>
            </span>
          </button>
        </div>
      </Sheet>
    </AddChooserContext.Provider>
  );
}
