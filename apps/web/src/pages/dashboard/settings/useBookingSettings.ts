import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useActiveShopId } from "../../../lib/shop";
import { useShopHome, shopKeys } from "../../../lib/dashboard";
import { api, ApiError } from "../../../lib/api";
import { useToast } from "../../../components/ui";
import {
  draftFromSettings,
  emptySettingsDraft,
  settingsPayload,
  type SettingsDraft,
} from "./draft";

/** Owns the booking-settings form state and the save mutation. */
export function useBookingSettings() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<SettingsDraft>(emptySettingsDraft);

  const isOwner = home.data?.membership.role === "owner";
  const settings = home.data?.settings;

  useEffect(() => {
    if (settings) setDraft(draftFromSettings(settings));
  }, [settings]);

  function update(patch: Partial<SettingsDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  const save = useMutation({
    mutationFn: () =>
      api.patch(`/shops/${shopId}/settings`, settingsPayload(draft), {
        auth: true,
      }),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Booking settings saved." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.home(shopId) });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not save the settings",
        description:
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Try again.",
      }),
  });

  return { shopId, home, isOwner, draft, update, save };
}

export type BookingSettings = ReturnType<typeof useBookingSettings>;
