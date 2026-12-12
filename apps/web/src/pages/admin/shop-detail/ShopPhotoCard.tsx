import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ShopRecord } from "../../../types";
import { Button, Card, useToast } from "../../../components/ui";
import {
  CopyIcon,
  ImageIcon,
  TrashIcon,
  UploadIcon,
} from "../../../components/icons";
import { api, ApiError } from "../../../lib/api";
import { getSupabase, supabaseConfigured } from "../../../lib/supabase";

const BUCKET = "shop-photos";
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

function storagePathOf(url: string | null): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const index = url.indexOf(marker);
  return index === -1 ? null : decodeURIComponent(url.slice(index + marker.length));
}

/** Uploads the shop photo straight to Supabase Storage, then links its URL. */
export function ShopPhotoCard({ shop }: { shop: ShopRecord }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const save = useMutation({
    mutationFn: (logoUrl: string | null) =>
      api.patch(`/admin/shops/${shop.id}/photo`, { logoUrl }, { auth: true }),
    onSuccess: (_data, logoUrl) => {
      toast.push({
        tone: "success",
        title: logoUrl ? "Shop photo saved." : "Shop photo removed.",
      });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "shop", shop.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "shops"] });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not save the photo",
        description:
          error instanceof ApiError || error instanceof Error
            ? error.message
            : "Try again.",
      }),
  });

  async function upload(file: File) {
    const supabase = await getSupabase();
    if (!supabase) {
      toast.push({
        tone: "error",
        title: "Supabase Storage is not configured",
        description: "Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY first.",
      });
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.push({ tone: "error", title: "Pick an image file." });
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.push({
        tone: "error",
        title: "That photo is too large",
        description: "Use an image up to 5 MB.",
      });
      return;
    }

    setBusy(true);
    try {
      const extension =
        file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ||
        "jpg";
      const path = `${shop.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { cacheControl: "31536000", contentType: file.type });
      if (error) throw error;

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      await save.mutateAsync(data.publicUrl);

      const previous = storagePathOf(shop.logoUrl);
      if (previous) {
        void supabase.storage.from(BUCKET).remove([previous]);
      }
    } catch (error) {
      toast.push({
        tone: "error",
        title: "Upload failed",
        description:
          error instanceof Error ? error.message : "Try a different image.",
      });
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    const previous = storagePathOf(shop.logoUrl);
    void save.mutateAsync(null).then(async () => {
      const supabase = await getSupabase();
      if (previous && supabase) {
        void supabase.storage.from(BUCKET).remove([previous]);
      }
    });
  }

  function copyLink() {
    if (!shop.logoUrl) return;
    void navigator.clipboard
      .writeText(shop.logoUrl)
      .then(() => toast.push({ tone: "success", title: "Photo link copied." }))
      .catch(() =>
        toast.push({
          tone: "error",
          title: "Could not copy the link",
          description: "Select the link and copy it manually.",
        }),
      );
  }

  const working = busy || save.isPending;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-900">Shop photo</h2>
          <p className="mt-1 text-xs text-ink-500">
            Shown on the shop card and its public page. Uploads go straight to
            Supabase Storage.
          </p>
        </div>
        <span className="rounded-full border border-ink-200 bg-cream/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-500">
          {supabaseConfigured ? "Supabase Storage" : "Storage not configured"}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-ink-200 bg-cream">
          {shop.logoUrl ? (
            <img
              src={shop.logoUrl}
              alt={`${shop.name} photo`}
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon size={28} className="text-ink-300" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={working}
              disabled={!supabaseConfigured}
              onClick={() => fileRef.current?.click()}
            >
              <UploadIcon size={15} />
              {shop.logoUrl ? "Replace photo" : "Upload photo"}
            </Button>
            {shop.logoUrl ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={working}
                onClick={remove}
              >
                <TrashIcon size={15} /> Remove
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-ink-400">JPG, PNG or WebP · up to 5 MB</p>

          {shop.logoUrl ? (
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={shop.logoUrl}
                aria-label="Stored photo URL"
                className="h-9 min-w-0 flex-1 rounded-lg border border-ink-200 bg-paper px-2.5 font-mono text-[11px] text-ink-600 focus:outline-none"
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label="Copy photo URL"
                onClick={copyLink}
              >
                <CopyIcon size={15} />
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
    </Card>
  );
}
