import { useRef, useState } from "react";
import { Button, useToast } from "../../../components/ui";
import { ImageIcon, TrashIcon, UploadIcon } from "../../../components/icons";
import { getSupabase, supabaseConfigured } from "../../../lib/supabase";

const BUCKET = "shop-photos";
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

function storagePathOf(url: string): string | null {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const index = url.indexOf(marker);
  return index === -1 ? null : decodeURIComponent(url.slice(index + marker.length));
}

/** Uploads a barber portrait to Storage and hands back its public URL. */
export function StaffPhotoField({
  photoUrl,
  shopId,
  onChange,
}: {
  photoUrl: string;
  shopId: string;
  onChange: (url: string) => void;
}) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const folder = `${shopId}/barbers/`;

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
      const path = `${folder}${crypto.randomUUID().slice(0, 12)}.${extension}`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { cacheControl: "31536000", contentType: file.type });
      if (error) throw error;

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      const previous = photoUrl ? storagePathOf(photoUrl) : null;
      onChange(data.publicUrl);
      if (previous?.startsWith(folder)) {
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

  async function remove() {
    const previous = photoUrl ? storagePathOf(photoUrl) : null;
    onChange("");
    if (previous?.startsWith(folder)) {
      const supabase = await getSupabase();
      if (supabase) void supabase.storage.from(BUCKET).remove([previous]);
    }
  }

  return (
    <div>
      <p className="text-sm font-medium text-ink-800">Photo</p>
      <p className="mt-0.5 text-xs text-ink-500">
        Shown on the booking page and your shop page.
      </p>
      <div className="mt-2 flex items-center gap-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-ink-200 bg-cream">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt="Barber photo"
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon size={20} className="text-ink-300" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={busy}
              disabled={!supabaseConfigured}
              onClick={() => fileRef.current?.click()}
            >
              <UploadIcon size={15} />
              {photoUrl ? "Replace photo" : "Upload photo"}
            </Button>
            {photoUrl ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void remove()}
              >
                <TrashIcon size={15} /> Remove
              </Button>
            ) : null}
          </div>
          <p className="mt-1.5 text-xs text-ink-400">JPG, PNG or WebP · up to 5 MB</p>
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
    </div>
  );
}
