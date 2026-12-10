import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  renderEmail,
  type OutboxPayload,
  type OutboxRow,
} from "./emails.ts";

const APP_URL = "https://bookbarber.lk/salon/";

const basePayload: OutboxPayload = {
  reference: "BB-7F3K2A",
  shopName: "Kandy Cuts",
  shopPhone: "+94 81 234 5678",
  shopCity: "Kandy",
  timezone: "Asia/Colombo",
  serviceName: "Signature fade",
  staffName: "Amara",
  startsAt: "2026-12-11T04:30:00.000Z",
  status: "confirmed",
  customerName: "Nuwan Perera",
  customerPhone: "+94771234567",
};

function row(
  kind: string,
  recipientKind: string,
  payload: Partial<OutboxPayload> = {},
): OutboxRow {
  return {
    id: "row-1",
    kind,
    recipient_kind: recipientKind,
    recipient_email: "someone@example.com",
    payload: { ...basePayload, ...payload },
    attempts: 0,
  };
}

describe("escapeHtml", () => {
  it("escapes markup characters", () => {
    expect(escapeHtml(`<script>alert("x") & 'y'</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;",
    );
  });

  it("renders null and undefined as empty", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
  });
});

describe("renderEmail — welcome", () => {
  it("greets the new owner and links to the dashboard", () => {
    const message = renderEmail(
      row("welcome", "shop_user", { fullName: "Dinithi" }),
      APP_URL,
    );
    expect(message.subject).toBe("Welcome to bookbarber.lk");
    expect(message.html).toContain("Welcome, Dinithi");
    expect(message.html).toContain('href="https://bookbarber.lk/salon/dashboard"');
    expect(message.text).toContain("https://bookbarber.lk/salon/dashboard");
  });

  it("falls back to a neutral greeting without a name", () => {
    const message = renderEmail(row("welcome", "shop_user"), APP_URL);
    expect(message.html).toContain("Welcome, there");
  });
});

describe("renderEmail — booking_created", () => {
  it("confirms a confirmed booking to the customer with details", () => {
    const message = renderEmail(row("booking_created", "customer"), APP_URL);
    expect(message.subject).toContain("Booking confirmed");
    expect(message.subject).toContain("Kandy Cuts");
    expect(message.html).toContain("Your booking is confirmed");
    expect(message.html).toContain("Signature fade");
    expect(message.html).toContain("Amara");
    expect(message.html).toContain("10:00");
    expect(message.html).toContain("BB-7F3K2A");
    expect(message.html).toContain(
      "https://bookbarber.lk/salon/find-booking?reference=BB-7F3K2A",
    );
    expect(message.text).toContain("Reference: BB-7F3K2A");
  });

  it("describes a pending booking as a request", () => {
    const message = renderEmail(
      row("booking_created", "customer", { status: "pending" }),
      APP_URL,
    );
    expect(message.subject).toContain("request received");
    expect(message.html).toContain("Your booking request is in");
  });

  it("notifies the barber with customer details", () => {
    const message = renderEmail(row("booking_created", "barber"), APP_URL);
    expect(message.subject).toContain("New booking");
    expect(message.subject).toContain("Nuwan Perera");
    expect(message.html).toContain("Customer");
    expect(message.html).toContain("+94771234567");
    expect(message.html).toContain("https://bookbarber.lk/salon/dashboard/bookings");
    expect(message.text).toContain("Customer: Nuwan Perera");
  });

  it("encodes the reference in the customer link", () => {
    const message = renderEmail(
      row("booking_created", "customer", { reference: "A&B 1" }),
      APP_URL,
    );
    expect(message.html).toContain("reference=A%26B%201");
  });
});

describe("renderEmail — status changes", () => {
  it("renders a customer cancellation with a rebook CTA", () => {
    const message = renderEmail(row("booking_cancelled", "customer"), APP_URL);
    expect(message.subject).toContain("Booking cancelled");
    expect(message.html).toContain("Your booking is cancelled");
    expect(message.html).toContain("https://bookbarber.lk/salon/");
    expect(message.text).toContain("Your booking at Kandy Cuts has been cancelled.");
  });

  it("renders a barber cancellation notice", () => {
    const message = renderEmail(row("booking_cancelled", "barber"), APP_URL);
    expect(message.html).toContain("A customer cancelled");
    expect(message.html).toContain("Nuwan Perera");
  });

  it("renders a reschedule for both audiences", () => {
    const customer = renderEmail(row("booking_rescheduled", "customer"), APP_URL);
    expect(customer.html).toContain("Your booking was updated");
    expect(customer.html).toContain("10:00");

    const barber = renderEmail(row("booking_rescheduled", "barber"), APP_URL);
    expect(barber.html).toContain("A booking moved");
    expect(barber.html).toContain("Nuwan Perera");
  });

  it("renders an approval confirmation", () => {
    const message = renderEmail(row("booking_confirmed", "customer"), APP_URL);
    expect(message.subject).toContain("Your booking is confirmed");
    expect(message.html).toContain("accepted your booking request");
  });

  it("falls back to a generic update for unknown kinds", () => {
    const message = renderEmail(row("booking_created_v2", "customer"), APP_URL);
    expect(message.subject).toBe("Update from Kandy Cuts");
  });
});

describe("renderEmail — safety", () => {
  it("escapes customer-supplied text in HTML but keeps it plain in text", () => {
    const evil = '<img src=x onerror="alert(1)">';
    const message = renderEmail(
      row("booking_created", "barber", { customerName: evil }),
      APP_URL,
    );
    expect(message.html).not.toContain("<img src=x");
    expect(message.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(message.text).toContain(evil);
  });

  it("escapes the shop name in subjects rendered into HTML", () => {
    const message = renderEmail(
      row("booking_created", "customer", { shopName: "<b>Evil</b> & Co" }),
      APP_URL,
    );
    expect(message.html).toContain("&lt;b&gt;Evil&lt;/b&gt; &amp; Co");
    expect(message.html).not.toContain("<b>Evil</b>");
  });

  it("uses the shop timezone for the appointment time", () => {
    const colombo = renderEmail(row("booking_created", "customer"), APP_URL);
    expect(colombo.html).toContain("10:00");
    const utc = renderEmail(
      row("booking_created", "customer", { timezone: "UTC" }),
      APP_URL,
    );
    expect(utc.html).toContain("4:30");
  });

  it("trims trailing slashes from the app URL", () => {
    const message = renderEmail(
      row("booking_confirmed", "customer"),
      "https://example.com/salon///",
    );
    expect(message.html).toContain("https://example.com/salon/find-booking?reference=");
    expect(message.html).not.toContain("salon///find-booking");
  });
});
