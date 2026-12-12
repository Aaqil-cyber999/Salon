import { useMemo, useState } from "react";
import type { AccountEntry } from "@barberbook/shared";
import { useActiveShopId } from "../../lib/shop";
import { useAccounts, useShopHome } from "../../lib/dashboard";
import {
  formatLongDate,
  formatMoney,
  formatTime,
  localDateOf,
} from "../../lib/format";
import { useI18n } from "../../lib/i18n";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Select,
  SkeletonList,
  StatCard,
} from "../../components/ui";
import { DownloadIcon, WalletIcon } from "../../components/icons";

type Preset = "today" | "week" | "month" | "lastMonth" | "custom";

export default function AccountsPage() {
  const { t } = useI18n();
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const timeZone = home.data?.shop.timezone ?? "Asia/Colombo";
  const currency = home.data?.shop.currency ?? "LKR";
  const isOwner = home.data?.membership.role === "owner";

  const today = localDateOf(new Date(), timeZone);
  const [from, setFrom] = useState(() => monthStart(today));
  const [to, setTo] = useState(today);
  const [preset, setPreset] = useState<Preset>("month");
  const [barberId, setBarberId] = useState("");
  const [showReport, setShowReport] = useState(false);

  const accounts = useAccounts(shopId, from, to);

  const entries = useMemo(() => {
    const list = accounts.data?.entries ?? [];
    return barberId
      ? list.filter((entry) => entry.staffId === barberId)
      : list;
  }, [accounts.data, barberId]);

  const barbers = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of accounts.data?.entries ?? []) {
      if (entry.staffId) {
        map.set(entry.staffId, entry.staffName ?? "Barber");
      }
    }
    return [...map.entries()];
  }, [accounts.data]);

  const totals = useMemo(() => {
    let charge = 0;
    let tips = 0;
    for (const entry of entries) {
      charge += entry.chargeCents;
      tips += entry.tipCents;
    }
    return {
      charge,
      tips,
      total: charge + tips,
      jobs: entries.length,
      average: entries.length ? Math.round((charge + tips) / entries.length) : 0,
    };
  }, [entries]);

  const groups = useMemo(() => {
    const map = new Map<string, AccountEntry[]>();
    for (const entry of entries) {
      const day = localStamp(entry.completedAt, timeZone).slice(0, 10);
      const list = map.get(day) ?? [];
      list.push(entry);
      map.set(day, list);
    }
    return [...map.entries()];
  }, [entries, timeZone]);

  const report = useMemo(() => {
    const byBarber = new Map<string, { jobs: number; total: number }>();
    const byService = new Map<string, { jobs: number; total: number }>();
    const byMethod = new Map<string, { jobs: number; total: number }>();
    for (const entry of entries) {
      const collected = entry.chargeCents + entry.tipCents;
      bump(byBarber, entry.staffName ?? t("Any barber"), collected);
      bump(byService, entry.serviceName, collected);
      bump(
        byMethod,
        entry.paymentMethod ? t(methodLabel(entry.paymentMethod)) : t("Not recorded"),
        collected,
      );
    }
    const rows = (map: Map<string, { jobs: number; total: number }>) =>
      [...map.entries()]
        .map(([label, value]) => ({ label, ...value }))
        .sort((a, b) => b.total - a.total);
    return {
      barbers: rows(byBarber),
      services: rows(byService),
      methods: rows(byMethod),
    };
  }, [entries, t]);

  function applyPreset(next: Preset) {
    setPreset(next);
    if (next === "today") {
      setFrom(today);
      setTo(today);
    } else if (next === "week") {
      setFrom(localDateOf(addDaysDate(new Date(), -6), timeZone));
      setTo(today);
    } else if (next === "month") {
      setFrom(monthStart(today));
      setTo(today);
    } else if (next === "lastMonth") {
      const first = monthStart(today);
      const previousEnd = localDateOf(addDaysDate(parseLocal(first), -1), timeZone);
      setFrom(monthStart(previousEnd));
      setTo(previousEnd);
    }
  }

  function exportCsv() {
    const header = [
      t("Completed"),
      t("Reference"),
      t("Customer"),
      t("Barber"),
      t("Service"),
      `${t("Charge")} (${currency})`,
      `${t("Tip")} (${currency})`,
      t("Method"),
      `${t("Total")} (${currency})`,
    ];
    const rows = entries.map((entry) => [
      localStamp(entry.completedAt, timeZone),
      entry.reference,
      entry.customerName,
      entry.staffName ?? "",
      entry.serviceName,
      rupees(entry.chargeCents),
      rupees(entry.tipCents),
      entry.paymentMethod ? methodLabel(entry.paymentMethod) : "",
      rupees(entry.totalCents),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");
    const blob = new Blob(["\ufeff" + csv], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `accounts-${home.data?.shop.slug ?? "shop"}-${from}_${to}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <PageHeader title={t("Accounts")} />
        <Card className="p-5 text-sm text-ink-500">
          {t("Accounts are available to the shop owner.")}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("Accounts")}
        description={t("Every completed job and what you collected.")}
        action={
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={exportCsv}
              disabled={entries.length === 0}
            >
              <DownloadIcon size={15} /> {t("Export CSV")}
            </Button>
            <Button
              size="sm"
              variant={showReport ? "primary" : "accent"}
              onClick={() => setShowReport((value) => !value)}
            >
              {showReport ? t("Hide report") : t("Report")}
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-end gap-2">
        <div className="inline-flex rounded-xl border border-ink-200 bg-paper p-1">
          {(
            [
              ["today", t("Today")],
              ["week", t("7 days")],
              ["month", t("This month")],
              ["lastMonth", t("Last month")],
            ] as Array<[Preset, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => applyPreset(value)}
              className={
                preset === value
                  ? "rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800"
                  : "rounded-lg px-3 py-1.5 text-xs font-medium text-ink-500 transition hover:text-ink-900"
              }
            >
              {label}
            </button>
          ))}
        </div>
        <label className="text-xs font-medium text-ink-500">
          {t("From")}
          <input
            type="date"
            value={from}
            max={to}
            onChange={(event) => {
              setPreset("custom");
              setFrom(event.target.value);
            }}
            className="ml-1 h-9 rounded-lg border border-ink-200 bg-paper px-2 text-sm text-ink-800"
          />
        </label>
        <label className="text-xs font-medium text-ink-500">
          {t("To")}
          <input
            type="date"
            value={to}
            min={from}
            onChange={(event) => {
              setPreset("custom");
              setTo(event.target.value);
            }}
            className="ml-1 h-9 rounded-lg border border-ink-200 bg-paper px-2 text-sm text-ink-800"
          />
        </label>
        {barbers.length > 1 ? (
          <label className="text-xs font-medium text-ink-500">
            {t("Barber")}
            <Select
              className="ml-1 h-9 w-auto text-xs"
              value={barberId}
              onChange={(event) => setBarberId(event.target.value)}
            >
              <option value="">{t("All barbers")}</option>
              {barbers.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
      </div>

      {accounts.isLoading ? (
        <SkeletonList rows={3} />
      ) : accounts.isError ? (
        <ErrorState
          message={t("Could not load the accounts.")}
          onRetry={() => void accounts.refetch()}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label={t("Collected")}
              value={formatMoney(totals.charge, currency)}
              hint={`${totals.jobs} ${t("jobs")}`}
              icon={<WalletIcon size={15} />}
            />
            <StatCard
              label={t("Tips")}
              value={formatMoney(totals.tips, currency)}
              hint={t("Gratuities")}
            />
            <StatCard
              label={t("Total in")}
              value={formatMoney(totals.total, currency)}
              hint={`${from} → ${to}`}
            />
            <StatCard
              label={t("Average ticket")}
              value={formatMoney(totals.average, currency)}
              hint={t("per job")}
            />
          </div>

          {showReport ? (
            <Card className="print-report space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                    {t("Income report")}
                  </p>
                  <h2 className="text-lg font-semibold text-ink-950">
                    {home.data?.shop.name ?? "Shop"} · {from} → {to}
                  </h2>
                  <p className="text-xs text-ink-400">
                    {t("All amounts in {currency}", { currency })}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="print-hide"
                  onClick={() => window.print()}
                >
                  {t("Print")}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <ReportFigure label={t("Collected")} value={formatMoney(totals.charge, currency)} />
                <ReportFigure label={t("Tips")} value={formatMoney(totals.tips, currency)} />
                <ReportFigure label={t("Total in")} value={formatMoney(totals.total, currency)} />
                <ReportFigure label={t("Jobs")} value={String(totals.jobs)} />
              </div>
              <ReportTable title={t("By barber")} rows={report.barbers} currency={currency} />
              <ReportTable title={t("By service")} rows={report.services} currency={currency} />
              <ReportTable title={t("By payment method")} rows={report.methods} currency={currency} />
              <p className="text-[11px] text-ink-400">
                {t("Generated {when} by bookbarber.lk", {
                  when: localStamp(new Date().toISOString(), timeZone),
                })}
              </p>
            </Card>
          ) : null}

          {groups.length === 0 ? (
            <EmptyState
              icon={<WalletIcon size={22} />}
              title={t("No completed jobs in this range")}
              description={t(
                "Finish a booking and enter the amount collected; it will appear here.",
              )}
            />
          ) : (
            <div className="surface overflow-hidden">
              {groups.map(([day, dayEntries]) => {
                const dayTotal = dayEntries.reduce(
                  (sum, entry) => sum + entry.totalCents,
                  0,
                );
                return (
                  <div key={day}>
                    <div className="flex items-center justify-between gap-2 border-b border-ink-100 bg-ink-50/70 px-4 py-2">
                      <span className="text-xs font-semibold text-ink-700">
                        {formatLongDate(dayEntries[0].completedAt, timeZone)}
                      </span>
                      <span className="text-xs text-ink-500">
                        {dayEntries.length} {t("jobs")} ·{" "}
                        <span className="font-semibold text-ink-800">
                          {formatMoney(dayTotal, currency)}
                        </span>
                      </span>
                    </div>
                    {dayEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center gap-3 border-b border-ink-100 px-4 py-3 last:border-b-0"
                      >
                        <div className="w-14 shrink-0 text-xs tabular-nums text-ink-500">
                          {formatTime(entry.completedAt, timeZone)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink-900">
                            {entry.customerName}
                          </p>
                          <p className="truncate text-xs text-ink-500">
                            {entry.serviceName}
                            {entry.staffName ? ` · ${entry.staffName}` : ""} ·{" "}
                            {entry.reference}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular-nums text-ink-950">
                            {formatMoney(entry.chargeCents, currency)}
                          </p>
                          <p className="text-[11px] text-ink-400">
                            {entry.tipCents > 0
                              ? `${t("tip")} ${formatMoney(entry.tipCents, currency)}`
                              : entry.paymentMethod
                                ? t(methodLabel(entry.paymentMethod))
                                : t("Not recorded")}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ReportFigure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-ink-100 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">
        {label}
      </p>
      <p className="text-sm font-semibold tabular-nums text-ink-950">{value}</p>
    </div>
  );
}

function ReportTable({
  title,
  rows,
  currency,
}: {
  title: string;
  rows: Array<{ label: string; jobs: number; total: number }>;
  currency: string;
}) {
  if (rows.length === 0) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-400">
        {title}
      </p>
      <div className="overflow-hidden rounded-xl border border-ink-100">
        {rows.map((row, index) => (
          <div
            key={row.label}
            className={
              index > 0
                ? "flex items-center justify-between gap-3 border-t border-ink-100 px-3 py-1.5 text-sm"
                : "flex items-center justify-between gap-3 px-3 py-1.5 text-sm"
            }
          >
            <span className="min-w-0 truncate text-ink-700">{row.label}</span>
            <span className="shrink-0 tabular-nums text-ink-500">
              {row.jobs} · {formatMoney(row.total, currency)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function bump(
  map: Map<string, { jobs: number; total: number }>,
  label: string,
  amount: number,
) {
  const current = map.get(label) ?? { jobs: 0, total: 0 };
  map.set(label, { jobs: current.jobs + 1, total: current.total + amount });
}

function methodLabel(method: string): string {
  if (method === "cash") return "Cash";
  if (method === "card") return "Card";
  if (method === "transfer") return "Transfer";
  return method;
}

function rupees(cents: number): string {
  return (cents / 100).toFixed(2);
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function localStamp(iso: string, timeZone: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString("en-CA", { timeZone });
  const time = date.toLocaleTimeString("en-GB", {
    timeZone,
    hour12: false,
  });
  return `${day} ${time}`;
}

function monthStart(day: string): string {
  return `${day.slice(0, 8)}01`;
}

function parseLocal(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date));
}

function addDaysDate(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}
