import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { StaffRecord } from "../../types";
import { useActiveShopId } from "../../lib/shop";
import {
  useServices,
  useShopHome,
  useStaff,
  shopKeys,
} from "../../lib/dashboard";
import { api, ApiError } from "../../lib/api";
import { cn } from "../../lib/cn";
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
  Toggle,
  useToast,
} from "../../components/ui";
import { EditIcon, PlusIcon, UsersIcon } from "../../components/icons";

type StaffDraft = {
  id?: string;
  displayName: string;
  photoUrl: string;
  isActive: boolean;
  serviceIds: string[];
};

const emptyDraft: StaffDraft = {
  displayName: "",
  photoUrl: "",
  isActive: true,
  serviceIds: [],
};

export default function StaffPage() {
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

  const save = useMutation({
    mutationFn: (input: StaffDraft) => {
      const displayName = input.displayName.trim();
      if (displayName.length < 2) throw new Error("Enter the barber's name.");
      const body = {
        displayName,
        photoUrl: input.photoUrl.trim() || null,
        isActive: input.isActive,
        serviceIds: input.serviceIds,
      };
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
          error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Try again.",
      }),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Barbers"
        description="Everyone who takes a chair, and the services they can do."
        action={
          isOwner ? (
            <Button variant="accent" size="sm" onClick={() => setDraft({ ...emptyDraft })}>
              <PlusIcon size={16} /> Add barber
            </Button>
          ) : undefined
        }
      />

      {!isOwner ? (
        <div className="rounded-2xl border border-ink-100 bg-paper px-4 py-3 text-xs text-ink-500">
          Only the shop owner can add or edit barbers.
        </div>
      ) : null}

      {staff.isLoading ? (
        <Card className="p-6 text-sm text-ink-500">Loading barbers…</Card>
      ) : staff.isError ? (
        <ErrorState
          message="Could not load barbers."
          onRetry={() => void staff.refetch()}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<UsersIcon size={22} />}
          title="No barbers yet"
          description="Add each person who works in the shop. You can assign services and manage their hours."
          action={
            isOwner ? (
              <Button variant="accent" size="sm" onClick={() => setDraft({ ...emptyDraft })}>
                <PlusIcon size={15} /> Add barber
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-2.5">
          {list.map((barber) => {
            const barberServices = serviceList.filter((service) =>
              barber.serviceIds.includes(service.id),
            );
            return (
              <Card key={barber.id} className="flex items-start gap-3 p-4">
                {barber.photoUrl ? (
                  <img
                    src={barber.photoUrl}
                    alt={barber.displayName}
                    className="h-11 w-11 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full accent-soft text-sm font-bold accent-text">
                    {barber.displayName
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase())
                      .join("")}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink-950">
                      {barber.displayName}
                    </p>
                    {barber.isActive ? (
                      <Badge tone="success">Active</Badge>
                    ) : (
                      <Badge tone="neutral">Inactive</Badge>
                    )}
                    {barber.memberId ? <Badge tone="info">Has login</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs text-ink-500">
                    {barberServices.length > 0
                      ? barberServices.map((service) => service.name).join(" · ")
                      : "All services (no restriction set)"}
                  </p>
                </div>
                {isOwner ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${barber.displayName}`}
                    onClick={() =>
                      setDraft({
                        id: barber.id,
                        displayName: barber.displayName,
                        photoUrl: barber.photoUrl ?? "",
                        isActive: barber.isActive,
                        serviceIds: barber.serviceIds,
                      })
                    }
                  >
                    <EditIcon size={17} />
                  </Button>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <Sheet
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? "Edit barber" : "Add a barber"}
        description="Customers can choose this person, or pick any barber."
        footer={
          draft ? (
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button
                variant="accent"
                loading={save.isPending}
                onClick={() => save.mutate(draft)}
              >
                Save barber
              </Button>
            </div>
          ) : null
        }
      >
        {draft ? (
          <div className="space-y-4">
            <Field label="Display name" required>
              <Input
                placeholder="Nuwan"
                value={draft.displayName}
                onChange={(event) =>
                  setDraft({ ...draft, displayName: event.target.value })
                }
              />
            </Field>
            <Field label="Photo URL" hint="Optional">
              <Input
                type="url"
                placeholder="https://…"
                value={draft.photoUrl}
                onChange={(event) =>
                  setDraft({ ...draft, photoUrl: event.target.value })
                }
              />
            </Field>

            <div>
              <p className="text-sm font-medium text-ink-800">Services</p>
              <p className="mt-0.5 text-xs text-ink-500">
                Leave everything unticked to let this barber take every service.
              </p>
              <div className="mt-2 grid gap-1.5">
                {serviceList.map((service) => {
                  const checked = draft.serviceIds.includes(service.id);
                  return (
                    <label
                      key={service.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition",
                        checked
                          ? "border-brand-300 bg-brand-50/50"
                          : "border-ink-200 bg-paper hover:border-ink-300",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-ink-300 accent-brand-600"
                        checked={checked}
                        onChange={(event) => {
                          const next = event.target.checked
                            ? [...draft.serviceIds, service.id]
                            : draft.serviceIds.filter((id) => id !== service.id);
                          setDraft({ ...draft, serviceIds: next });
                        }}
                      />
                      <span className="flex-1">
                        <span className="block font-medium text-ink-900">
                          {service.name}
                        </span>
                        <span className="block text-xs text-ink-400">
                          {service.durationMinutes} min
                        </span>
                      </span>
                      {!service.isActive ? (
                        <Badge tone="neutral">Hidden</Badge>
                      ) : null}
                    </label>
                  );
                })}
                {serviceList.length === 0 ? (
                  <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-500">
                    Add services first, then come back to assign them.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="rounded-xl border border-ink-100 px-3.5">
              <Toggle
                checked={draft.isActive}
                onChange={(value) => setDraft({ ...draft, isActive: value })}
                label="Taking bookings"
                description="Inactive barbers stay on past bookings but are removed from the booking page."
              />
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
