/**
 * Creates the shared test login (test@gmail.com) with platform-admin rights
 * and owner membership on the demo shop. Idempotent; run with:
 *   node scripts/create-test-account.mjs
 */
import "dotenv/config";
import postgres from "postgres";

const EMAIL = "test@gmail.com";
const PASSWORD = "test123";
const FULL_NAME = "Test Account";
const SHOP_SLUG = "ceylon-fade";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => undefined });

try {
  await sql.begin(async (tx) => {
    const [shop] = await tx`select id from shops where slug = ${SHOP_SLUG}`;
    if (!shop) throw new Error(`Shop ${SHOP_SLUG} not found`);

    let [user] = await tx`select id from auth.users where email = ${EMAIL}`;

    if (!user) {
      const [created] = await tx`
        insert into auth.users (
          instance_id, id, aud, role, email, encrypted_password,
          email_confirmed_at, created_at, updated_at,
          raw_app_meta_data, raw_user_meta_data,
          confirmation_token, recovery_token, email_change, email_change_token_new
        ) values (
          '00000000-0000-0000-0000-000000000000',
          gen_random_uuid(), 'authenticated', 'authenticated',
          ${EMAIL}, extensions.crypt(${PASSWORD}, extensions.gen_salt('bf')),
          now(), now(), now(),
          '{"provider":"email","providers":["email"]}'::jsonb,
          ${tx.json({ full_name: FULL_NAME })}::jsonb,
          '', '', '', ''
        )
        returning id`;
      user = created;
    } else {
      await tx`
        update auth.users
        set encrypted_password = extensions.crypt(${PASSWORD}, extensions.gen_salt('bf')),
            email_confirmed_at = coalesce(email_confirmed_at, now()),
            updated_at = now()
        where id = ${user.id}`;
    }

    await tx`
      update auth.users
      set raw_user_meta_data = ${tx.json({ full_name: FULL_NAME })}::jsonb,
          raw_app_meta_data = '{"provider":"email","providers":["email"]}'::jsonb
      where id = ${user.id}`;

    await tx`
      insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (
        ${user.id}, ${user.id},
        ${tx.json({ sub: user.id, email: EMAIL, email_verified: true, phone_verified: false })}::jsonb,
        'email', now(), now(), now()
      )
      on conflict (provider_id, provider) do nothing`;

    await tx`
      update auth.identities
      set identity_data = ${tx.json({ sub: user.id, email: EMAIL, email_verified: true, phone_verified: false })}::jsonb
      where user_id = ${user.id} and provider = 'email'`;

    await tx`
      insert into profiles (id, email, full_name)
      values (${user.id}, ${EMAIL}, ${FULL_NAME})
      on conflict (id) do update set email = excluded.email, full_name = coalesce(profiles.full_name, excluded.full_name)`;

    await tx`
      insert into platform_admins (user_id) values (${user.id})
      on conflict (user_id) do nothing`;

    await tx`
      insert into shop_members (shop_id, user_id, role, is_active)
      values (${shop.id}, ${user.id}, 'owner', true)
      on conflict (shop_id, user_id) do update set role = 'owner', is_active = true`;

    console.log(`OK ${EMAIL} -> platform admin + owner of ${SHOP_SLUG} (user ${user.id})`);
  });
} finally {
  await sql.end();
}
