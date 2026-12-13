-- 場地圖底圖：在 Supabase SQL Editor 執行一次即可（可重複執行）

-- 1. 存底圖設定（網址、透明度、縮放、X、Y）的欄位
alter table public.weddings
  add column if not exists floor_bg jsonb;

-- 2. 存放上傳底圖的公開 Bucket（賓客查桌位頁要能讀到圖片）
insert into storage.buckets (id, name, public)
values ('floor-maps', 'floor-maps', true)
on conflict (id) do update set public = true;

-- 3. 只有該場婚禮的擁有者可以上傳／修改／刪除（資料夾名稱 = 婚禮 id）
drop policy if exists "floor-maps owner insert" on storage.objects;
drop policy if exists "floor-maps owner select" on storage.objects;
drop policy if exists "floor-maps owner update" on storage.objects;
drop policy if exists "floor-maps owner delete" on storage.objects;

create policy "floor-maps owner insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'floor-maps'
    and exists (select 1 from public.weddings w
                where w.owner_id = auth.uid()
                  and w.id::text = (storage.foldername(name))[1])
  );

create policy "floor-maps owner select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'floor-maps'
    and exists (select 1 from public.weddings w
                where w.owner_id = auth.uid()
                  and w.id::text = (storage.foldername(name))[1])
  );

create policy "floor-maps owner update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'floor-maps'
    and exists (select 1 from public.weddings w
                where w.owner_id = auth.uid()
                  and w.id::text = (storage.foldername(name))[1])
  );

create policy "floor-maps owner delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'floor-maps'
    and exists (select 1 from public.weddings w
                where w.owner_id = auth.uid()
                  and w.id::text = (storage.foldername(name))[1])
  );

-- 注意：賓客查桌位頁透過 Edge Function「seat-lookup」取資料。
-- 該函式的回傳要多帶 floor_bg（例如 select 時加上 weddings.floor_bg），
-- 賓客頁才看得到底圖。程式（seat-lookup.js）已經會讀 data.floor_bg。
