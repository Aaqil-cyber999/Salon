drop policy if exists "shop_photos_owner_insert" on storage.objects;
--> statement-breakpoint
drop policy if exists "shop_photos_owner_update" on storage.objects;
--> statement-breakpoint
drop policy if exists "shop_photos_owner_delete" on storage.objects;

-- Shop owners may upload barber portraits into the public shop-photos bucket
-- under their own shop folder: <shop_id>/barbers/<file>.
-- Platform admins keep their existing bucket-wide policies.

create policy "shop_photos_owner_insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'shop-photos'
  and exists (
    select 1
    from public.shop_members m
    where m.user_id = auth.uid()
      and m.is_active
      and m.role = 'owner'
      and m.shop_id::text = split_part(objects.name, '/', 1)
      and split_part(objects.name, '/', 2) = 'barbers'
  )
);

--> statement-breakpoint

create policy "shop_photos_owner_update"
on storage.objects for update to authenticated
using (
  bucket_id = 'shop-photos'
  and exists (
    select 1
    from public.shop_members m
    where m.user_id = auth.uid()
      and m.is_active
      and m.role = 'owner'
      and m.shop_id::text = split_part(objects.name, '/', 1)
      and split_part(objects.name, '/', 2) = 'barbers'
  )
)
with check (
  bucket_id = 'shop-photos'
  and exists (
    select 1
    from public.shop_members m
    where m.user_id = auth.uid()
      and m.is_active
      and m.role = 'owner'
      and m.shop_id::text = split_part(objects.name, '/', 1)
      and split_part(objects.name, '/', 2) = 'barbers'
  )
);

--> statement-breakpoint

create policy "shop_photos_owner_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'shop-photos'
  and exists (
    select 1
    from public.shop_members m
    where m.user_id = auth.uid()
      and m.is_active
      and m.role = 'owner'
      and m.shop_id::text = split_part(objects.name, '/', 1)
      and split_part(objects.name, '/', 2) = 'barbers'
  )
);
