import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { StaffRecord } from "../../../types";
import { useActiveShopId } from "../../../lib/shop";
import {
  useServices,
  useShopHome,
  useStaff,
  shopKeys,
} from "../../../lib/dashboard";
import { api, ApiError } from "../../../lib/api";
import { useToast } from "../../../components/ui";

export type StaffDraft = {
  id?: string;
  displayName: string;
  photoUrl: string;
  isActive: boolean;
  serviceIds: string[];
  email: string;
  password: string;
};

const emptyDraft: StaffDraft = {
  displayName: "",
  photoUrl: "",
  isActive: true,
  serviceIds: [],
  email: "",
  password: "",
};

/** Owns the barber list, editor draft and the save mutation. */
export function useStaffEditor() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const staff = useStaff(shopId);
  const services = useServices(shopId);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<StaffDraft | null>(null);

  const isOwner = home.data?.membership.role === "owner";
  const list = staff.data?.staff ?? [];
  const serviceList = services.data?.services ?? [];

  function openNew() {
    setDraft({ ...emptyDraft });
  }

  function openEdit(barber: StaffRecord) {
    setDraft({
      id: barber.id,
      displayName: barber.displayName,
      photoUrl: barber.photoUrl ?? "",
      isActive: barber.isActive,
      serviceIds: barber.serviceIds,
      email: "",
      password: "",
    });
  }

  const save = useMutation({
    mutationFn: (input: StaffDraft) => {
      const displayName = input.displayName.trim();
      if (displayName.length < 2) throw new Error("Enter the barber's name.");
      const body: Record<string, unknown> = {
        displayName,
        photoUrl: input.photoUrl.trim() || null,
        isActive: input.isActive,
        serviceIds: input.serviceIds,
      };
      if (!input.id && input.email && input.password) {
        body.email = input.email.trim();
        body.password = input.password;
      }
      if (input.id) {
        return api.patch(`/shops/${shopId}/staff/${input.id}`, body, {
          auth: true,
        });
      }
      return api.post(`/shops/${shopId}/staff`, body, { auth: true });
    },
    onSuccess: () => {
      toast.push({ tone: "success", title: "Barber saved." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.staff(shopId) });
      setDraft(null);
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not save the barber",
        description:
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Try again.",
      }),
  });

  return {
    home,
    shopId,
    staff,
    isOwner,
    list,
    serviceList,
    draft,
    setDraft,
    openNew,
    openEdit,
    save,
  };
}

export type StaffEditor = ReturnType<typeof useStaffEditor>;
