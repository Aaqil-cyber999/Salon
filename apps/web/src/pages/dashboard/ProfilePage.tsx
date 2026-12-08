import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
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
  Textarea,
  useToast,
} from "../../components/ui";
import { CopyIcon, MapPinIcon } from "../../components/icons";

type Draft = {
  name: string;
  description: string;
  addressLine: string;
  city: string;
  phone: string;
  whatsappNumber: string;
  accentColor: string;
  logoUrl: string;
  timezone: string;
};

const empty: Draft = {
  name: "",
  description: "",
  addressLine: "",
  city: "",
  phone: "",
  whatsappNumber: "",
  accentColor: "#147A5F",
  logoUrl: "",
  timezone: "Asia/Colombo",
};

export default function ProfilePage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(empty);

  const isOwner = home.data?.membership.role === "owner";
  const shop = home.data?.shop;

  useEffect(() => {
    if (!shop) return;
    setDraft({
      name: shop.name,
      description: shop.description ?? "",
      addressLine: shop.addressLine ?? "",
      city: shop.city ?? "",
      phone: shop.phone ?? "",
      whatsappNumber: shop.whatsappNumber ?? "",
      accentColor: shop.accentColor ?? "#147A5F",
      logoUrl: shop.logoUrl ?? "",
      timezone: shop.timezone,
    });
  }, [shop]);

  const save = useMutation({
    mutationFn: () => {
      if (draft.name.trim().length < 2) throw new Error("Enter the shop name.");
      if (!/^#[0-9a-fA-F]{6}$/.test(draft.accentColor)) {
        throw new Error("Pick a valid brand colour.");
      }
      return api.patch(
        `/shops/${shopId}`,
        {
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          addressLine: draft.addressLine.trim() || null,
          city: draft.city.trim() || null,
          phone: draft.phone.trim() || null,
          whatsappNumber: draft.whatsappNumber.trim() || null,
          accentColor: draft.accentColor,
          logoUrl: draft.logoUrl.trim() || null,
          timezone: draft.timezone.trim() || "Asia/Colombo",
        },
        { auth: true },
      );
    },
    onSuccess: () => {
      toast.push({ tone: "success", title: "Shop profile saved." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.home(shopId) });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not save the profile",
        description:
          error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Try again.",
      }),
  });

  const publicUrl = shop ? `${window.location.origin}/shop/${shop.slug}` : "";

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <PageHeader title="Shop profile" />
        <Card className="p-5 text-sm text-ink-500">
          Only the shop owner can edit the shop profile.
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Shop profile"
        description="What customers see at the top of your booking page."
        action={
          <Button
            variant="accent"
            size="sm"
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            Save changes
          </Button>
        }
      />

      {home.isError ? (
        <ErrorState
          message="Could not load the shop."
          onRetry={() => void home.refetch()}
        />
      ) : null}

      <Card className="p-5">
        <div className="grid gap-4">
          <Field label="Shop name" required>
            <Input
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </Field>
          <Field label="Short description" hint="Shown under the name">
            <Textarea
              rows={3}
              placeholder="A calm, modern barbershop in Colombo 05."
              value={draft.description}
              onChange={(event) =>
                setDraft({ ...draft, description: event.target.value })
              }
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Address line">
              <Input
                placeholder="45 Jawatte Road"
                value={draft.addressLine}
                onChange={(event) =>
                  setDraft({ ...draft, addressLine: event.target.value })
                }
              />
            </Field>
            <Field label="City">
              <Input
                placeholder="Colombo 05"
                value={draft.city}
                onChange={(event) => setDraft({ ...draft, city: event.target.value })}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Phone" hint="Displayed on the page">
              <Input
                inputMode="tel"
                placeholder="+94 11 234 5678"
                value={draft.phone}
                onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
              />
            </Field>
            <Field label="WhatsApp number" hint="Used for chat links">
              <Input
                inputMode="tel"
                placeholder="+94 77 123 4567"
                value={draft.whatsappNumber}
                onChange={(event) =>
                  setDraft({ ...draft, whatsappNumber: event.target.value })
                }
              />
            </Field>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-900">Branding</h2>
        <div className="mt-3 grid gap-4">
          <Field label="Accent colour" hint="Buttons and highlights">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={draft.accentColor}
                onChange={(event) =>
                  setDraft({ ...draft, accentColor: event.target.value })
                }
                className="h-11 w-14 cursor-pointer rounded-xl border border-ink-200 bg-paper p-1"
                aria-label="Accent colour picker"
              />
              <Input
                value={draft.accentColor}
                onChange={(event) =>
                  setDraft({ ...draft, accentColor: event.target.value })
                }
                className="max-w-[140px] font-mono uppercase"
              />
              <span
                className="h-11 flex-1 rounded-xl"
                style={{ backgroundColor: draft.accentColor }}
                aria-hidden="true"
              />
            </div>
          </Field>
          <Field label="Logo URL" hint="Square image works best">
            <Input
              type="url"
              placeholder="https://…"
              value={draft.logoUrl}
              onChange={(event) => setDraft({ ...draft, logoUrl: event.target.value })}
            />
          </Field>
          <Field label="Timezone">
            <Input
              value={draft.timezone}
              onChange={(event) =>
                setDraft({ ...draft, timezone: event.target.value })
              }
            />
          </Field>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-900">Your booking link</h2>
        <p className="mt-1 text-xs text-ink-500">
          Share this link on Instagram, WhatsApp or a QR code.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input readOnly value={publicUrl} className="font-mono text-xs" />
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                void navigator.clipboard
                  .writeText(publicUrl)
                  .then(() =>
                    toast.push({ tone: "success", title: "Link copied." }),
                  )
                  .catch(() =>
                    toast.push({
                      tone: "error",
                      title: "Could not copy the link",
                      description: "Select the link and copy it manually.",
                    }),
                  );
              }}
            >
              <CopyIcon size={15} /> Copy
            </Button>
            <Link to={`/shop/${shop?.slug ?? ""}`} target="_blank">
              <Button variant="ghost">
                <MapPinIcon size={15} /> View
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button
          variant="accent"
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          Save profile
        </Button>
      </div>
    </div>
  );
}
