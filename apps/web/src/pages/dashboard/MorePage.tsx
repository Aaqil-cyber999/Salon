import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { useActiveShop } from "../../lib/shop";
import { useMe } from "../../lib/shop";
import { useShopHome } from "../../lib/dashboard";
import { cn } from "../../lib/cn";
import { PageHeader } from "../../components/ui";
import {
  ChartIcon,
  ChevronRightIcon,
  ClockIcon,
  QrIcon,
  ScissorsIcon,
  SettingsIcon,
  ShareIcon,
  UserIcon,
  UsersIcon,
} from "../../components/icons";

type Entry = {
  to: string;
  label: string;
  description: string;
  icon: ReactNode;
};

export default function MorePage() {
  const { active } = useActiveShop();
  const me = useMe();
  const home = useShopHome(active?.shopId ?? "");
  const isOwner = home.data?.membership.role === "owner";

  const groups: Array<{ title: string; entries: Entry[] }> = [
    {
      title: "The shop",
      entries: [
        {
          to: "/dashboard/services",
          label: "Services & prices",
          description: "Durations, rates and what is bookable",
          icon: <ScissorsIcon size={18} />,
        },
        ...(isOwner
          ? [
              {
                to: "/dashboard/staff",
                label: "Barbers",
                description: "Who works here and what they cut",
                icon: <UsersIcon size={18} />,
              },
              {
                to: "/dashboard/customers",
                label: "Customers",
                description: "Your regulars and their history",
                icon: <UserIcon size={18} />,
              },
            ]
          : []),
      ],
    },
    {
      title: "Schedule",
      entries: [
        {
          to: "/dashboard/hours",
          label: "Working hours",
          description: "Opening times and barber shifts",
          icon: <ClockIcon size={18} />,
        },
        {
          to: "/dashboard/time-off",
          label: "Holidays & time off",
          description: "Close the shop or block a chair",
          icon: <ClockIcon size={18} />,
        },
      ],
    },
    {
      title: "Grow",
      entries: [
        {
          to: "/dashboard/stats",
          label: "Stats",
          description: "Revenue estimate and booking mix",
          icon: <ChartIcon size={18} />,
        },
        {
          to: "/dashboard/share",
          label: "Share & QR",
          description: "Your link, WhatsApp message and QR poster",
          icon: <ShareIcon size={18} />,
        },
      ],
    },
    ...(isOwner
      ? [
          {
            title: "Settings",
            entries: [
              {
                to: "/dashboard/profile",
                label: "Shop profile",
                description: "Address, contact and brand colour",
                icon: <UserIcon size={18} />,
              },
              {
                to: "/dashboard/settings",
                label: "Booking settings",
                description: "Approvals, notice, fees and cancellations",
                icon: <SettingsIcon size={18} />,
              },
            ],
          },
        ]
      : []),
    {
      title: "Account",
      entries: [
        {
          to: "/dashboard/account",
          label: "Account & security",
          description: "Sign out, switch shops and manage access",
          icon: <QrIcon size={18} />,
        },
        ...(me.data?.isPlatformAdmin
          ? [
              {
                to: "/admin",
                label: "Platform admin",
                description: "All shops, suspensions and platform stats",
                icon: <SettingsIcon size={18} />,
              },
            ]
          : []),
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="More"
        description={active ? active.shopName : "Shop tools"}
      />

      {!isOwner ? (
        <div className="rounded-2xl border border-ink-100 bg-paper px-4 py-3 text-xs leading-relaxed text-ink-500">
          You are signed in as a barber. Shop settings, customers and staff
          management are available to the owner.
        </div>
      ) : null}

      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-ink-400">
              {group.title}
            </h2>
            <div className="overflow-hidden rounded-2xl border border-ink-100 bg-paper">
              {group.entries.map((entry, index) => (
                <Link
                  key={entry.to}
                  to={entry.to}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3.5 transition hover:bg-ink-50/60",
                    index > 0 && "border-t border-ink-100",
                  )}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink-100 text-ink-600">
                    {entry.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink-950">
                      {entry.label}
                    </span>
                    <span className="block truncate text-xs text-ink-500">
                      {entry.description}
                    </span>
                  </span>
                  <ChevronRightIcon size={16} className="text-ink-300" />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      <p className="pb-2 text-center text-[11px] text-ink-400">
        BarberBook · built for Sri Lankan barbershops
      </p>
    </div>
  );
}
