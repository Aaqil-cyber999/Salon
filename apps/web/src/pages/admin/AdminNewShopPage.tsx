import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import type { ShopRecord } from "../../types";
import {
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  PageHeader,
  useToast,
} from "../../components/ui";
import { ChevronLeftIcon, GlobeIcon, PlusIcon } from "../../components/icons";

const defaults = {
  ownerEmail: "",
  name: "",
  slug: "",
  phone: "",
  city: "",
  addressLine: "",
  fee: "0",
};

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export default function AdminNewShopPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [form, setForm] = useState(defaults);
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestedSlug = useMemo(() => toSlug(form.name), [form.name]);
  const slug = slugTouched ? form.slug : suggestedSlug;
  const slugValid = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug);

  function update<K extends keyof typeof defaults>(
    key: K,
    value: (typeof defaults)[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const create = useMutation({
    mutationFn: () => {
      const fee = Number(form.fee || "0");
      if (!Number.isFinite(fee) || fee < 0) {
        throw new Error("Enter a valid appointment fee.");
      }
      return api.post<{ shop: ShopRecord }>(
        "/admin/shops",
        {
          name: form.name.trim(),
          slug,
          ownerEmail: form.ownerEmail.trim().toLowerCase(),
          phone: form.phone.trim() || null,
          city: form.city.trim() || null,
          addressLine: form.addressLine.trim() || null,
          timezone: "Asia/Colombo",
          currency: "LKR",
          appointmentFeeCents: Math.round(fee * 100),
        },
        { auth: true },
      );
    },
    onSuccess: (result) => {
      toast.push({ tone: "success", title: `${result.shop.name} created.` });
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      navigate(`/admin/shops/${result.shop.id}`);
    },
    onError: (caught) => {
      setError(
        caught instanceof ApiError
          ? caught.message
          : caught instanceof Error
            ? caught.message
            : "Could not create the shop.",
      );
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Create a shop"
        description="Set up a barbershop on behalf of an owner who has already signed in once."
        back={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back to shops"
            onClick={() => navigate("/admin/shops")}
          >
            <ChevronLeftIcon size={19} />
          </Button>
        }
      />

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          if (form.name.trim().length < 2) {
            setError("Enter the shop name.");
            return;
          }
          if (!slugValid) {
            setError("Use a link of 3–40 lowercase letters, numbers or hyphens.");
            return;
          }
          if (!form.ownerEmail.trim()) {
            setError("Enter the owner's email.");
            return;
          }
          create.mutate();
        }}
      >
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-ink-900">Owner</h2>
          <p className="mt-0.5 text-xs text-ink-500">
            The owner must have signed in to bookbarber.lk at least once so their
            profile exists.
          </p>
          <Field label="Owner email" className="mt-3" required>
            <Input
              type="email"
              placeholder="owner@example.com"
              autoComplete="off"
              value={form.ownerEmail}
              onChange={(event) => update("ownerEmail", event.target.value)}
            />
          </Field>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-ink-900">Shop</h2>
          <div className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Shop name" required>
                <Input
                  placeholder="Ceylon Fade Studio"
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                />
              </Field>
              <Field
                label="Public link"
                required
                hint={
                  <span className="inline-flex items-center gap-1">
                    <GlobeIcon size={12} /> /shop/{slug || "your-shop"}
                  </span>
                }
              >
                <Input
                  placeholder="ceylon-fade"
                  value={slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    update("slug", toSlug(event.target.value));
                  }}
                  onBlur={() => {
                    if (!slugTouched) update("slug", suggestedSlug);
                  }}
                />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone" hint="Optional">
                <Input
                  inputMode="tel"
                  placeholder="011 234 5678"
                  value={form.phone}
                  onChange={(event) => update("phone", event.target.value)}
                />
              </Field>
              <Field label="City" hint="Optional">
                <Input
                  placeholder="Colombo"
                  value={form.city}
                  onChange={(event) => update("city", event.target.value)}
                />
              </Field>
            </div>

            <Field label="Address" hint="Optional">
              <Input
                placeholder="12 Galle Road, Colombo 03"
                value={form.addressLine}
                onChange={(event) => update("addressLine", event.target.value)}
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Appointment fee"
                hint="LKR"
              >
                <Input
                  type="number"
                  min="0"
                  step="50"
                  value={form.fee}
                  onChange={(event) => update("fee", event.target.value)}
                />
              </Field>
              <Field label="Timezone">
                <Input value="Asia/Colombo" readOnly disabled />
              </Field>
            </div>

            <p className="rounded-xl bg-ink-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-500">
              The owner gets a barber profile automatically and can add services,
              hours and more barbers from their dashboard. Fees are collected at
              the shop; bookbarber.lk does not take online payments.
            </p>
          </div>
        </Card>

        {error ? <ErrorState message={error} /> : null}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate("/admin/shops")}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" loading={create.isPending}>
            <PlusIcon size={16} /> Create shop
          </Button>
        </div>
      </form>
    </div>
  );
}
