const COLOMBO = "Asia/Colombo";

export function formatMoney(cents: number, currency = "LKR"): string {
  try {
    return new Intl.NumberFormat("en-LK", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(cents / 100);
  } catch {
    return `LKR ${Math.round(cents / 100).toLocaleString("en-LK")}`;
  }
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

export function localDateOf(date: Date | string, timeZone = COLOMBO): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

export function formatTime(date: Date | string, timeZone = COLOMBO): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-LK", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(value)
    .toLowerCase();
}

export function formatDate(
  date: Date | string,
  options: Intl.DateTimeFormatOptions = {},
  timeZone = COLOMBO,
): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-LK", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    ...options,
  }).format(value);
}

export function formatLongDate(date: Date | string, timeZone = COLOMBO): string {
  return formatDate(
    date,
    { weekday: "long", day: "numeric", month: "long", year: "numeric" },
    timeZone,
  );
}

export function formatDateTime(date: Date | string, timeZone = COLOMBO): string {
  return `${formatDate(date, {}, timeZone)} · ${formatTime(date, timeZone)}`;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** Local Colombo calendar dates for the next `count` days. */
export function upcomingDates(count: number, from = new Date()): string[] {
  const dates: string[] = [];
  for (let index = 0; index < count; index += 1) {
    dates.push(localDateOf(addDays(from, index)));
  }
  return dates;
}

export function relativeDay(date: Date | string, timeZone = COLOMBO): string {
  const target = localDateOf(date, timeZone);
  const today = localDateOf(new Date(), timeZone);
  const tomorrow = localDateOf(addDays(new Date(), 1), timeZone);
  if (target === today) return "Today";
  if (target === tomorrow) return "Tomorrow";
  return formatDate(date, { weekday: "long", day: "numeric", month: "short" }, timeZone);
}

export function dateLabel(isoDate: string, timeZone = COLOMBO): string {
  const parsed = new Date(`${isoDate}T12:00:00+05:30`);
  return formatDate(parsed, { weekday: "short", day: "numeric", month: "short" }, timeZone);
}

export function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function timeToMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function whatsappLink(phone: string | null, message: string): string {
  const digits = (phone ?? "").replace(/[^\d]/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function mapsLink(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
