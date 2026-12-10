/* ---------------------------------------------------------------------------
 * Email templates for bookbarber.lk transactional mail.
 *
 * Pure functions only (no Deno APIs) so Node/Vitest can test them. All copy
 * that originates from customer input is HTML-escaped. Layout uses a single
 * 560px table with inline styles: no images, no external CSS, no web fonts.
 * ------------------------------------------------------------------------- */

export type OutboxPayload = {
  event?: string;
  audience?: string;
  reference?: string;
  shopName?: string;
  shopPhone?: string | null;
  shopCity?: string | null;
  timezone?: string;
  serviceName?: string;
  staffName?: string | null;
  startsAt?: string;
  status?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  fullName?: string | null;
};

export type OutboxRow = {
  id: string;
  kind: string;
  recipient_kind: string;
  recipient_email: string;
  payload: OutboxPayload;
  attempts: number;
};

export type EmailMessage = {
  subject: string;
  html: string;
  text: string;
};

const GREEN = "#147a5f";
const INK = "#171614";
const MUTED = "#6d6458";
const HAIRLINE = "#e7e2d8";
const CREAM = "#f7f3ec";
const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function appLink(appUrl: string, path: string): string {
  return `${appUrl.replace(/\/+$/, "")}${path}`;
}

function formatWhen(payload: OutboxPayload): string {
  if (!payload.startsAt) return "";
  const date = new Date(payload.startsAt);
  if (Number.isNaN(date.getTime())) return escapeHtml(payload.startsAt);
  try {
    return new Intl.DateTimeFormat("en-LK", {
      weekday: "short",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: payload.timezone || "Asia/Colombo",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function row(label: string, value: string, strong = false): string {
  if (!value) return "";
  return `<tr>
    <td style="padding:6px 0;color:${MUTED};font-size:13px;vertical-align:top;width:132px">${escapeHtml(label)}</td>
    <td style="padding:6px 0;color:${INK};font-size:13px;font-weight:${strong ? 600 : 400}">${value}</td>
  </tr>`;
}

export type EmailContent = {
  subject: string;
  title: string;
  intro: string;
  rows: string;
  ctaLabel: string;
  ctaUrl: string;
  footnote?: string;
};

export function renderLayout(content: EmailContent): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${CREAM}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${CREAM}">
  <tr>
    <td align="center" style="padding:28px 14px">
      <table role="presentation" width="560" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:560px;background:#fffdf8;border:1px solid ${HAIRLINE};border-radius:16px">
        <tr>
          <td style="padding:18px 24px;border-bottom:1px solid ${HAIRLINE};font-family:${FONT};font-size:17px;font-weight:600;letter-spacing:-0.02em;color:${INK}">
            <span style="color:${INK}">book</span><span style="color:${GREEN}">barber.lk</span>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 24px 8px;font-family:${FONT}">
            <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:600;color:${INK}">${escapeHtml(content.title)}</h1>
            <p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:${MUTED}">${escapeHtml(content.intro)}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:10px 24px 0;font-family:${FONT}">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid ${HAIRLINE}">
              ${content.rows}
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:18px 24px 6px;font-family:${FONT}">
            <table role="presentation" cellspacing="0" cellpadding="0" border="0">
              <tr>
                <td style="border-radius:10px;background:${GREEN}">
                  <a href="${escapeHtml(content.ctaUrl)}" style="display:inline-block;padding:12px 20px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px">${escapeHtml(content.ctaLabel)}</a>
                </td>
              </tr>
            </table>
            ${
              content.footnote
                ? `<p style="margin:14px 0 0;font-size:12px;line-height:1.55;color:${MUTED}">${escapeHtml(content.footnote)}</p>`
                : ""
            }
          </td>
        </tr>
        <tr>
          <td style="padding:18px 24px 22px;font-family:${FONT};font-size:11px;line-height:1.5;color:${MUTED};border-top:1px solid ${HAIRLINE}">
            Sent by bookbarber.lk. This is a transactional message about a booking; replies are not monitored.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function renderText(lines: string[]): string {
  return `${lines.filter(Boolean).join("\n")}\n\nSent by bookbarber.lk.`;
}

function whenText(payload: OutboxPayload): string {
  return formatWhen(payload);
}

function bookingDetailsRows(payload: OutboxPayload, audience: string): string {
  const rows: string[] = [];
  rows.push(row("Shop", escapeHtml(payload.shopName)));
  if (payload.shopCity) rows.push(row("Where", escapeHtml(payload.shopCity)));
  rows.push(row("Service", escapeHtml(payload.serviceName)));
  if (payload.staffName) rows.push(row("Barber", escapeHtml(payload.staffName)));
  rows.push(row("When", whenText(payload), true));
  if (payload.reference) rows.push(row("Reference", escapeHtml(payload.reference)));
  if (audience === "barber") {
    if (payload.customerName) rows.push(row("Customer", escapeHtml(payload.customerName)));
    if (payload.customerPhone)
      rows.push(row("Phone", escapeHtml(payload.customerPhone)));
  }
  if (payload.shopPhone) rows.push(row("Shop phone", escapeHtml(payload.shopPhone)));
  return rows.filter(Boolean).join("");
}

function bookingTextLines(payload: OutboxPayload, audience: string): string[] {
  const lines = [
    `${payload.shopName ?? ""}`,
    payload.serviceName ? `Service: ${payload.serviceName}` : "",
    payload.staffName ? `Barber: ${payload.staffName}` : "",
    payload.startsAt ? `When: ${whenText(payload)}` : "",
    payload.reference ? `Reference: ${payload.reference}` : "",
  ];
  if (audience === "barber") {
    if (payload.customerName) lines.push(`Customer: ${payload.customerName}`);
    if (payload.customerPhone) lines.push(`Phone: ${payload.customerPhone}`);
  }
  return lines;
}

export function renderEmail(row: OutboxRow, appUrl: string): EmailMessage {
  const p = row.payload ?? {};
  const audience = p.audience || row.recipient_kind;

  if (row.kind === "welcome") {
    const name = p.fullName ? escapeHtml(p.fullName) : "there";
    const subject = "Welcome to bookbarber.lk";
    const content: EmailContent = {
      subject,
      title: `Welcome, ${name}`,
      intro:
        "Your bookbarber.lk account is ready. Set up your shop, share your booking link and run today's queue from your dashboard.",
      rows: "",
      ctaLabel: "Open your dashboard",
      ctaUrl: appLink(appUrl, "/dashboard"),
      footnote: "If you did not create this account, you can ignore this email.",
    };
    return {
      subject,
      html: renderLayout(content),
      text: renderText([
        `Welcome, ${p.fullName ?? "there"}.`,
        "Your bookbarber.lk account is ready.",
        `Dashboard: ${appLink(appUrl, "/dashboard")}`,
      ]),
    };
  }

  const shop = p.shopName || "your barbershop";
  const isBarber = audience === "barber";
  const when = formatWhen(p);

  if (row.kind === "booking_created") {
    const pending = p.status === "pending";
    if (isBarber) {
      const subject = `New booking · ${p.customerName ?? "Customer"} · ${when}`;
      const content: EmailContent = {
        subject,
        title: "New booking",
        intro: `A new booking was just made at ${shop}.`,
        rows: bookingDetailsRows(p, "barber"),
        ctaLabel: "Open dashboard",
        ctaUrl: appLink(appUrl, "/dashboard/bookings"),
      };
      return {
        subject,
        html: renderLayout(content),
        text: renderText([
          `New booking at ${shop}.`,
          ...bookingTextLines(p, "barber"),
          `Dashboard: ${appLink(appUrl, "/dashboard/bookings")}`,
        ]),
      };
    }

    const subject = pending
      ? `Booking request received · ${shop} · ${when}`
      : `Booking confirmed · ${shop} · ${when}`;
    const content: EmailContent = {
      subject,
      title: pending ? "Your booking request is in" : "Your booking is confirmed",
      intro: pending
        ? `${shop} will review your request and confirm it shortly. You can check the status any time.`
        : `You're booked at ${shop}. Pay at the shop when you arrive.`,
      rows: bookingDetailsRows(p, "customer"),
      ctaLabel: "View your booking",
      ctaUrl: p.reference
        ? appLink(appUrl, `/find-booking?reference=${encodeURIComponent(p.reference)}`)
        : appLink(appUrl, "/find-booking"),
      footnote: `Need to change something? Open the booking link and choose reschedule or cancel. ${p.shopPhone ? `You can also call the shop on ${p.shopPhone}.` : ""}`,
    };
    return {
      subject,
      html: renderLayout(content),
      text: renderText([
        pending ? "Your booking request is in." : "Your booking is confirmed.",
        `Shop: ${shop}`,
        ...bookingTextLines(p, "customer"),
        `View: ${content.ctaUrl}`,
      ]),
    };
  }

  if (row.kind === "booking_confirmed") {
    const subject = `Your booking is confirmed · ${shop} · ${when}`;
    const content: EmailContent = {
      subject,
      title: "Your booking is confirmed",
      intro: `${shop} accepted your booking request. See you then.`,
      rows: bookingDetailsRows(p, "customer"),
      ctaLabel: "View your booking",
      ctaUrl: p.reference
        ? appLink(appUrl, `/find-booking?reference=${encodeURIComponent(p.reference)}`)
        : appLink(appUrl, "/find-booking"),
    };
    return {
      subject,
      html: renderLayout(content),
      text: renderText([
        "Your booking is confirmed.",
        ...bookingTextLines(p, "customer"),
        `View: ${content.ctaUrl}`,
      ]),
    };
  }

  if (row.kind === "booking_cancelled") {
    if (isBarber) {
      const subject = `Booking cancelled · ${p.customerName ?? "Customer"} · ${when}`;
      const content: EmailContent = {
        subject,
        title: "A customer cancelled",
        intro: `This booking at ${shop} was cancelled by the customer, so the slot is free again.`,
        rows: bookingDetailsRows(p, "barber"),
        ctaLabel: "Open dashboard",
        ctaUrl: appLink(appUrl, "/dashboard/bookings"),
      };
      return {
        subject,
        html: renderLayout(content),
        text: renderText([
          `A customer cancelled a booking at ${shop}.`,
          ...bookingTextLines(p, "barber"),
        ]),
      };
    }
    const subject = `Booking cancelled · ${shop} · ${when}`;
    const content: EmailContent = {
      subject,
      title: "Your booking is cancelled",
      intro: `Your booking at ${shop} has been cancelled. You're welcome to book a new time whenever you like.`,
      rows: bookingDetailsRows(p, "customer"),
      ctaLabel: "Book another time",
      ctaUrl: appLink(appUrl, "/"),
    };
    return {
      subject,
      html: renderLayout(content),
      text: renderText([
        `Your booking at ${shop} has been cancelled.`,
        ...bookingTextLines(p, "customer"),
        `Book again: ${content.ctaUrl}`,
      ]),
    };
  }

  if (row.kind === "booking_rescheduled") {
    if (isBarber) {
      const subject = `Booking updated · ${p.customerName ?? "Customer"} · ${when}`;
      const content: EmailContent = {
        subject,
        title: "A booking moved",
        intro: `The time or barber for this booking at ${shop} changed.`,
        rows: bookingDetailsRows(p, "barber"),
        ctaLabel: "Open dashboard",
        ctaUrl: appLink(appUrl, "/dashboard/bookings"),
      };
      return {
        subject,
        html: renderLayout(content),
        text: renderText([
          `A booking at ${shop} moved.`,
          ...bookingTextLines(p, "barber"),
        ]),
      };
    }
    const subject = `Booking updated · ${shop} · ${when}`;
    const content: EmailContent = {
      subject,
      title: "Your booking was updated",
      intro: `Here is the new time for your booking at ${shop}.`,
      rows: bookingDetailsRows(p, "customer"),
      ctaLabel: "View your booking",
      ctaUrl: p.reference
        ? appLink(appUrl, `/find-booking?reference=${encodeURIComponent(p.reference)}`)
        : appLink(appUrl, "/find-booking"),
    };
    return {
      subject,
      html: renderLayout(content),
      text: renderText([
        `Your booking at ${shop} was updated.`,
        ...bookingTextLines(p, "customer"),
        `View: ${content.ctaUrl}`,
      ]),
    };
  }

  const subject = `Update from ${shop}`;
  return {
    subject,
    html: renderLayout({
      subject,
      title: "Booking update",
      intro: `There is an update to a booking at ${shop}.`,
      rows: bookingDetailsRows(p, audience),
      ctaLabel: "Open bookbarber.lk",
      ctaUrl: appUrl,
    }),
    text: renderText([`Update from ${shop}.`, ...bookingTextLines(p, audience)]),
  };
}
