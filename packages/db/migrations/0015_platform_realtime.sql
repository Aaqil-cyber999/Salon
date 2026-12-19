-- Platform-wide realtime notifications.
--
-- Every queue-relevant write already broadcasts on the shop's own private
-- channel so its dashboard and public pages refresh. Superadmin screens watch
-- every shop, so the same trigger now also emits a copy on a platform topic.
-- The payload still carries only the shop id and a timestamp; each admin
-- screen refetches through its normal scoped queries.

create or replace function public.queue_broadcast()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop uuid;
  v_payload jsonb;
begin
  if tg_table_name = 'shops' then
    v_shop := coalesce(new.id, old.id);
  else
    v_shop := coalesce(new.shop_id, old.shop_id);
  end if;
  if v_shop is null then
    return null;
  end if;
  v_payload := jsonb_build_object('shopId', v_shop, 'updatedAt', clock_timestamp());
  perform realtime.send(v_payload, 'queue-updated', 'queue:' || v_shop::text, true);
  perform realtime.send(v_payload, 'queue-updated', 'queue:platform', true);
  return null;
end;
$$;

--> statement-breakpoint

-- Installed only where Supabase Realtime exists, so the disposable local
-- stacks keep working without a realtime schema.

do $platform_realtime_install$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'realtime' and p.proname = 'send'
  ) then
    drop trigger if exists shops_queue_broadcast_lifecycle on public.shops;
    create trigger shops_queue_broadcast_lifecycle
      after insert or delete on public.shops
      for each row execute function public.queue_broadcast();
  end if;

  -- Customers may listen to shop queue topics only. The platform topic is
  -- readable by platform admins alone, so other listeners never receive it.
  if to_regclass('realtime.messages') is not null then
    drop policy if exists queue_broadcast_read on realtime.messages;
    create policy queue_broadcast_read on realtime.messages
      for select to anon, authenticated
      using (
        realtime.messages.extension = 'broadcast'
        and (
          (realtime.topic() like 'queue:%' and realtime.topic() <> 'queue:platform')
          or (realtime.topic() = 'queue:platform' and public.static_is_admin())
        )
      );
  end if;
end;
$platform_realtime_install$;
