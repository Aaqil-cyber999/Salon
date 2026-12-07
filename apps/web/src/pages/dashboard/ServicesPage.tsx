import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ServiceRecord } from "../../types";
import { useActiveShopId } from "../../lib/shop";
import { useServices, useShopHome, shopKeys } from "../../lib/dashboard";
import { api, ApiError } from "../../lib/api";
import { formatMoney } from "../../lib/format";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Sheet,
  Textarea,
  Toggle,
  useToast,
} from "../../components/ui";
import { ClockIcon, EditIcon, PlusIcon, ScissorsIcon } from "../../components/icons";

type ServiceDraft = {
  id?: string;
  name: string;
  description: string;
  durationMinutes: string;
  price: string;
  isActive: boolean;
};

const emptyDraft: ServiceDraft = {
  name: "",
  description: "",
  durationMinutes: "30",
  price: "",
  isActive: true,
};

export default function ServicesPage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const services = useServices(shopId);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ServiceDraft | null>(null);

  const isOwner = home.data?.membership.role === "owner";
  const currency = home.data?.shop.currency ?? "LKR";
  const list = services.data?.services ?? [];

  const save = useMutation({
    mutationFn: (input: ServiceDraft) => {
      const name = input.name.trim();
      const durationMinutes = Math.round(Number(input.durationMinutes));
      const priceCents = Math.round(Number(input.price) * 100);
      if (name.length < 2) throw new Error("Give the service a name.");
      if (!Number.isFinite(durationMinutes) || durationMinutes < 5) {
        throw new Error("Duration must be at least 5 minutes.");
      }
      if (!Number.isFinite(priceCents) || priceCents < 0) {
        throw new Error("Enter a price in LKR.");
      }
      const body = {
        name,
        description: input.description.trim() || null,
        durationMinutes,
        priceCents,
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
          error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Try again.",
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
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not remove the service",
        description: error instanceof ApiError ? error.message : "Try again.",
      }),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Services & prices"
        description="What customers can book, how long it takes and what it costs."
        action={
          isOwner ? (
            <Button variant="accent" size="sm" onClick={() => setDraft({ ...emptyDraft })}>
              <PlusIcon size={16} /> Add service
            </Button>
          ) : undefined
        }
      />

      {!isOwner ? (
        <div className="rounded-2xl border border-ink-100 bg-paper px-4 py-3 text-xs text-ink-500">
          Only the shop owner can change services and prices.
        </div>
      ) : null}

      {services.isLoading ? (
        <Card className="p-6 text-sm text-ink-500">Loading services…</Card>
      ) : services.isError ? (
        <ErrorState
          message="Could not load services."
          onRetry={() => void services.refetch()}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<ScissorsIcon size={22} />}
          title="No services yet"
          description="Add your first service — a haircut, beard trim or full package — so customers can book."
          action={
            isOwner ? (
              <Button variant="accent" size="sm" onClick={() => setDraft({ ...emptyDraft })}>
                <PlusIcon size={15} /> Add service
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-2.5">
          {list.map((service) => (
            <Card key={service.id} className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink-950">{service.name}</p>
                    {service.isActive ? (
                      <Badge tone="success">Bookable</Badge>
                    ) : (
                      <Badge tone="neutral">Hidden</Badge>
                    )}
                  </div>
                  {service.description ? (
                    <p className="mt-1 text-sm leading-relaxed text-ink-500">
                      {service.description}
                    </p>
                  ) : null}
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                    <span className="inline-flex items-center gap-1">
                      <ClockIcon size={13} /> {service.durationMinutes} min
                    </span>
                    <span className="font-semibold text-ink-800">
                      {formatMoney(service.priceCents, currency)}
                    </span>
                    {service.appointmentFeeCents !== null ? (
                      <span>
                        + {formatMoney(service.appointmentFeeCents, currency)} fee
                      </span>
                    ) : null}
                  </p>
                </div>
                {isOwner ? (
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${service.name}`}
                      onClick={() =>
                        setDraft({
                          id: service.id,
                          name: service.name,
                          description: service.description ?? "",
                          durationMinutes: String(service.durationMinutes),
                          price: String(service.priceCents / 100),
                          isActive: service.isActive,
                        })
                      }
                    >
                      <EditIcon size={17} />
                    </Button>
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Sheet
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? "Edit service" : "New service"}
        description="Customers see this on your booking page."
        footer={
          draft ? (
            <div className="flex gap-2">
              {draft.id ? (
                <Button
                  variant="ghost"
                  className="text-danger-600 hover:bg-danger-50"
                  loading={remove.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Remove this service? Past bookings keep their details.",
                      )
                    ) {
                      const service = list.find((entry) => entry.id === draft.id);
                      if (service) remove.mutate(service);
                    }
                  }}
                >
                  Remove
                </Button>
              ) : null}
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button
                  variant="accent"
                  loading={save.isPending}
                  onClick={() => (draft ? save.mutate(draft) : undefined)}
                >
                  Save service
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {draft ? (
          <div className="space-y-4">
            <Field label="Service name" required>
              <Input
                placeholder="Skin fade"
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
            </Field>
            <Field label="Description" hint="Optional">
              <Textarea
                rows={2}
                placeholder="Sharp fade, clean finish, hot towel."
                value={draft.description}
                onChange={(event) =>
                  setDraft({ ...draft, description: event.target.value })
                }
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Duration" hint="Minutes" required>
                <Input
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  value={draft.durationMinutes}
                  onChange={(event) =>
                    setDraft({ ...draft, durationMinutes: event.target.value })
                  }
                />
              </Field>
              <Field label="Price" hint={currency} required>
                <Input
                  type="number"
                  min={0}
                  step={50}
                  placeholder="2500"
                  value={draft.price}
                  onChange={(event) =>
                    setDraft({ ...draft, price: event.target.value })
                  }
                />
              </Field>
            </div>
            <div className="rounded-xl border border-ink-100 px-3.5">
              <Toggle
                checked={draft.isActive}
                onChange={(value) => setDraft({ ...draft, isActive: value })}
                label="Bookable online"
                description="Turn off to keep the service in your history without showing it to customers."
              />
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
