import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = "https://otsjwmovabacjwvmhalb.supabase.co";
const key = "sb_publishable_xRV7QFQJV5DJBdXjqUaafQ_PFXPScxB";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signedIn(email) {
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({
    email,
    password: "test123",
  });
  if (error) throw new Error(`sign-in failed for ${email}: ${error.message}`);
  return client;
}

async function listen(client, events) {
  const statuses = [];
  let resolveStatus;
  const subscribed = new Promise((resolve) => {
    resolveStatus = resolve;
  });
  const channel = client.channel("queue:platform", {
    config: { private: true, broadcast: { self: false } },
  });
  channel
    .on("broadcast", { event: "queue-updated" }, (msg) => {
      events.push(msg.payload);
    })
    .subscribe((status) => {
      if (statuses.at(-1) !== status) statuses.push(status);
      if (
        status === "SUBSCRIBED" ||
        status === "CHANNEL_ERROR" ||
        status === "TIMED_OUT"
      ) {
        resolveStatus(status);
      }
    });
  await Promise.race([subscribed, sleep(8000)]);
  return { channel, statuses };
}

async function createProbe(name) {
  const anon = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = `probe-${randomUUID()}`;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await anon.rpc("create_public_walkin", {
    p_slug: "ceylon-fade",
    p_service_id: null,
    p_staff_id: null,
    p_customer_name: name,
    p_customer_phone: "+94771234567",
    p_idempotency_key: randomUUID(),
    p_token_hash: tokenHash,
  });
  if (error) throw new Error(`probe RPC failed: ${error.message}`);
  return data?.id ?? data?.booking?.id ?? null;
}

const stamp = Date.now().toString().slice(-6);
const created = [];

const adminEvents = [];
const admin = await signedIn("test@gmail.com");
const adminSub = await listen(admin, adminEvents);
const adminName = `RT Admin Probe ${stamp}`;
created.push(await createProbe(adminName));
await sleep(4000);
console.log(
  JSON.stringify({
    who: "admin(test@gmail.com)",
    statuses: adminSub.statuses,
    events: adminEvents.length,
    eventPayloads: adminEvents.slice(0, 3),
    probe: adminName,
  }),
);

const ownerEvents = [];
const owner = await signedIn("testshop@gmail.com");
const ownerSub = await listen(owner, ownerEvents);
const ownerName = `RT Owner Probe ${stamp}`;
created.push(await createProbe(ownerName));
await sleep(4000);
console.log(
  JSON.stringify({
    who: "owner(testshop@gmail.com)",
    statuses: ownerSub.statuses,
    events: ownerEvents.length,
    probe: ownerName,
  }),
);

console.log(JSON.stringify({ createdIds: created }));
await Promise.allSettled([admin.removeChannel(adminSub.channel), owner.removeChannel(ownerSub.channel)]);
process.exit(0);
