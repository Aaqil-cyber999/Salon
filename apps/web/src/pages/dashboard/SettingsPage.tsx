import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  bookingModeLabels,
  feePolicies,
  feePolicyLabels,
  SLOT_INTERVAL_OPTIONS,
} from "@barberbook/shared";
import type { BookingMode, FeePolicy } from "@barberbook/shared";
import { useActiveShopId } from "../../lib/shop";
import { useShopHome, shopKeys } from "../../lib/dashboard";
import { api, ApiError } from "../../lib/api";
import {
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
  Toggle,
  useToast,
} from "../../components/ui";

type Draft = {
  bookingMode: BookingMode;
  slotIntervalMinutes: string;
  minNoticeMinutes: string;
  maxAdvanceDays: string;
  bufferMinutes: string;
  appointmentFee: string;
  feePolicy: FeePolicy;
  feePolicyText: string;
  allowCustomerCancel: boolean;
  cancelCutoffMinutes: string;
  allowCustomerReschedule: boolean;
  rescheduleCutoffMinutes: string;
  maxActiveBookingsPerPhone: string;
};

const empty: Draft = {
  bookingMode: "auto",
  slotIntervalMinutes: "15",
  minNoticeMinutes: "60",
  maxAdvanceDays: "30",
  bufferMinutes: "0",
  appointmentFee: "0",
  feePolicy: "unspecified",
  feePolicyText: "",
  allowCustomerCancel: true,
  cancelCutoffMinutes: "120",
  allowCustomerReschedule: true,
  rescheduleCutoffMinutes: "120",
  maxActiveBookingsPerPhone: "2",
};

export default function SettingsPage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(empty);

  const isOwner = home.data?.membership.role === "owner";
  const settings = home.data?.settings;

  useEffect(() => {
    if (!settings) return;
    setDraft({
      bookingMode: settings.bookingMode,
      slotIntervalMinutes: String(settings.slotIntervalMinutes),
      minNoticeMinutes: String(settings.minNoticeMinutes),
      maxAdvanceDays: String(settings.maxAdvanceDays),
      bufferMinutes: String(settings.bufferMinutes),
      appointmentFee: String(settings.appointmentFeeCents / 100),
      feePolicy: settings.feePolicy,
      feePolicyText: settings.feePolicyText ?? "",
      allowCustomerCancel: settings.allowCustomerCancel,
      cancelCutoffMinutes: String(settings.cancelCutoffMinutes),
      allowCustomerReschedule: settings.allowCustomerReschedule,
      rescheduleCutoffMinutes: String(settings.rescheduleCutoffMinutes),
      maxActiveBookingsPerPhone: String(settings.maxActiveBookingsPerPhone),
    });
  }, [settings]);

  const save = useMutation({
    mutationFn: () => {
      const integers = {
        slotIntervalMinutes: Number(draft.slotIntervalMinutes),
        minNoticeMinutes: Number(draft.minNoticeMinutes),
        maxAdvanceDays: Number(draft.maxAdvanceDays),
        bufferMinutes: Number(draft.bufferMinutes),
        appointmentFeeCents: Math.round(Number(draft.appointmentFee) * 100),
        cancelCutoffMinutes: Number(draft.cancelCutoffMinutes),
        rescheduleCutoffMinutes: Number(draft.rescheduleCutoffMinutes),
        maxActiveBookingsPerPhone: Number(draft.maxActiveBookingsPerPhone),
      };
      for (const [key, value] of Object.entries(integers)) {
        if (!Number.isFinite(value) || value < 0) {
          throw new Error("Check the numbers — they cannot be negative.");
        }
        if (key !== "appointmentFeeCents" && !Number.isInteger(value)) {
          throw new Error("Use whole numbers for timing settings.");
        }
      }
      return api.patch(
        `/shops/${shopId}/settings`,
        {
          ...integers,
          bookingMode: draft.bookingMode,
          feePolicy: draft.feePolicy,
          feePolicyText: draft.feePolicyText.trim() || null,
          allowCustomerCancel: draft.allowCustomerCancel,
          allowCustomerReschedule: draft.allowCustomerReschedule,
        },
        { auth: true },
      );
    },
    onSuccess: () => {
      toast.push({ tone: "success", title: "Booking settings saved." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.home(shopId) });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not save the settings",
        description:
          error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Try again.",
      }),
  });

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <PageHeader title="Booking settings" />
        <Card className="p-5 text-sm text-ink-500">
          Only the shop owner can change booking settings.
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Booking settings"
        description="Control how requests become bookings, and what customers can change."
        action={
          <Button
            variant="accent"
            size="sm"
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            Save settings
          </Button>
        }
      />

      {home.isError ? (
        <ErrorState
          message="Could not load settings."
          onRetry={() => void home.refetch()}
        />
      ) : null}

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-900">How bookings arrive</h2>
        <div className="mt-3 grid gap-4">
          <Field
            label="Booking mode"
            hint={bookingModeLabels[draft.bookingMode]}
          >
            <Select
              value={draft.bookingMode}
              onChange={(event) =>
                setDraft({ ...draft, bookingMode: event.target.value as BookingMode })
              }
            >
              <option value="auto">Confirm instantly</option>
              <option value="approval">Approve each request</option>
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Slot interval" hint="Minutes between start times">
              <Select
                value={draft.slotIntervalMinutes}
                onChange={(event) =>
                  setDraft({ ...draft, slotIntervalMinutes: event.target.value })
                }
              >
                {SLOT_INTERVAL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option} minutes
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Buffer between bookings" hint="Minutes">
              <Input
                type="number"
                min={0}
                max={240}
                step={5}
                value={draft.bufferMinutes}
                onChange={(event) =>
                  setDraft({ ...draft, bufferMinutes: event.target.value })
                }
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Minimum notice" hint="Minutes before a slot">
              <Input
                type="number"
                min={0}
                max={1440}
                step={15}
                value={draft.minNoticeMinutes}
                onChange={(event) =>
                  setDraft({ ...draft, minNoticeMinutes: event.target.value })
                }
              />
            </Field>
            <Field label="Book ahead" hint="Days into the future">
              <Input
                type="number"
                min={1}
                max={365}
                value={draft.maxAdvanceDays}
                onChange={(event) =>
                  setDraft({ ...draft, maxAdvanceDays: event.target.value })
                }
              />
            </Field>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-900">Appointment fee</h2>
        <p className="mt-1 text-xs text-ink-500">
          This is added to the service price. Payment always happens at the shop.
        </p>
        <div className="mt-3 grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Fee per appointment" hint="LKR, 0 for none">
              <Input
                type="number"
                min={0}
                step={50}
                value={draft.appointmentFee}
                onChange={(event) =>
                  setDraft({ ...draft, appointmentFee: event.target.value })
                }
              />
            </Field>
            <Field label="Fee policy">
              <Select
                value={draft.feePolicy}
                onChange={(event) =>
                  setDraft({ ...draft, feePolicy: event.target.value as FeePolicy })
                }
              >
                {feePolicies.map((policy) => (
                  <option key={policy} value={policy}>
                    {feePolicyLabels[policy]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Policy note" hint="Shown on the booking page">
            <Textarea
              rows={2}
              placeholder="The appointment fee is adjusted against the final bill."
              value={draft.feePolicyText}
              onChange={(event) =>
                setDraft({ ...draft, feePolicyText: event.target.value })
              }
            />
          </Field>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-900">Customer changes</h2>
        <div className="mt-1 divide-y divide-ink-100">
          <div>
            <Toggle
              checked={draft.allowCustomerCancel}
              onChange={(value) =>
                setDraft({ ...draft, allowCustomerCancel: value })
              }
              label="Allow online cancellation"
              description="Customers with a booking link can cancel themselves."
            />
            {draft.allowCustomerCancel ? (
              <div className="pb-3">
                <Field label="Cancel at least" hint="Minutes before the appointment">
                  <Input
                    type="number"
                    min={0}
                    step={30}
                    value={draft.cancelCutoffMinutes}
                    onChange={(event) =>
                      setDraft({ ...draft, cancelCutoffMinutes: event.target.value })
                    }
                  />
                </Field>
              </div>
            ) : null}
          </div>
          <div>
            <Toggle
              checked={draft.allowCustomerReschedule}
              onChange={(value) =>
                setDraft({ ...draft, allowCustomerReschedule: value })
              }
              label="Allow online rescheduling"
              description="Customers can move a booking to another open slot."
            />
            {draft.allowCustomerReschedule ? (
              <div className="pb-3">
                <Field label="Reschedule at least" hint="Minutes before the appointment">
                  <Input
                    type="number"
                    min={0}
                    step={30}
                    value={draft.rescheduleCutoffMinutes}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        rescheduleCutoffMinutes: event.target.value,
                      })
                    }
                  />
                </Field>
              </div>
            ) : null}
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-900">Limits</h2>
        <div className="mt-3">
          <Field
            label="Active bookings per phone"
            hint="Prevents one customer filling the book"
          >
            <Input
              type="number"
              min={1}
              max={10}
              value={draft.maxActiveBookingsPerPhone}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  maxActiveBookingsPerPhone: event.target.value,
                })
              }
            />
          </Field>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button
          variant="accent"
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          Save settings
        </Button>
      </div>
    </div>
  );
}
