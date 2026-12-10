import type { BookingResponse } from "../../../types";

export function downloadIcs(
  booking: BookingResponse["booking"],
  reminderMinutes = 30,
) {
  const start = new Date(booking.startsAt);
  const end = new Date(booking.endsAt);
  const stamp = (date: Date) =>
    date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const location = [booking.shop.addressLine, booking.shop.city]
    .filter(Boolean)
    .join(", ");
  const alarm =
    reminderMinutes > 0
      ? [
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          `DESCRIPTION:${escapeIcs(`Reminder: ${booking.serviceName} at ${booking.shop.name} (${booking.reference})`)}`,
          `TRIGGER:-PT${reminderMinutes}M`,
          "END:VALARM",
        ]
      : [];
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//bookbarber.lk//Booking//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${booking.id}@barberbook.lk`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeIcs(`${booking.serviceName} at ${booking.shop.name}`)}`,
    `LOCATION:${escapeIcs(location)}`,
    `DESCRIPTION:${escapeIcs(`Booking ${booking.reference} with ${booking.staffName ?? "the shop"}. Pay at the shop.`)}`,
    ...alarm,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `barberbook-${booking.reference}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}
