import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { normalizeSriLankanPhone } from "@barberbook/shared";
import { useActiveShopId } from "../../lib/shop";
import { useServices, useShopHome, useStaff, shopKeys } from "../../lib/dashboard";
import { api, ApiError } from "../../lib/api";
import { localDateOf } from "../../lib/format";
import type { BookingResponse } from "../../types";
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
import { ClockIcon, PlusIcon } from "../../components/icons";

export default function AddBookingPage() {
  const shopId = useActiveShopId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const home = useShopHome(shopId);
  const services = useServices(shopId);
  const staff = useStaff(shopId);
  const [searchParams] = useSearchParams();
  const mode =
    searchParams.get("mode") === "appointment"
      ? "appointment"
      : searchParams.get("mode") === "walkin"
        ? "walkin"
        : null;

  const timeZone = home.data?.shop.timezone ?? "Asia/Colombo";
  const walkInsAllowed = home.data?.settings.allowWalkIns ?? true;
  const isStaff = home.data?.membership.role === "staff";
  const ownStaffId = home.data?.membership.staffId ?? "";

  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [startNow, setStartNow] = useState(mode !== "appointment");
  const [date, setDate] = useState(localDateOf(new Date(), timeZone));
  const [time, setTime] = useState(
    new Date().toLocaleTimeString("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }),
  );
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const activeServices = (services.data?.services ?? []).filter(
    (service) => service.isActive,
  );
  const activeStaff = (staff.data?.staff ?? []).filter((barber) => barber.isActive);

  useEffect(() => {
    if (isStaff && ownStaffId) setStaffId(ownStaffId);
  }, [isStaff, ownStaffId]);

  useEffect(() => {
    if (!walkInsAllowed && startNow) setStartNow(false);
  }, [walkInsAllowed, startNow]);

  useEffect(() => {
    if (!serviceId && activeServices[0]) setServiceId(activeServices[0].id);
  }, [activeServices, serviceId]);

  useEffect(() => {
    if (!staffId && !isStaff && activeStaff[0]) setStaffId(activeStaff[0].id);
  }, [activeStaff, staffId, isStaff]);

  const selectedService = activeServices.find((service) => service.id === serviceId);
  const selectableStaff = activeStaff.filter(
    (barber) =>
      !selectedService ||
      barber.serviceIds.length === 0 ||
      barber.serviceIds.includes(selectedService.id),
  );

  const create = useMutation({
    mutationFn: () => {
      if (!serviceId) throw new Error("Choose a service.");
      if (!staffId) throw new Error("Choose a barber.");
      if (!customerName.trim()) throw new Error("Enter the customer's name.");
      if (customerPhone.trim() && !normalizeSriLankanPhone(customerPhone)) {
        throw new Error("Enter a valid Sri Lankan phone number, or leave it blank.");
      }
      const startsAt = startNow
        ? undefined
        : new Date(`${date}T${time}:00+05:30`).toISOString();
      return api.post<BookingResponse>(
        `/shops/${shopId}/bookings`,
        {
          serviceId,
          staffId,
          now: startNow ? true : undefined,
          startsAt,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim() || undefined,
          customerNote: customerNote.trim() || undefined,
        },
        { auth: true },
      );
    },
    onSuccess: (result) => {
      const token = result.booking.queueToken;
      toast.push({
        tone: "success",
        title: token ? `${token} added` : "Added to the book.",
        description: startNow
          ? "Walk-in joined today's queue."
          : "Appointment reserved.",
      });
      void queryClient.invalidateQueries({ queryKey: shopKeys.today(shopId) });
      void queryClient.invalidateQueries({ queryKey: ["shop", shopId, "bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["shop", shopId, "stats"] });
      navigate("/dashboard/today");
    },
    onError: (mutationError) => {
      setError(
        mutationError instanceof ApiError
          ? mutationError.message
          : mutationError instanceof Error
            ? mutationError.message
            : "Could not add the booking.",
      );
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title={startNow ? "Add a walk-in" : "Book an appointment"}
        description={
          startNow
            ? "Serve now — they join today's queue and get a W-### ticket."
            : "Reserve a future slot; they get an A-### ticket."
        }
      />

      {mode === "walkin" && !walkInsAllowed ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
          Walk-ins are turned off for this shop, so this will be saved as an
          appointment instead.
        </div>
      ) : null}

      {error ? <ErrorState message={error} /> : null}

      <Card className="p-5">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Service" required>
              <Select
                value={serviceId}
                onChange={(event) => setServiceId(event.target.value)}
              >
                {activeServices.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} · {service.durationMinutes} min
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Barber" required>
              <Select
                value={staffId}
                onChange={(event) => setStaffId(event.target.value)}
                disabled={isStaff}
              >
                {selectableStaff.map((barber) => (
                  <option key={barber.id} value={barber.id}>
                    {barber.displayName}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="rounded-xl border border-ink-100 bg-ink-50/40 p-3.5">
            <Toggle
              checked={startNow}
              onChange={setStartNow}
              label="Start now"
              description="Use this when the customer is already in the chair. They are marked as arrived."
            />
            {!startNow ? (
              <div className="mt-2 grid gap-3 border-t border-ink-100 pt-3 sm:grid-cols-2">
                <Field label="Date" required>
                  <Input
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                  />
                </Field>
                <Field label="Start time" hint="Asia/Colombo" required>
                  <Input
                    type="time"
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                  />
                </Field>
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Customer name" required>
              <Input
                placeholder="Amara Fernando"
                autoComplete="off"
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
              />
            </Field>
            <Field label="Phone" hint="Optional">
              <Input
                inputMode="tel"
                placeholder="077 123 4567"
                value={customerPhone}
                onChange={(event) => setCustomerPhone(event.target.value)}
              />
            </Field>
          </div>

          <Field label="Note" hint="Optional">
            <Textarea
              rows={2}
              placeholder="Anything the barber should know"
              value={customerNote}
              onChange={(event) => setCustomerNote(event.target.value)}
            />
          </Field>

          {selectedService ? (
            <p className="flex items-center gap-2 rounded-xl accent-soft px-3.5 py-2.5 text-xs text-ink-700">
              <ClockIcon size={14} /> {selectedService.durationMinutes} minutes ·{" "}
              {startNow
                ? "starting now"
                : `${date} at ${time}`}{" "}
              · pay at the shop
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button
              variant="accent"
              loading={create.isPending}
              onClick={() => {
                setError(null);
                create.mutate();
              }}
              disabled={!serviceId || !staffId}
            >
              <PlusIcon size={16} /> Add booking
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
