-- 場地物件可調整大小：在 Supabase SQL Editor 執行一次即可（可重複執行）
-- 圓桌：存直徑（px），永遠是正圓；沒有值就用預設 120
alter table public.wedding_tables
  add column if not exists size integer;

-- 舞台／入口／通道：width 已存在，補上 height（px）
alter table public.wedding_floor_items
  add column if not exists height integer;

-- 注意：賓客查桌位頁（seat-lookup.html）是透過你原本的查詢函式（RPC）取得 tables / floor_items。
-- 若該函式是用 select 欄位清單回傳，請把 wedding_tables.size 與 wedding_floor_items.height
-- 一併加進回傳欄位，賓客頁才會看到調整後的大小；若是 to_jsonb(整列) 就不用改。
