import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ServiceRecord } from "../../../types";
import { useActiveShopId } from "../../../lib/shop";
import { useServices, useShopHome, shopKeys } from "../../../lib/dashboard";
import { api, ApiError } from "../../../lib/api";
import { useToast } from "../../../components/ui";

export type ServiceDraft = {
  id?: string;
  name: string;
  description: string;
  durationMinutes: string;
  price: string;
  fee: string;
  isActive: boolean;
};

const emptyDraft: ServiceDraft = {
  name: "",
  description: "",
  durationMinutes: "30",
  price: "",
  fee: "",
  isActive: true,
};

/** Owns the services list, the editor draft and the save/remove mutations. */
export function useServicesEditor() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const services = useServices(shopId);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ServiceDraft | null>(null);

  const isOwner = home.data?.membership.role === "owner";
  const currency = home.data?.shop.currency ?? "LKR";
  const list = services.data?.services ?? [];

  function openNew() {
    setDraft({ ...emptyDraft });
  }

  function openEdit(service: ServiceRecord) {
    setDraft({
      id: service.id,
      name: service.name,
      description: service.description ?? "",
      durationMinutes: String(service.durationMinutes),
      price: String(service.priceCents / 100),
      fee:
        service.appointmentFeeCents === null
          ? ""
          : String(service.appointmentFeeCents / 100),
      isActive: service.isActive,
    });
  }

  const save = useMutation({
    mutationFn: (input: ServiceDraft) => {
      const name = input.name.trim();
      const durationMinutes = Math.round(Number(input.durationMinutes));
      const priceCents = Math.round(Number(input.price) * 100);
      const feeCents =
        input.fee.trim() === "" ? null : Math.round(Number(input.fee) * 100);
      if (name.length < 2) throw new Error("Give the service a name.");
      if (!Number.isFinite(durationMinutes) || durationMinutes < 5) {
        throw new Error("Duration must be at least 5 minutes.");
      }
      if (!Number.isFinite(priceCents) || priceCents < 0) {
        throw new Error("Enter a price in LKR.");
      }
      if (feeCents !== null && (!Number.isFinite(feeCents) || feeCents < 0)) {
        throw new Error("Enter a booking fee in LKR, or leave it empty.");
      }
      const body = {
        name,
        description: input.description.trim() || null,
        durationMinutes,
        priceCents,
        appointmentFeeCents: feeCents,
        isActive: input.isActive,
      };
      if (input.id) {
        return api.patch(`/shops/${shopId}/services/${input.id}`, body, {
          auth: true,
        });
      }
      return api.post(`/shops/${shopId}/services`, body, { auth: true });
    },
    onSuccess: () => {
      toast.push({ tone: "success", title: "Services updated." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.services(shopId) });
      void queryClient.invalidateQueries({ queryKey: shopKeys.staff(shopId) });
      setDraft(null);
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not save the service",
        description:
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Try again.",
      }),
  });

  const remove = useMutation({
    mutationFn: (service: ServiceRecord) =>
      api.delete<{ ok: boolean; deactivated: boolean }>(
        `/shops/${shopId}/services/${service.id}`,
        { auth: true },
      ),
    onSuccess: (result) => {
      toast.push({
        tone: "success",
        title: result.deactivated ? "Service deactivated." : "Service removed.",
        description: result.deactivated
          ? "It stays attached to past bookings but is no longer bookable."
          : undefined,
      });
      void queryClient.invalidateQueries({ queryKey: shopKeys.services(shopId) });
      void queryClient.invalidateQueries({ queryKey: shopKeys.staff(shopId) });
      setDraft(null);
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not remove the service",
        description: error instanceof ApiError ? error.message : "Try again.",
      }),
  });

  return {
    home,
    services,
    isOwner,
    currency,
    list,
    draft,
    setDraft,
    openNew,
    openEdit,
    save,
    remove,
  };
}

export type ServicesEditor = ReturnType<typeof useServicesEditor>;
