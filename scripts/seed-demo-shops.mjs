/**
 * Idempotent extra demo shops for the public directory.
 * Run with: node scripts/seed-demo-shops.mjs
 */
import "dotenv/config";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, {
  prepare: false,
  max: 1,
  onnotice: () => undefined,
});

const shops = [
  {
    slug: "galle-road-cuts",
    name: "Galle Road Cuts",
    description:
      "Sharp fades and classic cuts on Galle Road since 2012. Walk-ins welcome, appointments preferred.",
    accentColor: "#B45309",
    addressLine: "412 Galle Road, Colombo 06",
    city: "Colombo",
    latitude: "6.890500",
    longitude: "79.856700",
    phone: "+94112555055",
    services: [
      { name: "Signature Cut", duration: 30, price: 250000 },
      { name: "Skin Fade", duration: 45, price: 300000 },
      { name: "Beard Sculpt", duration: 20, price: 120000 },
      { name: "Cut & Beard", duration: 60, price: 380000 },
    ],
    staff: ["Imran", "Faisal", "Tharindu"],
    weekdays: [1, 2, 3, 4, 5, 6],
    startMinute: 540,
    endMinute: 1140,
  },
  {
    slug: "kandy-hill-barbers",
    name: "Kandy Hill Barbers",
    description:
      "A quiet three-chair barbershop near the lake. Hot towel shaves and proper cuts.",
    accentColor: "#0F766E",
    addressLine: "18 Temple Street",
    city: "Kandy",
    latitude: "7.290600",
    longitude: "80.633700",
    phone: "+94812233445",
    services: [
      { name: "Classic Cut", duration: 30, price: 200000 },
      { name: "Hot Towel Shave", duration: 30, price: 150000 },
      { name: "Head Massage", duration: 15, price: 80000 },
    ],
    staff: ["Roshan", "Ajith"],
    weekdays: [2, 3, 4, 5, 6, 7],
    startMinute: 600,
    endMinute: 1200,
  },
  {
    slug: "negombo-fade-room",
    name: "Negombo Fade Room",
    description:
      "Beachside fades for the whole family. Kids cuts, beard lines and quick trims.",
    accentColor: "#7C3AED",
    addressLine: "77 Lewis Place",
    city: "Negombo",
    latitude: "7.208300",
    longitude: "79.835800",
    phone: "+94312234567",
    services: [
      { name: "Fade", duration: 40, price: 220000 },
      { name: "Kids Cut", duration: 25, price: 150000 },
      { name: "Beard Line-Up", duration: 15, price: 90000 },
    ],
    staff: ["Dilan"],
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    startMinute: 540,
    endMinute: 1080,
  },
];

for (const shop of shops) {
  const existing = await sql`SELECT id FROM shops WHERE slug = ${shop.slug}`;
  let shopId = existing[0]?.id;

  if (!shopId) {
    const inserted = await sql`
      INSERT INTO shops (
        slug, name, status, description, accent_color, address_line, city,
        latitude, longitude, phone, timezone, currency
      ) VALUES (
        ${shop.slug}, ${shop.name}, 'active', ${shop.description},
        ${shop.accentColor}, ${shop.addressLine}, ${shop.city},
        ${shop.latitude}, ${shop.longitude}, ${shop.phone},
        'Asia/Colombo', 'LKR'
      ) RETURNING id`;
    shopId = inserted[0].id;
  }

  await sql`
    INSERT INTO shop_settings (shop_id, booking_mode, slot_interval_minutes, min_notice_minutes, max_advance_days, buffer_minutes)
    VALUES (${shopId}, 'auto', 15, 60, 30, 5)
    ON CONFLICT (shop_id) DO NOTHING`;

  const serviceCount = await sql`
    SELECT count(*)::int AS n FROM services WHERE shop_id = ${shopId}`;
  if (serviceCount[0].n === 0) {
    for (const [index, service] of shop.services.entries()) {
      await sql`
        INSERT INTO services (shop_id, name, duration_minutes, price_cents, is_active, sort_order)
        VALUES (${shopId}, ${service.name}, ${service.duration}, ${service.price}, true, ${index})`;
    }
  }

  const staffCount = await sql`
    SELECT count(*)::int AS n FROM staff WHERE shop_id = ${shopId}`;
  if (staffCount[0].n === 0) {
    for (const [index, name] of shop.staff.entries()) {
      await sql`
        INSERT INTO staff (shop_id, display_name, is_active, sort_order)
        VALUES (${shopId}, ${name}, true, ${index})`;
    }
  }

  const linkCount = await sql`
    SELECT count(*)::int AS n FROM staff_services WHERE shop_id = ${shopId}`;
  if (linkCount[0].n === 0) {
    await sql`
      INSERT INTO staff_services (shop_id, staff_id, service_id)
      SELECT s.shop_id, s.id, sv.id
      FROM staff s CROSS JOIN services sv
      WHERE s.shop_id = ${shopId} AND sv.shop_id = ${shopId}
      ON CONFLICT DO NOTHING`;
  }

  const hoursCount = await sql`
    SELECT count(*)::int AS n FROM working_hours WHERE shop_id = ${shopId}`;
  if (hoursCount[0].n === 0) {
    for (const weekday of shop.weekdays) {
      await sql`
        INSERT INTO working_hours (shop_id, staff_id, weekday, start_minute, end_minute)
        VALUES (${shopId}, NULL, ${weekday}, ${shop.startMinute}, ${shop.endMinute})`;
    }
  }

  console.log(`shop ready: ${shop.slug}`);
}

await sql.end({ timeout: 5 });
