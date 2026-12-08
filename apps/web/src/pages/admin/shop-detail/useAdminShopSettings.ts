import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../../lib/api";
import { useToast } from "../../../components/ui";
import {
  draftFromSettings,
  settingsPayload,
  type SettingsDraft,
} from "../../dashboard/settings/draft";
import type { SettingsRecord } from "../../../types";

/** Platform-admin override of a shop's booking rules. */
export function useAdminShopSettings(shopId: string, settings: SettingsRecord) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<SettingsDraft>(() =>
    draftFromSettings(settings),
  );

  useEffect(() => {
    setDraft(draftFromSettings(settings));
  }, [settings]);

  function update(patch: Partial<SettingsDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  const save = useMutation({
    mutationFn: () =>
      api.patch(`/admin/shops/${shopId}/settings`, settingsPayload(draft), {
        auth: true,
      }),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Booking rules saved." });
      void queryClient.invalidateQueries({ queryKey: ["admin", "shop", shopId] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "shops"] });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not save the booking rules",
        description:
          error instanceof ApiError || error instanceof Error
            ? error.message
            : "Try again.",
      }),
  });

  return { draft, update, save };
}
