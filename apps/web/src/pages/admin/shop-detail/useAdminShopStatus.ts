import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ShopRecord } from "../../../types";
import { api, ApiError } from "../../../lib/api";
import { useToast } from "../../../components/ui";

/** Pause/reactivate state and mutation for the admin shop detail screen. */
export function useAdminShopStatus(shopId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [statusOpen, setStatusOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  function open() {
    setReason("");
    setError(null);
    setStatusOpen(true);
  }

  const setStatus = useMutation({
    mutationFn: (status: "active" | "suspended") =>
      api.patch<{ shop: ShopRecord }>(
        `/admin/shops/${shopId}/status`,
        { status, reason: reason.trim() || undefined },
        { auth: true },
      ),
    onSuccess: (_result, status) => {
      toast.push({
        tone: "success",
        title: status === "suspended" ? "Shop paused." : "Shop is live.",
        description:
          status === "suspended"
            ? "The public booking page now shows a closed notice."
            : "The public booking page is available again.",
      });
      setStatusOpen(false);
      setReason("");
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      void queryClient.invalidateQueries({ queryKey: ["shop", shopId] });
    },
    onError: (caught) => {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not update the shop status.",
      );
    },
  });

  return {
    statusOpen,
    setStatusOpen,
    reason,
    setReason,
    error,
    setError,
    open,
    setStatus,
  };
}

export type AdminShopStatus = ReturnType<typeof useAdminShopStatus>;
