import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { PublicShop } from "@barberbook/shared";
import { ApiError } from "../../../lib/api";
import { publicApi } from "../../../lib/public-api";
import { usePwaUpdateGuard } from "../../../lib/pwa-update";
import { upcomingDates } from "../../../lib/format";
import { useToast } from "../../../components/ui";
import {
  bookingDetailsSchema,
  type BookingDetailsForm,
} from "./booking-schema";

export type BookingStep = 1 | 2 | 3;

/**
 * Owns the public booking flow: selected service, barber, date, slot and the
 * create mutation. Keeping it in a hook lets the page render small sections
 * that all share the same state without prop-drilling callbacks.
 */
export function useShopBooking(slug: string, shop: PublicShop) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [step, setStep] = useState<BookingStep>(1);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [turnstileKey, setTurnstileKey] = useState(0);
  const idempotencyKey = useRef(crypto.randomUUID());

  const service = shop.services.find((entry) => entry.id === serviceId) ?? null;
  const dates = useMemo(() => upcomingDates(14), []);

  useEffect(() => {
    if (!serviceId && shop.services[0]) setServiceId(shop.services[0].id);
  }, [shop.services, serviceId]);

  useEffect(() => {
    if (!service || !staffId) return;
    if (!service.staffIds.includes(staffId)) setStaffId(null);
  }, [service, staffId]);

  const months = useMemo(
    () => [...new Set(dates.map((entry) => entry.slice(0, 7)))],
    [dates],
  );

  const daysQuery = useQuery({
    queryKey: ["public-days", slug, serviceId, staffId, months.join(",")],
    queryFn: async () => {
      const responses = await Promise.all(
        months.map((month) =>
          publicApi.getAvailabilityDays(slug, serviceId ?? "", month, staffId),
        ),
      );
      return new Set(responses.flatMap((response) => response.dates));
    },
    enabled: Boolean(slug && serviceId) && step === 2,
    staleTime: 20_000,
  });

  const available = daysQuery.data;

  useEffect(() => {
    if (!available) return;
    const first = dates.find((entry) => available.has(entry));
    if (!date || !available.has(date)) {
      setDate(first ?? dates[0] ?? "");
      setSlot(null);
    }
  }, [available, date, dates]);

  const slotsQuery = useQuery({
    queryKey: ["public-slots", slug, serviceId, staffId, date],
    queryFn: () =>
      publicApi.getAvailability(slug, serviceId ?? "", date, staffId),
    enabled: Boolean(slug && serviceId && date) && step === 2,
    staleTime: 10_000,
    placeholderData: (previous) => previous,
  });

  const form = useForm<BookingDetailsForm>({
    resolver: zodResolver(bookingDetailsSchema),
    defaultValues: {
      customerName: "",
      customerPhone: "",
      customerNote: "",
      consent: false as true,
    },
  });

  const create = useMutation({
    mutationFn: (values: BookingDetailsForm) => {
      if (!serviceId || !slot) throw new Error("Choose a service and time first.");
      return publicApi.createBooking(
        slug,
        {
          serviceId,
          staffId,
          startsAt: slot,
          customerName: values.customerName,
          customerPhone: values.customerPhone,
          customerNote: values.customerNote || undefined,
          turnstileToken,
        },
        idempotencyKey.current,
      );
    },
    onSuccess: (response) => {
      if (response.manageToken) {
        navigate(`/b/${response.manageToken}`, { state: { fresh: true } });
      } else {
        navigate(
          `/find-booking?reference=${encodeURIComponent(response.reference)}`,
        );
      }
    },
    onError: (error) => {
      const apiError = error instanceof ApiError ? error : null;
      toast.push({
        tone: "error",
        title: "We could not confirm that booking",
        description: apiError?.message ?? "Please try again.",
      });
      if (apiError?.code === "slot_unavailable") {
        setStep(2);
        setSlot(null);
        void queryClient.invalidateQueries({ queryKey: ["public-slots"] });
        void queryClient.invalidateQueries({ queryKey: ["public-days"] });
      }
      if (apiError?.code === "turnstile_failed") {
        setTurnstileKey((key) => key + 1);
      }
    },
  });

  /* Reloading the app would reset the service/time chosen in steps 1-2 and
   * throw away the customer's place in the booking flow. */
  usePwaUpdateGuard(step > 1 || create.isPending);

  const selectableStaff = shop.staff.filter((barber) => {
    const allowed = service?.staffIds ?? [];
    return allowed.length === 0 || allowed.includes(barber.id);
  });

  function scrollToBook() {
    document
      .getElementById("book")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function nextFromStepOne() {
    if (!serviceId) {
      toast.push({ tone: "error", title: "Pick a service first." });
      return;
    }
    setStep(2);
    setSlot(null);
  }

  function nextFromStepTwo() {
    if (!slot) {
      toast.push({ tone: "error", title: "Pick a time first." });
      return;
    }
    setStep(3);
  }

  function selectService(nextServiceId: string) {
    setServiceId(nextServiceId);
    setSlot(null);
  }

  function selectStaff(nextStaffId: string | null) {
    setStaffId(nextStaffId);
    setSlot(null);
  }

  function selectDate(next: string) {
    setDate(next);
    setSlot(null);
  }

  return {
    step,
    setStep,
    serviceId,
    service,
    staffId,
    selectableStaff,
    date,
    dates,
    available,
    daysQuery,
    slotsQuery,
    slot,
    setSlot,
    form,
    create,
    turnstileToken,
    setTurnstileToken,
    turnstileKey,
    scrollToBook,
    nextFromStepOne,
    nextFromStepTwo,
    selectService,
    selectStaff,
    selectDate,
  };
}

export type ShopBooking = ReturnType<typeof useShopBooking>;
