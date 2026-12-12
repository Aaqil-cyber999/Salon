import { useEffect, useState } from "react";
import type { PaymentMethod } from "@barberbook/shared";
import { formatMoney } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { cn } from "../lib/cn";
import { Button, Input } from "./ui";

const methods: Array<{ value: PaymentMethod; label: string }> = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "transfer", label: "Transfer" },
];

/**
 * Small payment card shown when a barber completes a booking so the amount
 * actually collected (and tip) lands in the shop's accounts.
 */
export function CompleteBookingDialog({
  customerName,
  serviceName,
  currency,
  totalCents,
  pending,
  onClose,
  onConfirm,
}: {
  customerName: string;
  serviceName: string;
  currency: string;
  totalCents: number;
  pending?: boolean;
  onClose: () => void;
  onConfirm: (charge: {
    chargeCents: number;
    tipCents: number;
    paymentMethod: PaymentMethod;
  }) => void;
}) {
  const { t } = useI18n();
  const [charge, setCharge] = useState(String(Math.round(totalCents / 100)));
  const [tip, setTip] = useState("0");
  const [method, setMethod] = useState<PaymentMethod>("cash");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const chargeCents = Math.round(Number(charge) * 100);
  const tipCents = Math.round(Number(tip || "0") * 100);
  const valid =
    charge.trim() !== "" &&
    Number.isFinite(chargeCents) &&
    chargeCents >= 0 &&
    Number.isFinite(tipCents) &&
    tipCents >= 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Record payment")}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/45 p-4 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm animate-fade-up rounded-2xl border border-ink-100 bg-paper p-5 shadow-lift"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
          {t("Record payment")}
        </p>
        <h2 className="mt-1 text-lg font-semibold text-ink-950">{customerName}</h2>
        <p className="text-sm text-ink-500">
          {serviceName} · {t("quoted")} {formatMoney(totalCents, currency)}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-ink-500">
            {t("Amount charged ({currency})", { currency })}
            <Input
              className="mt-1"
              type="number"
              inputMode="decimal"
              min={0}
              step="50"
              value={charge}
              onChange={(event) => setCharge(event.target.value)}
            />
          </label>
          <label className="block text-xs font-medium text-ink-500">
            {t("Tip (optional)")}
            <Input
              className="mt-1"
              type="number"
              inputMode="decimal"
              min={0}
              step="50"
              value={tip}
              onChange={(event) => setTip(event.target.value)}
            />
          </label>
        </div>

        <div className="mt-3">
          <p className="text-xs font-medium text-ink-500">{t("Payment method")}</p>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {methods.map((entry) => (
              <button
                key={entry.value}
                type="button"
                onClick={() => setMethod(entry.value)}
                className={cn(
                  "h-10 rounded-xl border text-sm font-medium transition active:scale-[0.98] motion-reduce:active:scale-100",
                  method === entry.value
                    ? "border-brand-400 bg-brand-50 text-brand-800"
                    : "border-ink-200 bg-paper text-ink-600 hover:border-ink-300",
                )}
              >
                {t(entry.label)}
              </button>
            ))}
          </div>
        </div>

        {valid ? (
          <p className="mt-3 rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-600">
            {t("Total collected")}:{" "}
            <span className="font-semibold text-ink-900">
              {formatMoney(chargeCents + tipCents, currency)}
            </span>
          </p>
        ) : null}

        <div className="mt-4 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            variant="accent"
            className="flex-1"
            loading={pending}
            disabled={!valid}
            onClick={() =>
              onConfirm({ chargeCents, tipCents, paymentMethod: method })
            }
          >
            {t("Mark completed")}
          </Button>
        </div>
      </div>
    </div>
  );
}
