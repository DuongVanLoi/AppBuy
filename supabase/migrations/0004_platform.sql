-- VHFresh: phần gắn với nền tảng Supabase (kho ảnh, cập nhật tức thì, hẹn giờ).

-- Kho ảnh/video: ai cũng xem được, mỗi người chỉ tải lên thư mục mang mã tài khoản của mình.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 50 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;

drop policy if exists "VHFresh: tải lên thư mục của mình" on storage.objects;
create policy "VHFresh: tải lên thư mục của mình" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Để xóa ảnh của mình khi xóa tài khoản (muốn xóa thì phải liệt kê được).
drop policy if exists "VHFresh: xem thư mục của mình" on storage.objects;
create policy "VHFresh: xem thư mục của mình" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "VHFresh: xóa trong thư mục của mình" on storage.objects;
create policy "VHFresh: xóa trong thư mục của mình" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Cập nhật tức thì: app chỉ nghe bảng pings.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pings') then
    alter publication supabase_realtime add table public.pings;
  end if;
end $$;

-- Hẹn giờ: 5 phút một lần.
create extension if not exists pg_net; -- gửi thông báo đẩy
create extension if not exists pg_cron;
select cron.schedule('vhfresh-jobs', '*/5 * * * *', 'select private.run_due_jobs()');
