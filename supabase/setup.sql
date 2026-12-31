-- TỰ TẠO bởi supabase/scripts/build.mjs. Dán toàn bộ vào Supabase > SQL Editor của một dự án MỚI rồi bấm Run.
-- Chạy lại nhiều lần được: không xóa dữ liệu đang có.
begin;

-- ===== 0001_schema.sql =====
-- VHFresh: bảng dữ liệu và phân quyền.
-- Nguyên tắc: app chỉ cầm khóa công khai, nên KHÔNG bảng nào cho đọc/ghi trực tiếp.
-- Mọi thao tác đi qua các hàm ở 0002_core.sql và 0003_api.sql; hàm tự kiểm tra người gọi và tự tính tiền.
-- Ngoại lệ duy nhất: bảng `pings`, mỗi người chỉ đọc được dòng của mình (để nhận tín hiệu cập nhật tức thì).

create schema if not exists private;
revoke all on schema private from public;

create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  freeship_threshold int not null default 1000000,
  order_coin_percent numeric not null default 1,      -- % giá trị đơn thưởng thành Xu khi giao xong
  max_coin_percent numeric not null default 50,       -- phần giá trị đơn tối đa trả bằng Xu
  checkin_rewards int[] not null default '{100,100,200,100,100,200,500}',
  referral_reward int not null default 10000,
  referral_min_order int not null default 100000,     -- đơn đầu tiên phải đạt mức này mới thưởng giới thiệu
  subscription_discount numeric not null default 5,
  return_days int not null default 7,
  auto_complete_days int not null default 10,         -- tự hoàn tất đơn nếu khách không bấm "Đã nhận hàng"
  spin_enabled boolean not null default true
);
insert into public.app_settings (id) values (true) on conflict do nothing;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text,
  name text not null default 'Khách hàng VHFresh',
  email text,
  avatar text,
  gender text check (gender in ('male', 'female', 'other')),
  birthday text,
  is_admin boolean not null default false,
  referral_code text not null unique,
  referred_by uuid references public.profiles (id) on delete set null,
  referral_rewarded boolean not null default false,
  coins int not null default 0 check (coins >= 0),
  wallet bigint not null default 0 check (wallet >= 0),
  invoice_info jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.shops (
  id text primary key,
  owner_id uuid references public.profiles (id) on delete set null, -- null = shop của sàn, quản trị viên quản lý
  name text not null,
  logo text not null,
  phone text,
  is_mall boolean not null default false,
  location text not null,
  description text not null default '',
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'suspended')),
  cover text,
  banners text[] not null default '{}',
  featured text[] not null default '{}',
  featured_title text,
  created_at timestamptz not null default now()
);
create unique index if not exists shops_name_key on public.shops (lower(name));
create index if not exists shops_owner_idx on public.shops (owner_id);

create table if not exists public.products (
  id text primary key,
  shop_id text not null references public.shops (id),
  category_id text not null,
  name text not null,
  description text not null default '',
  images text[] not null default '{}',
  video text,
  tags text[] not null default '{}',
  hidden boolean not null default false,
  banned boolean not null default false,
  review text not null default 'pending' check (review in ('pending', 'approved', 'rejected')),
  sold int not null default 0,
  rating_sum int not null default 0,
  rating_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists products_shop_idx on public.products (shop_id);

create table if not exists public.variants (
  product_id text not null references public.products (id) on delete cascade,
  id text not null,
  name text not null,
  price int not null check (price >= 1000),
  original_price int check (original_price > price),
  stock int not null default 0 check (stock >= 0),
  position int not null default 0,
  primary key (product_id, id)
);

create table if not exists public.vouchers (
  id text primary key,
  code text not null unique,
  title text not null,
  type text not null check (type in ('percent', 'amount', 'freeship')),
  value int not null check (value > 0),
  max_discount int,
  min_order int not null default 0,
  shop_id text references public.shops (id),              -- null = voucher toàn sàn
  user_id uuid references public.profiles (id) on delete cascade, -- voucher riêng của một người (vòng quay)
  first_order_only boolean not null default false,
  per_user_limit int not null default 1,
  usage_limit int,                                        -- null = không giới hạn tổng lượt
  used int not null default 0,
  expires_at timestamptz not null,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  check (type <> 'percent' or value <= 50)
);

create table if not exists public.deals (
  id text primary key,
  shop_id text not null references public.shops (id),
  min_qty int not null check (min_qty >= 2),
  percent int not null check (percent between 1 and 50),
  unique (shop_id, min_qty)
);

create table if not exists public.flash_entries (
  id text primary key,
  product_id text not null references public.products (id) on delete cascade,
  slot text not null,                 -- YYYY-MM-DD-HH theo giờ Việt Nam
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  price int not null check (price > 0),
  total int not null check (total > 0),
  sold int not null default 0 check (sold >= 0 and sold <= total),
  unique (product_id, slot)
);

create table if not exists public.addresses (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  phone text not null,
  detail text not null,
  ward text not null default '',
  district text not null default '',
  province text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists addresses_user_idx on public.addresses (user_id);

create table if not exists public.orders (
  id text primary key,
  request_id uuid not null,           -- cùng một lần bấm "Đặt hàng"; chống tạo đơn hai lần
  buyer_id uuid references public.profiles (id) on delete set null,
  shop_id text not null references public.shops (id),
  items jsonb not null,
  subtotal int not null,
  shipping_fee int not null,
  discount int not null default 0,
  deal_discount int not null default 0,
  coins_used int not null default 0,
  coins_earned int not null default 0,
  total int not null check (total >= 0),
  status text not null default 'pending' check (status in ('pending', 'packing', 'shipping', 'delivered', 'cancelled', 'returned')),
  payment text not null check (payment in ('cod', 'wallet')),
  shipping_method text not null,
  address jsonb not null,
  note text,
  timeline jsonb not null,
  reviewed boolean not null default false,
  shop_rated boolean not null default false,
  return_request jsonb,
  cancel jsonb,
  tracking jsonb,
  refunded_to_wallet int,
  subscription_id text,
  invoice jsonb,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  unique (buyer_id, request_id, shop_id)
);
create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_shop_idx on public.orders (shop_id, created_at desc);

create table if not exists public.voucher_uses (
  id bigint generated always as identity primary key,
  voucher_id text not null references public.vouchers (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  request_id uuid not null,
  order_id text references public.orders (id)   -- null = voucher sàn, dùng chung cho cả lần đặt
);
create index if not exists voucher_uses_idx on public.voucher_uses (user_id, voucher_id);

create table if not exists public.coin_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount int not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists coin_entries_idx on public.coin_entries (user_id, id desc);

create table if not exists public.wallet_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount bigint not null,
  reason text not null,
  order_id text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_entries_idx on public.wallet_entries (user_id, id desc);

create table if not exists public.checkins (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);

create table if not exists public.spins (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  prize text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  order_id text not null references public.orders (id),
  variant_id text not null,
  variant_name text,
  user_name text not null,
  rating int not null check (rating between 1 and 5),
  text text not null default '',
  images text[] not null default '{}',
  seller_reply text,
  created_at timestamptz not null default now(),
  unique (order_id, product_id, variant_id)
);
create index if not exists reviews_product_idx on public.reviews (product_id, created_at desc);

create table if not exists public.shop_ratings (
  order_id text primary key references public.orders (id),
  shop_id text not null references public.shops (id),
  user_name text not null,
  shipping int not null check (shipping between 1 and 5),
  packing int not null check (packing between 1 and 5),
  service int not null check (service between 1 and 5),
  created_at timestamptz not null default now()
);
create index if not exists shop_ratings_idx on public.shop_ratings (shop_id);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  user_name text not null,
  text text not null,
  answer text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists questions_product_idx on public.questions (product_id, created_at desc);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  target text not null check (target in ('product', 'shop')),
  target_id text not null,
  reason text not null,
  note text,
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('order', 'promo', 'system', 'chat')),
  title text not null,
  body text not null,
  order_id text,
  shop_id text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_idx on public.notifications (user_id, id desc);

create table if not exists public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  shop_id text not null references public.shops (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, shop_id)
);
create index if not exists follows_shop_idx on public.follows (shop_id);

create table if not exists public.saved_vouchers (
  user_id uuid not null references public.profiles (id) on delete cascade,
  voucher_id text not null references public.vouchers (id) on delete cascade,
  primary key (user_id, voucher_id)
);

create table if not exists public.flash_reminders (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  slot text not null,
  starts_at timestamptz not null,
  primary key (user_id, product_id, slot)
);

create table if not exists public.price_watches (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  price int not null,
  in_stock boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.subscriptions (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id text not null references public.products (id),
  variant_id text not null,
  qty int not null check (qty between 1 and 99),
  every_days int not null check (every_days in (7, 14, 30)),
  next_at timestamptz not null,
  active boolean not null default true,
  order_ids text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists subscriptions_due_idx on public.subscriptions (next_at) where active;

create table if not exists public.conversations (
  id bigint generated always as identity primary key,
  shop_id text not null references public.shops (id),
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  buyer_read_at timestamptz,
  shop_read_at timestamptz,
  last_at timestamptz not null default now(),
  unique (shop_id, buyer_id)
);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  conversation_id bigint not null references public.conversations (id) on delete cascade,
  sender text not null check (sender in ('me', 'shop')),  -- 'me' = người mua, giống ChatMessage.from trong app
  text text not null default '',
  product_id text,
  order_id text,
  image text,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists messages_idx on public.messages (conversation_id, id desc);

-- Mỗi người một dòng; đổi giá trị khi có gì mới để app tải lại (Realtime).
create table if not exists public.pings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  n bigint not null default 0
);

create table if not exists private.provinces (name text primary key, region text not null);
insert into private.provinces (name, region)
select unnest(array['Hà Nội','Hải Phòng','Tuyên Quang','Cao Bằng','Lai Châu','Lào Cai','Thái Nguyên','Điện Biên','Lạng Sơn','Sơn La','Phú Thọ','Bắc Ninh','Quảng Ninh','Hưng Yên','Ninh Bình']), 'bac'
union all
select unnest(array['Thanh Hóa','Nghệ An','Hà Tĩnh','Quảng Trị','Huế','Đà Nẵng','Quảng Ngãi','Gia Lai','Khánh Hòa','Lâm Đồng','Đắk Lắk']), 'trung'
union all
select unnest(array['TP. Hồ Chí Minh','Đồng Nai','Tây Ninh','Vĩnh Long','Đồng Tháp','Cà Mau','An Giang','Cần Thơ']), 'nam'
on conflict do nothing;

-- ---------- Tiền, thông báo đẩy, xóa tài khoản (thêm sau; viết kiểu chạy lại được trên dự án đã cài) ----------
alter table public.app_settings add column if not exists commission_percent numeric not null default 5;    -- phí sàn thu của shop đối tác
alter table public.app_settings add column if not exists payout_min int not null default 50000;
alter table public.app_settings add column if not exists bank_expire_hours int not null default 24;
alter table public.app_settings add column if not exists bank jsonb;                                       -- tài khoản nhận tiền; trống = tắt chuyển khoản

alter table public.profiles add column if not exists bank_account jsonb;
alter table public.profiles add column if not exists returning_user boolean not null default false;        -- từng xóa tài khoản với số này
alter table public.conversations add column if not exists blocked_by text check (blocked_by in ('me', 'shop'));
alter table public.reviews add column if not exists hidden boolean not null default false;

alter table public.orders add column if not exists pay_code text;
alter table public.orders add column if not exists paid_at timestamptz;                                    -- trả trước (ví, chuyển khoản); COD luôn trống
alter table public.orders add column if not exists platform_discount int not null default 0;               -- phần giảm do sàn chịu
alter table public.orders add column if not exists commission_percent numeric;
alter table public.orders add column if not exists settled_at timestamptz;
update public.orders set paid_at = created_at where payment = 'wallet' and paid_at is null;
alter table public.orders drop constraint if exists orders_payment_check;
alter table public.orders add constraint orders_payment_check check (payment in ('cod', 'wallet', 'bank'));
create index if not exists orders_pay_idx on public.orders (pay_code) where pay_code is not null;
create index if not exists orders_settle_idx on public.orders (delivered_at) where status = 'delivered' and settled_at is null;
alter table public.reports drop constraint if exists reports_target_check;
alter table public.reports add constraint reports_target_check check (target in ('product', 'shop', 'review'));

create table if not exists public.bank_payments (
  code text primary key,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles (id) on delete set null,
  received bigint
);

create table if not exists public.shop_entries (
  id bigint generated always as identity primary key,
  shop_id text not null references public.shops (id),
  amount bigint not null,
  reason text not null,
  order_id text unique references public.orders (id),   -- mỗi đơn chỉ đối soát một lần
  created_at timestamptz not null default now()
);
create index if not exists shop_entries_idx on public.shop_entries (shop_id, id desc);

create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  shop_id text references public.shops (id),            -- null = rút từ ví người mua
  amount bigint not null check (amount > 0),
  bank jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists payouts_idx on public.payouts (user_id, created_at desc);

create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_idx on public.push_tokens (user_id);

create table if not exists private.deleted_phones (hash bytea primary key);

-- Khóa toàn bộ bảng: bật RLS và thu hồi mọi quyền của app.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

grant select on public.pings to authenticated;
drop policy if exists "Chỉ đọc tín hiệu của mình" on public.pings;
create policy "Chỉ đọc tín hiệu của mình" on public.pings for select to authenticated using (user_id = (select auth.uid()));


-- ===== 0002_core.sql =====
-- VHFresh: hàm nội bộ (schema private, app không gọi được) và các hàm về đơn hàng, tiền, Xu.

create or replace function private.ms(t timestamptz) returns bigint language sql immutable as
$$ select floor(extract(epoch from t) * 1000)::bigint $$;

create or replace function private.today() returns date language sql stable as
$$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;

/* Người đang gọi; báo lỗi nếu chưa đăng nhập. */
create or replace function private.me() returns uuid language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Vui lòng đăng nhập để tiếp tục.'; end if;
  return auth.uid();
end $$;

create or replace function private.is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce((select is_admin from profiles where id = auth.uid()), false) $$;

create or replace function private.need_admin() returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not private.is_admin() then raise exception 'Chỉ quản trị viên mới thực hiện được thao tác này.'; end if;
end $$;

/* Chủ shop; riêng shop của sàn (không có chủ) thì quản trị viên quản lý. */
create or replace function private.manages(p_shop text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and exists (
    select 1 from shops s where s.id = p_shop and (s.owner_id = auth.uid() or (s.owner_id is null and private.is_admin()))
  )
$$;

create or replace function private.need_shop(p_shop text) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not private.manages(p_shop) then raise exception 'Bạn không quản lý shop này.'; end if;
end $$;

create or replace function private.vnd(n bigint) returns text language sql immutable as
$$ select replace(to_char(n, 'FM999,999,999,999'), ',', '.') || 'đ' $$;

create or replace function private.mask_name(p text) returns text language sql immutable as $$
  select case when length(n) <= 2 then coalesce(nullif(left(n, 1), ''), '*') || '***' else left(n, 1) || '***' || right(n, 1) end
  from (select lower(regexp_replace(coalesce(p, ''), '\s', '', 'g')) as n) x
$$;

create or replace function private.clean(p text, p_max int) returns text language sql immutable as
$$ select nullif(left(btrim(coalesce(p, '')), p_max), '') $$;

/* Chỉ nhận ảnh, video đã tải lên (https). */
create or replace function private.media(p text) returns text language plpgsql immutable as $$
begin
  if coalesce(p, '') = '' then return null; end if;
  if p !~ '^https://[^\s"''<>]+$' or length(p) > 1000 then raise exception 'Ảnh hoặc video không hợp lệ.'; end if;
  return p;
end $$;

create or replace function private.media_list(p jsonb, p_max int) returns text[] language sql immutable as $$
  select coalesce(array_agg(private.media(x) order by i), '{}')
  from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality as e(x, i) where i <= p_max
$$;

create or replace function private.ping(p_user uuid) returns void language sql security definer set search_path = public, pg_temp as $$
  insert into pings (user_id, n) select p_user, 1 where p_user is not null
  on conflict (user_id) do update set n = pings.n + 1
$$;

create or replace function private.notify(p_user uuid, p_kind text, p_title text, p_body text, p_order text default null, p_shop text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_user is null then return; end if;
  insert into notifications (user_id, kind, title, body, order_id, shop_id) values (p_user, p_kind, p_title, p_body, p_order, p_shop);
  perform private.ping(p_user);
  perform private.push(p_user, p_title, p_body, jsonb_build_object('orderId', p_order, 'shopId', p_shop));
end $$;

/* Những tài khoản quản lý shop (chủ shop, hoặc các quản trị viên với shop của sàn). */
create or replace function private.managers(p_shop text) returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select s.owner_id from shops s where s.id = p_shop and s.owner_id is not null
  union
  select p.id from shops s join profiles p on p.is_admin where s.id = p_shop and s.owner_id is null
$$;

create or replace function private.add_coins(p_user uuid, p_amount int, p_reason text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_user is null or coalesce(p_amount, 0) = 0 then return; end if;
  update profiles set coins = coins + p_amount where id = p_user;
  insert into coin_entries (user_id, amount, reason) values (p_user, p_amount, p_reason);
end $$;

create or replace function private.add_wallet(p_user uuid, p_amount bigint, p_reason text, p_order text default null) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_user is null or coalesce(p_amount, 0) = 0 then return; end if;
  update profiles set wallet = wallet + p_amount where id = p_user;
  insert into wallet_entries (user_id, amount, reason, order_id) values (p_user, p_amount, p_reason, p_order);
end $$;

/* ---------- Tài khoản ---------- */

create or replace function private.phone_hash(p text) returns bytea language sql immutable as
$$ select sha256(convert_to('vhfresh:' || p, 'UTF8')) $$;

create or replace function private.new_profile(p_id uuid, p_phone text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_phone text := regexp_replace(coalesce(p_phone, ''), '^\+?84', '0');
begin
  loop
    begin
      insert into profiles (id, phone, referral_code, returning_user)
      values (p_id, nullif(v_phone, ''), 'VH' || upper(substr(md5(gen_random_uuid()::text), 1, 6)), exists (select 1 from private.deleted_phones where hash = private.phone_hash(v_phone)));
      exit;
    exception when unique_violation then
      if exists (select 1 from profiles where id = p_id) then exit; end if; -- trùng mã giới thiệu thì thử lại
    end;
  end loop;
end $$;

create or replace function private.on_new_user() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.new_profile(new.id, new.phone);
  return new;
end $$;
drop trigger if exists vhfresh_new_user on auth.users;
create trigger vhfresh_new_user after insert on auth.users for each row execute function private.on_new_user();

/* ---------- Giá, phí ship, voucher (cùng công thức với app) ---------- */

/* Giá bán của một phân loại; p_flash là giá Flash Sale của phân loại đầu tiên, áp cùng tỉ lệ cho các phân loại khác. */
create or replace function private.unit_price(p_product text, p_variant text, p_flash int) returns int language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_flash is null or p_flash >= b.list0 then v.price
    else least(v.price, (round(coalesce(v.original_price, v.price)::numeric * p_flash / b.list0 / 1000) * 1000)::int)
  end
  from variants v
  cross join lateral (select coalesce(f.original_price, f.price) as list0 from variants f where f.product_id = p_product order by f.position, f.id limit 1) b
  where v.product_id = p_product and v.id = p_variant
$$;

create or replace function private.base_fee(p_method text) returns int language sql immutable as
$$ select case p_method when 'fast' then 25000 when 'express' then 45000 when 'saving' then 15000 end $$;

create or replace function private.zone_fee(p_method text, p_from text, p_to text) returns int language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  a private.provinces; b private.provinces;
  v_base int := private.base_fee(p_method);
begin
  if v_base is null then raise exception 'Phương thức vận chuyển không hợp lệ.'; end if;
  select * into a from private.provinces where name = p_from;
  select * into b from private.provinces where name = p_to;
  if p_method = 'express' and (a.name is null or a.name is distinct from b.name) then raise exception 'Hỏa tốc chỉ giao trong cùng tỉnh, thành phố.'; end if;
  if a.name is null or b.name is null then return v_base; end if;
  if a.name = b.name then return greatest(15000, v_base - 10000); end if;
  if a.region = b.region then return v_base; end if;
  return v_base + 10000;
end $$;

create or replace function private.voucher_value(v public.vouchers, p_subtotal int, p_ship int) returns int language sql immutable as $$
  select case
    when p_subtotal < v.min_order then 0
    when v.type = 'freeship' then least(v.value, p_ship)
    when v.type = 'amount' then least(v.value, p_subtotal)
    else least(round(p_subtotal::numeric * v.value / 100)::int, coalesce(v.max_discount, 2147483647))
  end
$$;

/* Voucher người này còn dùng được (p_user null = khách chưa đăng nhập). */
create or replace function private.usable_vouchers(p_user uuid) returns setof public.vouchers language sql stable security definer set search_path = public, pg_temp as $$
  select v.* from vouchers v
  where not v.deleted and v.expires_at > now()
    and (v.usage_limit is null or v.used < v.usage_limit)
    and (v.user_id is null or v.user_id = p_user)
    and (p_user is null or (select count(*) from voucher_uses u where u.voucher_id = v.id and u.user_id = p_user) < v.per_user_limit)
    and (not v.first_order_only or p_user is null or not exists (select 1 from orders o where o.buyer_id = p_user and o.status <> 'cancelled'))
    and (not v.first_order_only or not coalesce((select returning_user from profiles where id = p_user), false))
$$;

create or replace function private.use_voucher(p_voucher text, p_user uuid, p_request uuid, p_order text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update vouchers set used = used + 1 where id = p_voucher and (usage_limit is null or used < usage_limit);
  if not found then raise exception 'Voucher vừa hết lượt sử dụng.'; end if;
  insert into voucher_uses (voucher_id, user_id, request_id, order_id) values (p_voucher, p_user, p_request, p_order);
end $$;

create or replace function private.new_order_id() returns text language sql volatile as
$$ select 'VH' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD') || upper(substr(md5(gen_random_uuid()::text), 1, 8)) $$;

create or replace function private.order_json(o public.orders) returns jsonb language sql stable as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', o.id, 'shopId', o.shop_id, 'buyerId', o.buyer_id, 'items', o.items, 'subtotal', o.subtotal, 'shippingFee', o.shipping_fee,
    'discount', o.discount, 'dealDiscount', nullif(o.deal_discount, 0), 'coinsUsed', o.coins_used, 'total', o.total, 'status', o.status,
    'payment', o.payment, 'shippingMethod', o.shipping_method, 'address', o.address, 'note', o.note, 'timeline', o.timeline,
    'reviewed', o.reviewed, 'shopRated', o.shop_rated, 'returnRequest', o.return_request, 'cancel', o.cancel, 'tracking', o.tracking,
    'refundedToWallet', o.refunded_to_wallet, 'payCode', o.pay_code, 'paidAt', private.ms(o.paid_at), 'subscriptionId', o.subscription_id, 'invoice', o.invoice, 'createdAt', private.ms(o.created_at)))
$$;

create or replace function private.timeline_add(p jsonb, p_status text) returns jsonb language sql stable as
$$ select p || jsonb_build_object('status', p_status, 'at', private.ms(now())) $$;

/* ---------- Đặt hàng ----------
   p = { requestId, addressId, payment, useCoins, platformVoucherId, expectedTotal, invoice,
         groups: [{ shopId, method, note, items: [{ productId, variantId, qty }] }] }
   App chỉ gửi "muốn mua gì"; giá, phí ship, giảm giá, Xu đều do máy chủ tính. */
create or replace function public.place_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.me();
  cfg app_settings;
  prof profiles;
  addr addresses;
  v_request uuid := (p->>'requestId')::uuid;
  v_payment text := p->>'payment';
  g jsonb; it jsonb;
  sh shops; pr products; va variants; fe flash_entries; pv vouchers; sv vouchers;
  v_qty int; v_flash_qty int; v_price int; v_sub int; v_ship int; v_deal int; v_shop_disc int; v_count int;
  v_items jsonb; v_id text; v_addr jsonb; v_inv jsonb;
  calc jsonb := '[]';   -- kết quả tính của từng shop
  c jsonb;
  t_sub int := 0; t_ship int := 0; t_deal int := 0; t_shop int := 0; v_platform int := 0;
  v_before int; v_coins int := 0; v_left int; v_share int; v_disc int; v_oc int; v_total int; v_sum int := 0; v_code text;
  ids text[] := '{}';
begin
  if v_request is null then raise exception 'Thiếu mã yêu cầu.'; end if;
  -- Khóa dòng tài khoản: hai lần đặt cùng lúc của một người phải xếp hàng
  select * into prof from profiles where id = me for update;

  -- Bấm hai lần hoặc mạng chập chờn: trả lại đơn đã tạo
  select array_agg(id), sum(total), max(pay_code) into ids, v_sum, v_code from orders where buyer_id = me and request_id = v_request;
  if ids is not null then return jsonb_strip_nulls(jsonb_build_object('orderIds', to_jsonb(ids), 'total', v_sum, 'payCode', v_code)); end if;
  ids := '{}'; v_sum := 0;

  select * into cfg from app_settings;
  if v_payment is null or v_payment not in ('cod', 'wallet', 'bank') or (v_payment = 'bank' and cfg.bank is null) then raise exception 'Phương thức thanh toán này chưa được hỗ trợ.'; end if;
  if v_payment = 'bank' and (select count(distinct pay_code) from orders where buyer_id = me and status = 'pending' and payment = 'bank' and paid_at is null) >= 3 then
    raise exception 'Bạn đang có 3 lần đặt chưa chuyển khoản. Hãy thanh toán hoặc hủy bớt trước.';
  end if;
  select * into addr from addresses where id = p->>'addressId' and user_id = me;
  if not found then raise exception 'Vui lòng chọn địa chỉ nhận hàng.'; end if;
  v_addr := jsonb_build_object('id', addr.id, 'name', addr.name, 'phone', addr.phone, 'detail', addr.detail, 'ward', addr.ward, 'district', addr.district, 'province', addr.province, 'isDefault', addr.is_default);

  if jsonb_typeof(p->'invoice') = 'object' then
    v_inv := jsonb_build_object('company', private.clean(p->'invoice'->>'company', 200), 'taxCode', private.clean(p->'invoice'->>'taxCode', 14),
                                'address', private.clean(p->'invoice'->>'address', 300), 'email', private.clean(p->'invoice'->>'email', 200));
    if v_inv->>'company' is null or v_inv->>'address' is null or coalesce(v_inv->>'taxCode', '') !~ '^\d{10}(-\d{3})?$' or coalesce(v_inv->>'email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      raise exception 'Thông tin hóa đơn VAT chưa đúng.';
    end if;
  end if;

  if jsonb_typeof(p->'groups') is distinct from 'array' or jsonb_array_length(p->'groups') not between 1 and 30 then raise exception 'Giỏ hàng trống.'; end if;
  if (select count(distinct x->>'shopId') <> count(*) from jsonb_array_elements(p->'groups') x) then raise exception 'Đơn hàng không hợp lệ.'; end if;
  -- Khóa kho theo thứ tự cố định để nhiều người mua cùng lúc không kẹt nhau và không bán quá số lượng
  perform 1 from variants v
    where (v.product_id, v.id) in (select i->>'productId', i->>'variantId' from jsonb_array_elements(p->'groups') x, jsonb_array_elements(x->'items') i)
    order by v.product_id, v.id for update;

  for g in select * from jsonb_array_elements(p->'groups') loop
    select * into sh from shops where id = g->>'shopId';
    if not found or sh.status <> 'active' then raise exception 'Shop hiện không hoạt động.'; end if;
    if sh.owner_id = me then raise exception 'Bạn không thể mua hàng của chính shop mình.'; end if;
    if jsonb_typeof(g->'items') is distinct from 'array' or jsonb_array_length(g->'items') not between 1 and 100 then raise exception 'Đơn hàng không hợp lệ.'; end if;
    if (select count(distinct (x->>'productId', x->>'variantId')) <> count(*) from jsonb_array_elements(g->'items') x) then raise exception 'Đơn hàng không hợp lệ.'; end if;
    v_sub := 0; v_count := 0; v_items := '[]';

    for it in select * from jsonb_array_elements(g->'items') loop
      v_qty := (it->>'qty')::int;
      if v_qty is null or v_qty not between 1 and 999 then raise exception 'Số lượng không hợp lệ.'; end if;
      select * into pr from products where id = it->>'productId' and shop_id = sh.id;
      if not found or pr.hidden or pr.banned or pr.review <> 'approved' then raise exception 'Sản phẩm "%" đã ngừng bán.', coalesce(pr.name, 'này'); end if;
      select * into va from variants where product_id = pr.id and id = it->>'variantId';
      if not found then raise exception 'Phân loại của "%" không còn bán.', pr.name; end if;
      if va.stock < v_qty then raise exception '"%" (%) chỉ còn % sản phẩm.', pr.name, va.name, va.stock; end if;

      select * into fe from flash_entries where product_id = pr.id and starts_at <= now() and ends_at > now() and sold < total for update;
      if found and fe.price < (select coalesce(f.original_price, f.price) from variants f where f.product_id = pr.id order by f.position, f.id limit 1) then
        if fe.sold + v_qty > fe.total then raise exception 'Flash Sale "%" chỉ còn % suất.', pr.name, fe.total - fe.sold; end if;
        update flash_entries set sold = sold + v_qty where id = fe.id;
      else
        fe := null;
      end if;
      v_price := private.unit_price(pr.id, va.id, fe.price);
      update variants set stock = stock - v_qty where product_id = pr.id and id = va.id;

      v_items := v_items || jsonb_strip_nulls(jsonb_build_object('productId', pr.id, 'variantId', va.id, 'name', pr.name, 'variantName', va.name,
        'image', coalesce(pr.images[1], ''), 'price', v_price, 'qty', v_qty, 'flashId', fe.id));
      v_sub := v_sub + v_price * v_qty;
      v_count := v_count + v_qty;
    end loop;

    v_ship := private.zone_fee(g->>'method', sh.location, addr.province);
    if v_sub >= cfg.freeship_threshold then v_ship := 0; end if;
    select coalesce(round(v_sub::numeric * max(percent) / 100), 0) into v_deal from deals where shop_id = sh.id and min_qty <= v_count;
    -- Voucher shop: tự lấy mã lợi nhất
    select v.* into sv from private.usable_vouchers(me) v where v.shop_id = sh.id
      order by private.voucher_value(v, v_sub - v_deal, v_ship) desc, v.id limit 1;
    v_shop_disc := case when sv.id is null then 0 else private.voucher_value(sv, v_sub - v_deal, v_ship) end;

    calc := calc || jsonb_build_object('shopId', sh.id, 'items', v_items, 'sub', v_sub, 'ship', v_ship, 'deal', v_deal, 'shopDisc', v_shop_disc,
      'shopVoucher', case when v_shop_disc > 0 then sv.id end, 'method', g->>'method', 'note', private.clean(g->>'note', 500));
    t_sub := t_sub + v_sub; t_ship := t_ship + v_ship; t_deal := t_deal + v_deal; t_shop := t_shop + v_shop_disc;
  end loop;

  if p->>'platformVoucherId' is not null then
    select v.* into pv from private.usable_vouchers(me) v where v.id = p->>'platformVoucherId' and v.shop_id is null;
    if not found then raise exception 'Voucher đã hết hạn hoặc bạn đã dùng rồi.'; end if;
    v_platform := private.voucher_value(pv, t_sub - t_deal - t_shop, t_ship);
  end if;
  v_before := greatest(0, t_sub + t_ship - t_deal - t_shop - v_platform);
  if coalesce((p->>'useCoins')::boolean, false) then
    v_coins := least(prof.coins, floor(v_before * cfg.max_coin_percent / 100)::int);
  end if;

  if v_before - v_coins > coalesce((p->>'expectedTotal')::int, 0) then
    raise exception 'Giá hoặc khuyến mãi vừa thay đổi, tổng tiền mới là %. Vui lòng xem lại đơn hàng.', private.vnd(v_before - v_coins) using errcode = 'P0409';
  end if;
  if v_payment = 'wallet' and prof.wallet < v_before - v_coins then raise exception 'Số dư ví không đủ.'; end if;

  if v_payment = 'bank' and v_before - v_coins > 0 then
    v_code := 'VHF' || upper(substr(md5(gen_random_uuid()::text), 1, 8));
    insert into bank_payments (code, user_id) values (v_code, me);
  end if;
  v_left := v_coins;
  for c in select * from jsonb_array_elements(calc) loop
    v_sub := (c->>'sub')::int; v_ship := (c->>'ship')::int; v_deal := (c->>'deal')::int; v_shop_disc := (c->>'shopDisc')::int;
    v_share := round(v_platform::numeric * (v_sub - v_deal - v_shop_disc) / greatest(1, t_sub - t_deal - t_shop));
    v_disc := least(v_deal + v_shop_disc + v_share, v_sub + v_ship);
    v_oc := least(v_left, v_sub + v_ship - v_disc);
    v_left := v_left - v_oc;
    v_total := v_sub + v_ship - v_disc - v_oc;
    v_id := private.new_order_id();
    insert into orders (id, request_id, buyer_id, shop_id, items, subtotal, shipping_fee, discount, deal_discount, coins_used, total, payment, pay_code, paid_at, platform_discount, commission_percent, shipping_method, address, note, invoice, timeline)
    values (v_id, v_request, me, c->>'shopId', c->'items', v_sub, v_ship, v_disc, v_deal, v_oc, v_total, v_payment,
      case when v_total > 0 then v_code end, case when v_payment = 'wallet' or (v_payment = 'bank' and v_total = 0) then now() end,
      greatest(0, v_disc - v_deal - v_shop_disc), cfg.commission_percent,
      case c->>'method' when 'express' then 'Hỏa tốc' when 'saving' then 'Tiết kiệm' else 'Nhanh' end, v_addr, c->>'note', v_inv, private.timeline_add('[]', 'pending'));
    if c->>'shopVoucher' is not null then perform private.use_voucher(c->>'shopVoucher', me, v_request, v_id); end if;
    if v_payment = 'wallet' then perform private.add_wallet(me, -v_total, 'Thanh toán đơn ' || v_id, v_id); end if;
    perform private.add_coins(me, -v_oc, 'Dùng xu cho đơn ' || v_id);
    if v_code is not null and v_total > 0 then
      -- Shop chỉ thấy đơn sau khi sàn xác nhận đã nhận tiền
      perform private.notify(me, 'order', 'Chờ chuyển khoản', 'Đơn ' || v_id || ' cần được chuyển khoản trong ' || cfg.bank_expire_hours || ' giờ. Nội dung chuyển khoản: ' || v_code || '.', v_id);
      ids := ids || v_id; v_sum := v_sum + v_total;
      continue;
    end if;
    perform private.notify(me, 'order', 'Đặt hàng thành công', 'Đơn hàng ' || v_id || ' đang chờ người bán xác nhận.', v_id);
    perform private.notify(m, 'order', 'Shop có đơn mới', 'Đơn ' || v_id || ' trị giá ' || private.vnd(v_total) || ' đang chờ bạn xác nhận.', v_id, c->>'shopId') from private.managers(c->>'shopId') m;
    ids := ids || v_id; v_sum := v_sum + v_total;
  end loop;
  if v_platform > 0 then perform private.use_voucher(pv.id, me, v_request, null); end if;
  if v_inv is not null then update profiles set invoice_info = v_inv where id = me; end if;
  if v_code is not null then
    perform private.notify(a.id, 'system', 'Chờ nhận chuyển khoản', 'Mã ' || v_code || ', số tiền ' || private.vnd(v_sum) || '. Kiểm tra tài khoản ngân hàng rồi xác nhận.') from profiles a where a.is_admin;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('orderIds', to_jsonb(ids), 'total', v_sum, 'payCode', v_code));
end $$;

/* Cộng lại kho (và suất Flash Sale) khi hủy hoặc trả hàng. */
create or replace function private.restock(o public.orders) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare it jsonb;
begin
  for it in select x from jsonb_array_elements(o.items) x order by x->>'productId', x->>'variantId' loop
    update variants set stock = stock + (it->>'qty')::int where product_id = it->>'productId' and id = it->>'variantId';
    if it ? 'flashId' then update flash_entries set sold = greatest(0, sold - (it->>'qty')::int) where id = it->>'flashId'; end if;
  end loop;
end $$;

create or replace function public.cancel_order(p_id text, p_reason text, p_as text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); o orders;
begin
  select * into o from orders where id = p_id for update;
  if not found or not coalesce((p_as = 'seller' and private.manages(o.shop_id)) or (p_as = 'buyer' and o.buyer_id = me), false) then raise exception 'Không tìm thấy đơn hàng.'; end if;
  perform private.do_cancel(p_id, p_as, p_reason);
end $$;

/* Hủy đơn, không kiểm tra người gọi. p_as: buyer, seller, system. */
create or replace function private.do_cancel(p_id text, p_as text, p_reason text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o orders;
  v_reason text := coalesce(private.clean(p_reason, 200), 'Không còn nhu cầu');
  v_refund int;
begin
  select * into o from orders where id = p_id for update;
  if not found or o.status not in ('pending', 'packing') then raise exception 'Đơn đã giao cho vận chuyển nên không hủy được.'; end if;
  perform 1 from profiles where id = o.buyer_id for update;
  v_refund := case when o.paid_at is not null then o.total end; -- đơn trả trước: tiền về ví
  update orders set status = 'cancelled', cancel = jsonb_build_object('by', p_as, 'reason', v_reason), refunded_to_wallet = v_refund,
    timeline = private.timeline_add(timeline, 'cancelled') where id = o.id;
  perform private.restock(o);
  perform private.add_coins(o.buyer_id, o.coins_used, 'Hoàn xu đơn hủy ' || o.id);
  perform private.add_wallet(o.buyer_id, coalesce(v_refund, 0), 'Hoàn tiền đơn hủy ' || o.id, o.id);

  -- Trả lại lượt voucher; voucher sàn chỉ trả khi mọi đơn của lần đặt đó đều đã hủy
  with gone as (
    delete from voucher_uses u where u.user_id = o.buyer_id and u.request_id = o.request_id
      and (u.order_id = o.id or (u.order_id is null and not exists (select 1 from orders x where x.buyer_id = o.buyer_id and x.request_id = o.request_id and x.status <> 'cancelled')))
    returning voucher_id
  )
  update vouchers v set used = greatest(0, used - 1) from gone where v.id = gone.voucher_id;

  perform private.notify(o.buyer_id, 'order', case p_as when 'seller' then 'Người bán đã hủy đơn' when 'system' then 'Đơn hàng đã hết hạn' else 'Đã hủy đơn hàng' end,
    'Đơn ' || o.id || ' đã bị hủy. Lý do: ' || v_reason || '.' || case when v_refund > 0 then ' Đã hoàn ' || private.vnd(v_refund) || ' vào Ví VHFresh Pay.' else '' end, o.id);
  if p_as = 'buyer' and (o.payment <> 'bank' or o.paid_at is not null) then
    perform private.notify(m, 'order', 'Khách đã hủy đơn', 'Đơn ' || o.id || ' đã bị khách hủy. Lý do: ' || v_reason || '.', o.id, o.shop_id) from private.managers(o.shop_id) m;
  end if;
end $$;

/* Việc cần làm khi đơn giao xong: cộng lượt bán, thưởng Xu, thưởng giới thiệu. */
create or replace function private.on_delivered(o public.orders) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare cfg app_settings; buyer profiles; v_coins int; it jsonb;
begin
  select * into cfg from app_settings;
  select * into buyer from profiles where id = o.buyer_id for update;
  for it in select x from jsonb_array_elements(o.items) x order by x->>'productId' loop
    update products set sold = sold + (it->>'qty')::int where id = it->>'productId';
  end loop;
  v_coins := floor(o.total * cfg.order_coin_percent / 100);
  update orders set coins_earned = v_coins where id = o.id;
  perform private.add_coins(o.buyer_id, v_coins, 'Thưởng đơn ' || o.id);
  if buyer.referred_by is not null and not buyer.referral_rewarded and o.subtotal >= cfg.referral_min_order then
    update profiles set referral_rewarded = true where id = buyer.id;
    perform private.add_coins(buyer.id, cfg.referral_reward, 'Thưởng đơn đầu tiên nhờ mã giới thiệu');
    perform private.add_coins(buyer.referred_by, cfg.referral_reward, 'Bạn ' || private.mask_name(buyer.name) || ' đặt đơn đầu tiên');
    perform private.notify(buyer.referred_by, 'promo', 'Bạn nhận được Xu giới thiệu', 'Bạn bè dùng mã của bạn đã nhận đơn đầu tiên. Bạn được cộng ' || cfg.referral_reward || ' Xu.');
  end if;
  perform private.notify(m, 'order', 'Khách đã nhận hàng', 'Đơn ' || o.id || ' đã giao thành công.', o.id, o.shop_id) from private.managers(o.shop_id) m;
end $$;

/* Chuyển trạng thái: shop xác nhận và giao hàng, người mua xác nhận đã nhận. */
create or replace function public.advance_order(p_id text, p_status text, p_code text default null) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.me();
  o orders;
  v_tracking jsonb;
begin
  select * into o from orders where id = p_id for update;
  if not found or not (o.buyer_id = me or private.manages(o.shop_id)) then raise exception 'Không tìm thấy đơn hàng.'; end if;
  if o.status = p_status then return; end if;
  if (o.status, p_status) in (('pending', 'packing'), ('packing', 'shipping')) then
    perform private.need_shop(o.shop_id);
    if o.payment = 'bank' and o.paid_at is null then raise exception 'Đơn này chưa được thanh toán.'; end if;
  elsif (o.status, p_status) = ('shipping', 'delivered') then
    -- Chỉ người mua bấm "Đã nhận được hàng", để shop không tự xác nhận thay khách
    if o.buyer_id is distinct from me then raise exception 'Chờ người mua xác nhận đã nhận hàng.'; end if;
  else
    raise exception 'Không chuyển được trạng thái đơn hàng này.';
  end if;

  if p_status = 'shipping' then
    -- Mã vận đơn do shop nhập; không tự sinh mã giả
    if private.clean(p_code, 40) is not null then
      v_tracking := jsonb_build_object('carrier', case o.shipping_method when 'Hỏa tốc' then 'Ahamove' when 'Tiết kiệm' then 'GHTK' else 'GHN' end, 'code', private.clean(p_code, 40));
    end if;
  end if;
  update orders set status = p_status, tracking = coalesce(v_tracking, tracking), timeline = private.timeline_add(timeline, p_status),
    delivered_at = case when p_status = 'delivered' then now() else delivered_at end where id = o.id;

  if p_status = 'delivered' then perform private.on_delivered(o); end if;
  perform private.notify(o.buyer_id, 'order', case p_status when 'delivered' then 'Giao hàng thành công' else 'Cập nhật đơn hàng' end,
    'Đơn hàng ' || o.id || case p_status when 'packing' then ' đã được người bán xác nhận và đang chuẩn bị hàng.' when 'shipping' then ' đã được giao cho đơn vị vận chuyển.' else ' đã giao thành công. Hãy đánh giá sản phẩm nhé!' end, o.id);
end $$;

create or replace function public.request_return(p_id text, p_reason text, p_note text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.me(); o orders; v_days int := (select return_days from app_settings);
begin
  select * into o from orders where id = p_id and buyer_id = me for update;
  if not found then raise exception 'Không tìm thấy đơn hàng.'; end if;
  if o.status <> 'delivered' then raise exception 'Chỉ trả hàng được với đơn đã giao.'; end if;
  if o.settled_at is not null then raise exception 'Đơn này đã quá hạn trả hàng.'; end if;
  if o.return_request is not null then raise exception 'Đơn này đã gửi yêu cầu trả hàng.'; end if;
  if o.delivered_at < now() - make_interval(days => v_days) then raise exception 'Đã quá % ngày kể từ khi nhận hàng.', v_days; end if;
  update orders set return_request = jsonb_strip_nulls(jsonb_build_object('reason', coalesce(private.clean(p_reason, 200), 'Khác'), 'note', private.clean(p_note, 1000),
    'status', 'requested', 'at', private.ms(now()), 'refund', o.total)) where id = o.id;
  perform private.notify(me, 'order', 'Đã gửi yêu cầu trả hàng', 'Yêu cầu trả hàng cho đơn ' || o.id || ' đang chờ người bán xem xét.', o.id);
  perform private.notify(m, 'order', 'Yêu cầu trả hàng', 'Khách muốn trả đơn ' || o.id || '. Vui lòng xem và phản hồi.', o.id, o.shop_id) from private.managers(o.shop_id) m;
end $$;

create or replace function public.resolve_return(p_id text, p_approve boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o orders; buyer profiles; it jsonb; v_wallet int;
begin
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Không tìm thấy đơn hàng.'; end if;
  perform private.need_shop(o.shop_id);
  if o.return_request->>'status' is distinct from 'requested' then raise exception 'Yêu cầu trả hàng đã được xử lý.'; end if;
  if not p_approve then
    update orders set return_request = return_request || '{"status":"rejected"}' where id = o.id;
    perform private.notify(o.buyer_id, 'order', 'Yêu cầu trả hàng bị từ chối', 'Người bán đã từ chối yêu cầu trả hàng cho đơn ' || o.id || '. Bạn có thể chat với shop để được hỗ trợ.', o.id);
    return;
  end if;
  select * into buyer from profiles where id = o.buyer_id for update;
  -- Đơn COD: tiền do shop thu nên shop hoàn trực tiếp. Không cộng ví, nếu không sẽ sinh ra tiền không có thật.
  v_wallet := case when o.paid_at is not null then o.total end;
  update orders set status = 'returned', return_request = return_request || '{"status":"approved"}', timeline = private.timeline_add(timeline, 'returned'), refunded_to_wallet = v_wallet where id = o.id;
  perform private.restock(o);
  for it in select x from jsonb_array_elements(o.items) x order by x->>'productId' loop
    update products set sold = greatest(0, sold - (it->>'qty')::int) where id = it->>'productId';
  end loop;
  perform private.add_wallet(o.buyer_id, coalesce(v_wallet, 0), 'Hoàn tiền trả hàng ' || o.id, o.id);
  -- Hoàn Xu đã dùng, thu lại Xu thưởng của đơn
  perform private.add_coins(o.buyer_id, greatest(-buyer.coins, o.coins_used - o.coins_earned), 'Điều chỉnh xu đơn trả ' || o.id);
  perform private.notify(o.buyer_id, 'order', 'Yêu cầu trả hàng được chấp nhận',
    case when v_wallet is not null then 'Đã hoàn ' || private.vnd(v_wallet) || ' của đơn ' || o.id || ' vào Ví VHFresh Pay.'
         else 'Shop sẽ hoàn ' || private.vnd(o.total) || ' của đơn ' || o.id || ' trực tiếp cho bạn. Hãy chat với shop để nhận tiền.' end, o.id);
end $$;

/* ---------- Xu, vòng quay, giới thiệu, ví ---------- */

create or replace function public.check_in() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.me(); d date := private.today(); n int := 0; r int[] := (select checkin_rewards from app_settings);
begin
  insert into checkins (user_id, day) values (me, d) on conflict do nothing;
  if not found then raise exception 'Hôm nay bạn đã điểm danh rồi.'; end if;
  while exists (select 1 from checkins where user_id = me and day = d - n - 1) loop n := n + 1; end loop;
  perform private.add_coins(me, r[n % array_length(r, 1) + 1], 'Điểm danh hằng ngày');
  return r[n % array_length(r, 1) + 1];
end $$;

/* Trả về vị trí ô trúng (0–7), cùng thứ tự với SEGMENTS trong lucky-wheel.tsx. */
create or replace function public.spin_wheel() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.me();
  weights int[] := '{30,10,20,12,10,12,2,4}';
  labels text[] := array['100 Xu', 'Voucher giảm 10.000đ', '200 Xu', 'Chúc bạn may mắn lần sau', '500 Xu', 'Voucher giảm 20.000đ phí ship', '2.000 Xu', 'Voucher giảm 20.000đ'];
  coins int[] := '{100,0,200,0,500,0,2000,0}';
  x numeric := random() * 100; i int := 1; v_id text;
begin
  if not (select spin_enabled from app_settings) then raise exception 'Vòng quay đang tạm đóng.'; end if;
  while i < 8 and x >= weights[i] loop x := x - weights[i]; i := i + 1; end loop;
  insert into spins (user_id, day, prize) values (me, private.today(), labels[i]) on conflict do nothing;
  if not found then raise exception 'Bạn đã hết lượt quay hôm nay.'; end if;
  perform private.add_coins(me, coins[i], 'Vòng quay may mắn');
  if i in (2, 6, 8) then
    v_id := 'W' || upper(substr(md5(gen_random_uuid()::text), 1, 10));
    insert into vouchers (id, code, title, type, value, min_order, user_id, expires_at)
    values (v_id, 'QUAY' || right(v_id, 6), case i when 2 then 'Giảm 10k đơn từ 100k' when 6 then 'Giảm 20k phí vận chuyển' else 'Giảm 20k đơn từ 200k' end,
      case i when 6 then 'freeship' else 'amount' end, case i when 2 then 10000 else 20000 end, case i when 2 then 100000 when 6 then 0 else 200000 end, me, now() + interval '7 days');
    insert into saved_vouchers values (me, v_id);
  end if;
  return i - 1;
end $$;

create or replace function public.apply_referral(p_code text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); v_ref uuid;
begin
  select id into v_ref from profiles where referral_code = upper(btrim(p_code));
  if not found then raise exception 'Mã giới thiệu không tồn tại.'; end if;
  if v_ref = me then raise exception 'Bạn không thể nhập mã của chính mình.'; end if;
  if exists (select 1 from orders where buyer_id = me) or (select returning_user from profiles where id = me) then raise exception 'Mã giới thiệu chỉ áp dụng cho tài khoản chưa đặt đơn nào.'; end if;
  update profiles set referred_by = v_ref where id = me and referred_by is null;
  if not found then raise exception 'Bạn đã nhập mã giới thiệu rồi.'; end if;
end $$;

/* Quản trị viên cộng/trừ ví sau khi đã nhận/chuyển tiền thật qua ngân hàng. */
create or replace function public.admin_adjust_wallet(p_phone text, p_amount bigint, p_reason text) returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid;
begin
  perform private.need_admin();
  select id into u from profiles where phone = p_phone for update;
  if not found then raise exception 'Không tìm thấy tài khoản có số điện thoại này.'; end if;
  if (select wallet from profiles where id = u) + p_amount < 0 then raise exception 'Số dư ví không đủ để trừ.'; end if;
  perform private.add_wallet(u, p_amount, coalesce(private.clean(p_reason, 200), 'Điều chỉnh bởi quản trị viên'));
  perform private.notify(u, 'system', 'Ví VHFresh Pay thay đổi', 'Số dư thay đổi ' || private.vnd(p_amount) || '.');
  return (select wallet from profiles where id = u);
end $$;

/* ---------- Mua định kỳ và tác vụ hẹn giờ ---------- */

create or replace function private.run_subscription(p_id text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s subscriptions; pr products; va variants; sh shops; ad addresses; cfg app_settings;
  v_sub int; v_ship int; v_disc int; v_id text; v_why text;
begin
  select * into s from subscriptions where id = p_id for update;
  if not found then return; end if;
  update subscriptions set next_at = now() + make_interval(days => every_days) where id = s.id;
  select * into cfg from app_settings;
  select * into pr from products where id = s.product_id;
  select * into sh from shops where id = pr.shop_id;
  select * into ad from addresses where user_id = s.user_id order by is_default desc, created_at limit 1;
  select * into va from variants where product_id = s.product_id and id = s.variant_id for update;
  if pr.hidden or pr.banned or pr.review <> 'approved' or sh.status <> 'active' or va.id is null then v_why := 'Sản phẩm trong gói mua định kỳ đã ngừng bán.';
  elsif ad.id is null then v_why := 'Bạn chưa có địa chỉ nhận hàng. Vui lòng thêm địa chỉ.';
  elsif va.stock < s.qty then v_why := pr.name || ' (' || va.name || ') tạm hết hàng. Shop sẽ giao ở đợt sau.';
  end if;
  if v_why is not null then
    perform private.notify(s.user_id, 'order', 'Chưa tạo được đơn định kỳ', v_why);
    return;
  end if;
  update variants set stock = stock - s.qty where product_id = va.product_id and id = va.id;
  v_sub := va.price * s.qty;
  v_ship := case when v_sub >= cfg.freeship_threshold then 0 else private.zone_fee('fast', sh.location, ad.province) end;
  v_disc := round(v_sub * cfg.subscription_discount / 100);
  v_id := private.new_order_id();
  insert into orders (id, request_id, buyer_id, shop_id, items, subtotal, shipping_fee, discount, total, platform_discount, commission_percent, payment, shipping_method, address, note, subscription_id, timeline)
  values (v_id, gen_random_uuid(), s.user_id, sh.id,
    jsonb_build_array(jsonb_build_object('productId', pr.id, 'variantId', va.id, 'name', pr.name, 'variantName', va.name, 'image', coalesce(pr.images[1], ''), 'price', va.price, 'qty', s.qty)),
    v_sub, v_ship, v_disc, v_sub + v_ship - v_disc,
    v_disc, cfg.commission_percent, 'cod', 'Nhanh',
    jsonb_build_object('id', ad.id, 'name', ad.name, 'phone', ad.phone, 'detail', ad.detail, 'ward', ad.ward, 'district', ad.district, 'province', ad.province, 'isDefault', ad.is_default),
    'Đơn mua định kỳ', s.id, private.timeline_add('[]', 'pending'));
  update subscriptions set order_ids = v_id || order_ids where id = s.id;
  perform private.notify(s.user_id, 'order', 'Đã tạo đơn định kỳ', 'Đơn ' || v_id || ': ' || s.qty || ' x ' || pr.name || '. Thanh toán khi nhận hàng.', v_id);
  perform private.notify(m, 'order', 'Shop có đơn mới', 'Đơn định kỳ ' || v_id || ' đang chờ bạn xác nhận.', v_id, sh.id) from private.managers(sh.id) m;
end $$;

create or replace function public.save_subscription(p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); v_id text := 'S' || upper(substr(md5(gen_random_uuid()::text), 1, 12)); v_next timestamptz := to_timestamp((p->>'nextAt')::numeric / 1000);
begin
  if not exists (select 1 from products pr join variants v on v.product_id = pr.id join shops s on s.id = pr.shop_id
      where pr.id = p->>'productId' and v.id = p->>'variantId' and pr.review = 'approved' and not pr.hidden and not pr.banned and s.owner_id is distinct from me) then
    raise exception 'Không đăng ký được sản phẩm này.';
  end if;
  if (select count(*) from subscriptions where user_id = me) >= 30 then raise exception 'Bạn đã có quá nhiều gói mua định kỳ.'; end if;
  insert into subscriptions (id, user_id, product_id, variant_id, qty, every_days, next_at)
  values (v_id, me, p->>'productId', p->>'variantId', (p->>'qty')::int, (p->>'everyDays')::int, least(greatest(v_next, now()), now() + interval '60 days'));
  if v_next <= now() + interval '1 minute' then
    perform private.run_subscription(v_id);
  else
    perform private.notify(me, 'system', 'Đã đăng ký mua định kỳ', 'Đơn đầu tiên sẽ được tạo vào ' || to_char(v_next at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY') || '.');
  end if;
end $$;

create or replace function public.update_subscription(p_id text, p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update subscriptions set
    every_days = coalesce((p->>'everyDays')::int, every_days), qty = coalesce((p->>'qty')::int, qty), active = coalesce((p->>'active')::boolean, active),
    next_at = case when p ? 'nextAt' then least(greatest(to_timestamp((p->>'nextAt')::numeric / 1000), now()), now() + interval '60 days') else next_at end
  where id = p_id and user_id = private.me();
end $$;

create or replace function public.cancel_subscription(p_id text) returns void language sql security definer set search_path = public, pg_temp as
$$ delete from subscriptions where id = p_id and user_id = private.me() $$;

create or replace function public.run_subscription_now(p_id text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from subscriptions where id = p_id and user_id = private.me()) then raise exception 'Không tìm thấy gói mua định kỳ.'; end if;
  perform private.run_subscription(p_id);
end $$;

create or replace function private.auto_complete(p_id text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o orders;
begin
  select * into o from orders where id = p_id and status = 'shipping' for update;
  if not found then return; end if;
  update orders set status = 'delivered', timeline = private.timeline_add(timeline, 'delivered'), delivered_at = now() where id = o.id;
  perform private.on_delivered(o);
  perform private.notify(o.buyer_id, 'order', 'Đơn hàng đã hoàn tất', 'Đơn ' || o.id || ' được tự động xác nhận đã giao. Nếu chưa nhận được hàng, hãy gửi yêu cầu trả hàng hoặc chat với shop.', o.id);
end $$;

/* Chạy mỗi 5 phút (pg_cron): tạo đơn định kỳ đến hạn, nhắc Flash Sale đã mở. */
create or replace function private.run_due_jobs() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  for r in select id from subscriptions where active and next_at <= now() order by next_at limit 500 loop
    begin
      perform private.run_subscription(r.id);
    exception when others then
      raise warning 'Gói định kỳ % lỗi: %', r.id, sqlerrm; -- một gói lỗi không chặn các gói khác
    end;
  end loop;
  -- Khách quên bấm "Đã nhận hàng": tự hoàn tất sau auto_complete_days ngày kể từ lúc giao cho vận chuyển
  for r in select o.id from orders o, app_settings c where o.status = 'shipping'
      and o.timeline @> '[{"status":"shipping"}]'
      and (select max((t->>'at')::bigint) from jsonb_array_elements(o.timeline) t) < private.ms(now() - make_interval(days => c.auto_complete_days)) limit 500 loop
    begin
      perform private.auto_complete(r.id);
    exception when others then
      raise warning 'Tự hoàn tất đơn % lỗi: %', r.id, sqlerrm;
    end;
  end loop;
  perform private.run_money_jobs();
  for r in delete from flash_reminders f using products p where p.id = f.product_id and f.starts_at <= now() returning f.user_id, p.name loop
    perform private.notify(r.user_id, 'promo', '⚡ Flash Sale đã bắt đầu', r.name || ' đang giảm giá. Số lượng có hạn!');
  end loop;
end $$;


-- ===== 0003_api.sql =====
-- VHFresh: hàm đọc dữ liệu và các thao tác còn lại của người mua, người bán, quản trị.

/* ---------- Đọc dữ liệu (trả về đúng dạng các kiểu trong src/data/types.ts) ---------- */

create or replace function private.voucher_json(v public.vouchers) returns jsonb language sql stable as $$
  select jsonb_strip_nulls(jsonb_build_object('id', v.id, 'code', v.code, 'title', v.title, 'type', v.type, 'value', v.value, 'maxDiscount', v.max_discount,
    'minOrder', v.min_order, 'shopId', v.shop_id, 'expiresInDays', greatest(1, ceil(extract(epoch from v.expires_at - now()) / 86400)), 'createdAt', private.ms(v.created_at)))
$$;

/* Shop, sản phẩm, khuyến mãi. Người bán thấy thêm hàng ẩn/chờ duyệt của mình; quản trị viên thấy tất cả. */
create or replace function public.get_catalog() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  me uuid := auth.uid();
  adm boolean := private.is_admin();
  v_shops jsonb; v_products jsonb; v_questions jsonb;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', s.id, 'name', s.name, 'logo', s.logo, 'isMall', s.is_mall, 'location', s.location, 'description', s.description, 'status', s.status,
      'ownerId', s.owner_id, 'managed', case when s.owner_id = me or (s.owner_id is null and adm) then true end,
      'cover', s.cover, 'banners', to_jsonb(s.banners), 'featured', to_jsonb(s.featured), 'featuredTitle', s.featured_title, 'createdAt', private.ms(s.created_at),
      'joinedYears', floor(extract(epoch from now() - s.created_at) / 31557600),
      'followers', (select count(*) from follows f where f.shop_id = s.id and f.user_id is distinct from me), -- app tự cộng 1 nếu mình đang theo dõi
      'rating', coalesce((select round(avg((r.shipping + r.packing + r.service) / 3.0), 1) from shop_ratings r where r.shop_id = s.id), 0),
      'responseRate', coalesce((select round(100.0 * count(*) filter (where c.answered) / nullif(count(*), 0))
         from (select exists (select 1 from messages m where m.conversation_id = cv.id and m.sender = 'shop') as answered from conversations cv where cv.shop_id = s.id) c), 100)
    )) order by s.is_mall desc, s.created_at), '[]')
  into v_shops from shops s where s.status = 'active' or s.owner_id = me or adm;

  with vis as (
    select p.*, s.location from products p join shops s on s.id = p.shop_id
    where adm or s.owner_id = me or (p.review = 'approved' and not p.hidden and not p.banned and s.status = 'active')
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'name', p.name, 'categoryId', p.category_id, 'shopId', p.shop_id, 'images', to_jsonb(p.images), 'video', p.video, 'description', p.description,
      'tags', to_jsonb(p.tags), 'hidden', nullif(p.hidden, false), 'banned', nullif(p.banned, false), 'review', p.review, 'sold', p.sold, 'location', p.location,
      'rating', case when p.rating_count = 0 then 0 else round(p.rating_sum::numeric / p.rating_count, 1) end, 'ratingCount', p.rating_count, 'createdAt', private.ms(p.created_at),
      'variants', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', v.id, 'name', v.name, 'price', v.price, 'originalPrice', v.original_price, 'stock', v.stock)) order by v.position, v.id), '[]') from variants v where v.product_id = p.id),
      'reviews', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', r.id, 'user', r.user_name, 'rating', r.rating, 'text', r.text, 'variant', r.variant_name,
           'images', case when r.images = '{}' then null else to_jsonb(r.images) end, 'sellerReply', r.seller_reply, 'at', private.ms(r.created_at),
           'daysAgo', floor(extract(epoch from now() - r.created_at) / 86400))) order by r.created_at desc), '[]')
         from (select * from reviews x where x.product_id = p.id and not x.hidden order by x.created_at desc limit 20) r)
    )) order by p.created_at desc, p.id), '[]')
  into v_products from vis p;

  select coalesce(jsonb_object_agg(q.product_id, q.list), '{}') into v_questions from (
    select q.product_id, jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', q.id, 'user', q.user_name, 'text', q.text, 'at', private.ms(q.created_at), 'answer', q.answer, 'answerAt', private.ms(q.answered_at))) order by q.created_at desc) as list
    from (select *, row_number() over (partition by product_id order by created_at desc) as n from questions) q where q.n <= 30 group by q.product_id
  ) q;

  return jsonb_build_object(
    'settings', private.settings_json(), 'shops', v_shops, 'products', v_products, 'questions', v_questions,
    'vouchers', (select coalesce(jsonb_agg(private.voucher_json(v) order by v.created_at desc), '[]') from private.usable_vouchers(me) v),
    'deals', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'shopId', d.shop_id, 'minQty', d.min_qty, 'percent', d.percent) order by d.min_qty), '[]') from deals d),
    'flash', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'productId', f.product_id, 'slot', f.slot, 'price', f.price, 'total', f.total, 'sold', f.sold) order by f.starts_at), '[]') from flash_entries f where f.ends_at > now() - interval '1 day'),
    'shopRatings', (select coalesce(jsonb_object_agg(x.shop_id, x.list), '{}') from (
        select r.shop_id, jsonb_agg(jsonb_build_object('orderId', '', 'user', r.user_name, 'shipping', r.shipping, 'packing', r.packing, 'service', r.service, 'at', private.ms(r.created_at)) order by r.created_at desc) as list
        from (select *, row_number() over (partition by shop_id order by created_at desc) as n from shop_ratings) r where r.n <= 200 group by r.shop_id) x)
  );
end $$;

create or replace function private.thread_json(c public.conversations) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', m.id::text, 'from', m.sender, 'text', m.text, 'productId', m.product_id, 'orderId', m.order_id, 'image', m.image, 'at', private.ms(m.created_at))) order by m.id), '[]')
  from (select * from messages x where x.conversation_id = c.id order by x.id desc limit 100) m
$$;

/* Mọi dữ liệu riêng của người đang đăng nhập. Hội thoại phía shop có khóa "shopId~buyerId". */
create or replace function public.get_mine() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.me(); u profiles; adm boolean;
  v_shops text[];
begin
  select * into u from profiles where id = me;
  if not found then
    perform private.new_profile(me, (select phone from auth.users where id = me));
    select * into u from profiles where id = me;
  end if;
  adm := u.is_admin;
  select coalesce(array_agg(id), '{}') into v_shops from shops where owner_id = me or (owner_id is null and adm);
  return jsonb_build_object(
    'user', jsonb_strip_nulls(jsonb_build_object('id', u.id, 'name', u.name, 'phone', coalesce(u.phone, ''), 'email', u.email, 'avatar', u.avatar, 'gender', u.gender, 'birthday', u.birthday, 'isAdmin', u.is_admin, 'referralCode', u.referral_code)),
    'coins', u.coins, 'wallet', u.wallet, 'invoiceInfo', u.invoice_info, 'referralRewarded', u.referral_rewarded,
    'referredBy', (select referral_code from profiles where id = u.referred_by),
    'invited', (select coalesce(jsonb_agg(jsonb_build_object('name', private.mask_name(f.name), 'at', private.ms(f.created_at)) order by f.created_at desc), '[]') from profiles f where f.referred_by = me and f.referral_rewarded),
    'coinHistory', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id::text, 'amount', c.amount, 'reason', c.reason, 'at', private.ms(c.created_at)) order by c.id desc), '[]') from (select * from coin_entries where user_id = me order by id desc limit 100) c),
    'walletHistory', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', w.id::text, 'amount', w.amount, 'reason', w.reason, 'orderId', w.order_id, 'at', private.ms(w.created_at))) order by w.id desc), '[]') from (select * from wallet_entries where user_id = me order by id desc limit 200) w),
    'checkins', (select coalesce(jsonb_agg(to_char(day, 'YYYY-MM-DD') order by day), '[]') from (select day from checkins where user_id = me order by day desc limit 60) c),
    'spins', (select coalesce(jsonb_agg(jsonb_build_object('prize', prize, 'at', private.ms(created_at)) order by day desc), '[]') from (select * from spins where user_id = me order by day desc limit 20) s),
    'lastSpinDay', (select to_char(max(day), 'YYYY-MM-DD') from spins where user_id = me),
    'addresses', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'phone', a.phone, 'detail', a.detail, 'ward', a.ward, 'district', a.district, 'province', a.province, 'isDefault', a.is_default) order by a.created_at), '[]') from addresses a where a.user_id = me),
    'favorites', (select coalesce(jsonb_agg(product_id order by created_at desc), '[]') from favorites where user_id = me),
    'followedShops', (select coalesce(jsonb_agg(shop_id order by created_at), '[]') from follows where user_id = me),
    'savedVouchers', (select coalesce(jsonb_agg(voucher_id), '[]') from saved_vouchers where user_id = me),
    'flashReminders', (select coalesce(jsonb_agg(jsonb_build_object('productId', product_id, 'slot', slot)), '[]') from flash_reminders where user_id = me),
    'priceWatch', (select coalesce(jsonb_agg(jsonb_build_object('productId', product_id, 'price', price, 'inStock', in_stock, 'at', private.ms(created_at)) order by created_at desc), '[]') from price_watches where user_id = me),
    'subscriptions', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'productId', product_id, 'variantId', variant_id, 'qty', qty, 'everyDays', every_days, 'nextAt', private.ms(next_at), 'active', active, 'orders', to_jsonb(order_ids), 'createdAt', private.ms(created_at)) order by created_at desc), '[]') from subscriptions where user_id = me),
    'notifications', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', n.id::text, 'kind', n.kind, 'title', n.title, 'body', n.body, 'orderId', n.order_id, 'shopId', n.shop_id, 'read', n.read, 'at', private.ms(n.created_at))) order by n.id desc), '[]') from (select * from notifications where user_id = me order by id desc limit 100) n),
    'orders', (select coalesce(jsonb_agg(private.order_json(o) order by o.created_at desc), '[]') from (select * from orders where buyer_id = me order by created_at desc limit 200) o),
    'shopOrders', (select coalesce(jsonb_agg(private.order_json(o) order by o.created_at desc), '[]') from (select * from orders where shop_id = any (v_shops) and (payment <> 'bank' or paid_at is not null) order by created_at desc limit 500) o),
    'adminOrders', case when adm then (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'shopId', o.shop_id, 'total', o.total, 'status', o.status, 'createdAt', private.ms(o.created_at)) order by o.created_at desc), '[]') from (select * from orders order by created_at desc limit 1000) o) else '[]'::jsonb end,
    'reports', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', r.id, 'target', r.target, 'targetId', r.target_id, 'reason', r.reason, 'note', r.note, 'status', r.status, 'at', private.ms(r.created_at))) order by r.created_at desc), '[]') from (select * from reports where adm or user_id = me order by created_at desc limit 200) r),
    'threads', (select coalesce(jsonb_agg(jsonb_build_object(
        'key', case when c.buyer_id = me then c.shop_id else c.shop_id || '~' || c.buyer_id end, 'shopId', c.shop_id,
        'buyerName', coalesce((select name from profiles where id = c.buyer_id), 'Khách hàng'),
        'buyerReadAt', private.ms(c.buyer_read_at), 'shopReadAt', private.ms(c.shop_read_at), 'blockedBy', c.blocked_by, 'messages', private.thread_json(c)) order by c.last_at desc), '[]')
      from (select * from conversations where buyer_id = me or shop_id = any (v_shops) order by last_at desc limit 100) c)
  ) || private.finance_json(me, adm);
end $$;

/* ---------- Tài khoản và lựa chọn của người mua ---------- */

create or replace function public.update_profile(p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update profiles set
    name = coalesce(private.clean(p->>'name', 60), name),
    email = case when p ? 'email' then private.clean(p->>'email', 200) else email end,
    avatar = case when p ? 'avatar' then private.media(p->>'avatar') else avatar end,
    gender = case when p ? 'gender' then p->>'gender' else gender end,
    birthday = case when p ? 'birthday' then private.clean(p->>'birthday', 10) else birthday end
  where id = private.me();
end $$;

create or replace function public.save_address(p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); v_id text := p->>'id'; v_default boolean := coalesce((p->>'isDefault')::boolean, false);
begin
  if coalesce(p->>'phone', '') !~ '^0\d{9}$' then raise exception 'Số điện thoại gồm 10 số, bắt đầu bằng 0.'; end if;
  if private.clean(p->>'name', 60) is null or private.clean(p->>'detail', 200) is null then raise exception 'Vui lòng nhập tên và địa chỉ chi tiết.'; end if;
  if not exists (select 1 from private.provinces where name = p->>'province') then raise exception 'Vui lòng chọn tỉnh, thành phố.'; end if;
  perform 1 from profiles where id = me for update;
  if exists (select 1 from addresses where id = v_id and user_id <> me) then raise exception 'Địa chỉ không hợp lệ.'; end if;
  if not exists (select 1 from addresses where user_id = me and id is distinct from v_id) then v_default := true; end if;
  if (select count(*) from addresses where user_id = me) >= 30 and not exists (select 1 from addresses where id = v_id) then raise exception 'Bạn đã lưu quá nhiều địa chỉ.'; end if;
  if v_default then update addresses set is_default = false where user_id = me; end if;
  insert into addresses (id, user_id, name, phone, detail, ward, district, province, is_default)
  values (coalesce(private.clean(v_id, 40), gen_random_uuid()::text), me, private.clean(p->>'name', 60), p->>'phone', private.clean(p->>'detail', 200), coalesce(private.clean(p->>'ward', 100), ''), coalesce(private.clean(p->>'district', 100), ''), p->>'province', v_default)
  on conflict (id) do update set name = excluded.name, phone = excluded.phone, detail = excluded.detail, ward = excluded.ward, district = excluded.district, province = excluded.province, is_default = excluded.is_default;
  if not exists (select 1 from addresses where user_id = me and is_default) then
    update addresses set is_default = true where id = (select id from addresses where user_id = me order by created_at limit 1);
  end if;
end $$;

create or replace function public.delete_address(p_id text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me();
begin
  delete from addresses where id = p_id and user_id = me;
  if not exists (select 1 from addresses where user_id = me and is_default) then
    update addresses set is_default = true where id = (select id from addresses where user_id = me order by created_at limit 1);
  end if;
end $$;

create or replace function public.set_favorite(p_product text, p_on boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_on then insert into favorites (user_id, product_id) values (private.me(), p_product) on conflict do nothing;
  else delete from favorites where user_id = private.me() and product_id = p_product; end if;
end $$;

create or replace function public.set_follow(p_shop text, p_on boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_on then insert into follows (user_id, shop_id) values (private.me(), p_shop) on conflict do nothing;
  else delete from follows where user_id = private.me() and shop_id = p_shop; end if;
end $$;

create or replace function public.save_voucher(p_id text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me();
begin
  if not exists (select 1 from private.usable_vouchers(me) v where v.id = p_id) then raise exception 'Voucher không còn dùng được.'; end if;
  insert into saved_vouchers values (me, p_id) on conflict do nothing;
end $$;

create or replace function public.set_flash_reminder(p_product text, p_slot text, p_on boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_on then
    insert into flash_reminders (user_id, product_id, slot, starts_at)
    select private.me(), f.product_id, f.slot, f.starts_at from flash_entries f where f.product_id = p_product and f.slot = p_slot and f.starts_at > now() on conflict do nothing;
  else delete from flash_reminders where user_id = private.me() and product_id = p_product and slot = p_slot; end if;
end $$;

create or replace function private.price_now(p_product text) returns table (price int, in_stock boolean) language sql stable security definer set search_path = public, pg_temp as
$$ select min(v.price), coalesce(sum(v.stock), 0) > 0 from variants v where v.product_id = p_product $$;

create or replace function public.set_price_watch(p_product text, p_on boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_on then
    insert into price_watches (user_id, product_id, price, in_stock)
    select private.me(), p_product, n.price, n.in_stock from private.price_now(p_product) n where n.price is not null on conflict do nothing;
  else delete from price_watches where user_id = private.me() and product_id = p_product; end if;
end $$;

create or replace function public.read_notifications(p_id text) returns void language sql security definer set search_path = public, pg_temp as
$$ update notifications set read = true where user_id = private.me() and not read and (p_id is null or id::text = p_id) $$;

/* ---------- Đánh giá, hỏi đáp, báo cáo ---------- */

create or replace function public.add_review(p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); o orders; it jsonb; v_rating int := (p->>'rating')::int;
begin
  select * into o from orders where id = p->>'orderId' and buyer_id = me for update;
  if not found or o.status <> 'delivered' then raise exception 'Chỉ đánh giá được đơn đã nhận hàng.'; end if;
  select x into it from jsonb_array_elements(o.items) x where x->>'productId' = p->>'productId' and x->>'variantId' = p->>'variantId';
  if it is null then raise exception 'Sản phẩm không có trong đơn hàng này.'; end if;
  insert into reviews (product_id, user_id, order_id, variant_id, variant_name, user_name, rating, text, images)
  values (p->>'productId', me, o.id, p->>'variantId', it->>'variantName', private.mask_name((select name from profiles where id = me)), v_rating, coalesce(private.clean(p->>'text', 2000), ''), private.media_list(p->'images', 5))
  on conflict do nothing;
  if found then update products set rating_sum = rating_sum + v_rating, rating_count = rating_count + 1 where id = p->>'productId'; end if;
  update orders set reviewed = true where id = o.id;
end $$;

create or replace function public.rate_shop(p_order text, p_shipping int, p_packing int, p_service int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); o orders;
begin
  select * into o from orders where id = p_order and buyer_id = me for update;
  if not found or o.status <> 'delivered' then raise exception 'Chỉ đánh giá được đơn đã nhận hàng.'; end if;
  insert into shop_ratings (order_id, shop_id, user_name, shipping, packing, service)
  values (o.id, o.shop_id, private.mask_name((select name from profiles where id = me)), p_shipping, p_packing, p_service) on conflict do nothing;
  update orders set shop_rated = true where id = o.id;
end $$;

create or replace function public.reply_review(p_id uuid, p_text text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_shop text;
begin
  select p.shop_id into v_shop from reviews r join products p on p.id = r.product_id where r.id = p_id;
  perform private.need_shop(v_shop);
  update reviews set seller_reply = private.clean(p_text, 1000) where id = p_id;
end $$;

create or replace function public.ask_question(p_product text, p_text text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); v_shop text; v_name text;
begin
  if length(coalesce(private.clean(p_text, 500), '')) < 5 then raise exception 'Câu hỏi quá ngắn.'; end if;
  if (select count(*) from questions where user_id = me and created_at > now() - interval '1 day') >= 30 then raise exception 'Bạn đã gửi quá nhiều câu hỏi hôm nay.'; end if;
  select shop_id, name into v_shop, v_name from products where id = p_product;
  if not found then raise exception 'Không tìm thấy sản phẩm.'; end if;
  insert into questions (product_id, user_id, user_name, text) values (p_product, me, private.mask_name((select name from profiles where id = me)), private.clean(p_text, 500));
  perform private.notify(m, 'system', 'Khách hỏi về sản phẩm', '"' || v_name || '" có câu hỏi mới.', null, v_shop) from private.managers(v_shop) m;
end $$;

create or replace function public.answer_question(p_id uuid, p_text text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare q questions; pr products;
begin
  select * into q from questions where id = p_id;
  select * into pr from products where id = q.product_id;
  perform private.need_shop(pr.shop_id);
  if private.clean(p_text, 1000) is null then raise exception 'Vui lòng nhập câu trả lời.'; end if;
  update questions set answer = private.clean(p_text, 1000), answered_at = now() where id = p_id;
  perform private.notify(q.user_id, 'system', 'Shop đã trả lời câu hỏi', 'Câu hỏi của bạn về "' || pr.name || '" đã có câu trả lời.');
end $$;

create or replace function public.add_report(p_target text, p_target_id text, p_reason text, p_note text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me();
begin
  if not ((p_target = 'review' and exists (select 1 from reviews where id::text = p_target_id and not hidden)) or (p_target = 'product' and exists (select 1 from products where id = p_target_id)) or (p_target = 'shop' and exists (select 1 from shops where id = p_target_id))) then raise exception 'Nội dung báo cáo không hợp lệ.'; end if;
  if exists (select 1 from reports where user_id = me and target_id = p_target_id and status = 'open') then raise exception 'Bạn đã báo cáo nội dung này, VHFresh đang xem xét.'; end if;
  insert into reports (user_id, target, target_id, reason, note) values (me, p_target, p_target_id, coalesce(private.clean(p_reason, 200), 'Khác'), private.clean(p_note, 1000));
  perform private.notify(me, 'system', 'Đã nhận báo cáo', 'Cảm ơn bạn. VHFresh sẽ xem xét báo cáo trong vòng 24 giờ.');
  perform private.notify(a.id, 'system', 'Có báo cáo vi phạm mới', 'Vào Quản trị sàn để xem và xử lý.') from profiles a where a.is_admin;
end $$;

/* ---------- Tin nhắn ---------- */

/* p_buyer null: người gọi là người mua; có giá trị: người gọi trả lời với tư cách shop. */
create or replace function public.send_message(p_shop text, p_buyer uuid, p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.me(); c conversations; v_side text := case when p_buyer is null then 'me' else 'shop' end;
  v_buyer uuid := coalesce(p_buyer, me);
  v_text text := coalesce(private.clean(p->>'text', 2000), ''); v_image text := private.media(p->>'image');
begin
  if v_side = 'shop' then perform private.need_shop(p_shop);
  elsif private.manages(p_shop) then raise exception 'Đây là shop của bạn. Hãy trả lời khách trong Kênh người bán.'; end if;
  if v_text = '' and v_image is null and p->>'productId' is null and p->>'orderId' is null then return; end if;
  if v_side = 'shop' then
    select * into c from conversations where shop_id = p_shop and buyer_id = v_buyer;
    if not found and not exists (select 1 from orders where shop_id = p_shop and buyer_id = v_buyer) then raise exception 'Khách này chưa từng liên hệ hoặc mua hàng của shop.'; end if;
  end if;
  if exists (select 1 from conversations where shop_id = p_shop and buyer_id = v_buyer and blocked_by is not null) then raise exception 'Hội thoại đã bị chặn nên không gửi được tin.'; end if;
  insert into conversations (shop_id, buyer_id) values (p_shop, v_buyer) on conflict (shop_id, buyer_id) do update set last_at = clock_timestamp() returning * into c;
  if (select count(*) from messages where conversation_id = c.id and sender = v_side and created_at > now() - interval '1 minute') >= 30 then raise exception 'Bạn gửi tin quá nhanh, vui lòng chờ một chút.'; end if;
  insert into messages (conversation_id, sender, text, product_id, order_id, image)
  values (c.id, v_side, v_text, p->>'productId', (select id from orders where id = p->>'orderId' and shop_id = p_shop and buyer_id = v_buyer), v_image);
  if v_side = 'me' then update conversations set buyer_read_at = clock_timestamp() where id = c.id; else update conversations set shop_read_at = clock_timestamp() where id = c.id; end if;
  perform private.ping(v_buyer);
  perform private.ping(m) from private.managers(p_shop) m;
  -- Không đưa nội dung tin nhắn vào thông báo đẩy
  if v_side = 'shop' then
    perform private.push(v_buyer, (select name from shops where id = p_shop), 'Bạn có tin nhắn mới', jsonb_build_object('chatShopId', p_shop));
  else
    perform private.push(m, 'Tin nhắn mới từ khách', 'Mở Kênh người bán để trả lời', jsonb_build_object('chatShopId', p_shop, 'chatBuyerId', v_buyer)) from private.managers(p_shop) m;
  end if;
end $$;

create or replace function public.read_chat(p_shop text, p_buyer uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_buyer is null then update conversations set buyer_read_at = clock_timestamp() where shop_id = p_shop and buyer_id = private.me();
  else
    perform private.need_shop(p_shop);
    update conversations set shop_read_at = clock_timestamp() where shop_id = p_shop and buyer_id = p_buyer;
  end if;
end $$;

/* ---------- Người bán ---------- */

create or replace function public.register_shop(p jsonb) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); v_id text := 'S' || upper(substr(md5(gen_random_uuid()::text), 1, 12)); v_name text := private.clean(p->>'name', 40); old shops;
begin
  if length(coalesce(v_name, '')) < 3 then raise exception 'Tên shop cần ít nhất 3 ký tự.'; end if;
  if coalesce(p->>'phone', '') !~ '^0\d{9}$' then raise exception 'Số điện thoại liên hệ không hợp lệ.'; end if;
  if not exists (select 1 from private.provinces where name = p->>'location') then raise exception 'Vui lòng chọn nơi gửi hàng.'; end if;
  perform 1 from profiles where id = me for update;
  select * into old from shops where owner_id = me;
  if old.id is not null and old.status <> 'rejected' then raise exception 'Mỗi tài khoản chỉ mở được một shop.'; end if;
  if exists (select 1 from shops where lower(name) = lower(v_name) and id is distinct from old.id) then raise exception 'Tên shop đã tồn tại, vui lòng chọn tên khác.'; end if;
  if old.id is not null then -- hồ sơ bị từ chối được gửi lại
    v_id := old.id;
    update shops set name = v_name, logo = private.media(p->>'logo'), phone = p->>'phone', location = p->>'location', description = coalesce(private.clean(p->>'description', 1000), ''), status = 'pending' where id = v_id;
  else
    insert into shops (id, owner_id, name, logo, phone, location, description) values (v_id, me, v_name, private.media(p->>'logo'), p->>'phone', p->>'location', coalesce(private.clean(p->>'description', 1000), ''));
  end if;
  perform private.notify(me, 'system', 'Đã nhận hồ sơ mở shop', 'Shop "' || v_name || '" đang chờ VHFresh duyệt (thường trong 24 giờ).');
  perform private.notify(a.id, 'system', 'Shop mới chờ duyệt', 'Shop "' || v_name || '" vừa gửi hồ sơ.') from profiles a where a.is_admin;
  return v_id;
end $$;

create or replace function public.decorate_shop(p_shop text, p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.need_shop(p_shop);
  update shops set cover = private.media(p->>'cover'), banners = private.media_list(p->'banners', 3), featured_title = private.clean(p->>'featuredTitle', 40),
    featured = (select coalesce(array_agg(x order by i), '{}') from jsonb_array_elements_text(coalesce(p->'featured', '[]')) with ordinality e(x, i) where i <= 6 and exists (select 1 from products where id = x and shop_id = p_shop))
  where id = p_shop;
end $$;

create or replace function public.save_product(p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id text := private.clean(p->>'id', 40); pr products; sh shops; v jsonb; v_new boolean; v_pos int := 0; v_price int; v_orig int; v_stock int; v_ids text[] := '{}'; w record;
  v_tags text[];
begin
  if v_id is null or v_id !~ '^[A-Za-z0-9_-]+$' then raise exception 'Mã sản phẩm không hợp lệ.'; end if;
  select * into pr from products where id = v_id for update;
  v_new := not found;
  select * into sh from shops where id = case when v_new then p->>'shopId' else pr.shop_id end;
  perform private.need_shop(sh.id);
  if sh.status in ('rejected', 'suspended') then raise exception 'Shop đang bị khóa hoặc chưa được duyệt nên không thêm, sửa được sản phẩm.'; end if;
  if private.clean(p->>'name', 200) is null then raise exception 'Vui lòng nhập tên sản phẩm.'; end if;
  if coalesce(array_length(private.media_list(p->'images', 9), 1), 0) = 0 then raise exception 'Vui lòng thêm ít nhất 1 ảnh.'; end if;
  if jsonb_typeof(p->'variants') is distinct from 'array' or jsonb_array_length(p->'variants') not between 1 and 30 then raise exception 'Sản phẩm cần từ 1 đến 30 phân loại.'; end if;
  -- Nhãn Mall và Bán chạy do sàn quyết định, người bán chỉ chọn được Freeship
  v_tags := case when sh.is_mall then array['mall'] else '{}'::text[] end || case when 'bestseller' = any (pr.tags) then array['bestseller'] else '{}'::text[] end
    || case when v_new or 'new' = any (pr.tags) then array['new'] else '{}'::text[] end || case when p->'tags' ? 'freeship' then array['freeship'] else '{}'::text[] end;

  if v_new then
    insert into products (id, shop_id, category_id, name, description, images, video, tags, review)
    values (v_id, sh.id, coalesce(private.clean(p->>'categoryId', 40), 'gia-vi'), private.clean(p->>'name', 200), coalesce(private.clean(p->>'description', 5000), ''), private.media_list(p->'images', 9), private.media(p->>'video'), v_tags,
      case when private.is_admin() then 'approved' else 'pending' end);
  else
    update products set category_id = coalesce(private.clean(p->>'categoryId', 40), category_id), name = private.clean(p->>'name', 200), description = coalesce(private.clean(p->>'description', 5000), ''),
      images = private.media_list(p->'images', 9), video = private.media(p->>'video'), tags = v_tags, review = case when review = 'rejected' then 'pending' else review end where id = v_id;
  end if;

  for v in select * from jsonb_array_elements(p->'variants') loop
    v_price := (v->>'price')::int; v_orig := nullif((v->>'originalPrice')::int, 0); v_stock := coalesce((v->>'stock')::int, 0);
    if private.clean(v->>'name', 80) is null or v->>'id' is null then raise exception 'Mỗi phân loại cần có tên và giá bán.'; end if;
    if v_price is null or v_price not between 1000 and 100000000 then raise exception 'Giá bán phải từ 1.000đ đến 100.000.000đ.'; end if;
    if v_orig is not null and v_orig not between v_price + 1 and 1000000000 then raise exception 'Giá gốc phải lớn hơn giá bán.'; end if;
    if v_stock not between 0 and 1000000 then raise exception 'Tồn kho không hợp lệ.'; end if;
    insert into variants (product_id, id, name, price, original_price, stock, position) values (v_id, left(v->>'id', 40), private.clean(v->>'name', 80), v_price, v_orig, v_stock, v_pos)
    on conflict (product_id, id) do update set name = excluded.name, price = excluded.price, original_price = excluded.original_price, stock = excluded.stock, position = excluded.position;
    v_ids := v_ids || left(v->>'id', 40); v_pos := v_pos + 1;
  end loop;
  delete from variants where product_id = v_id and id <> all (v_ids);

  if v_new then
    if not private.is_admin() then perform private.notify(a.id, 'system', 'Sản phẩm mới chờ duyệt', '"' || private.clean(p->>'name', 200) || '" của shop ' || sh.name || '.') from profiles a where a.is_admin; end if;
    return;
  end if;
  -- Báo cho người theo dõi giá
  for w in select x.user_id, x.price as old_price, x.in_stock as had, n.price, n.in_stock from price_watches x, private.price_now(v_id) n where x.product_id = v_id for update of x loop
    if w.price < w.old_price then
      perform private.notify(w.user_id, 'promo', 'Sản phẩm bạn theo dõi đã giảm giá', private.clean(p->>'name', 200) || ' giảm từ ' || private.vnd(w.old_price) || ' còn ' || private.vnd(w.price) || '.');
    elsif w.in_stock and not w.had then
      perform private.notify(w.user_id, 'promo', 'Sản phẩm bạn theo dõi đã có hàng lại', private.clean(p->>'name', 200) || ' đã có hàng trở lại. Mua ngay kẻo hết!');
    end if;
    update price_watches set price = w.price, in_stock = w.in_stock where user_id = w.user_id and product_id = v_id;
  end loop;
end $$;

create or replace function public.set_product_hidden(p_id text, p_hidden boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.need_shop((select shop_id from products where id = p_id));
  update products set hidden = p_hidden where id = p_id;
end $$;

create or replace function public.create_voucher(p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_shop text := p->>'shopId'; v_code text := upper(btrim(coalesce(p->>'code', ''))); v_type text := p->>'type'; v_value int := (p->>'value')::int;
begin
  if v_shop is null then perform private.need_admin(); else perform private.need_shop(v_shop); end if;
  if v_code !~ '^[A-Z0-9]{4,15}$' then raise exception 'Mã gồm 4–15 chữ in hoa hoặc số, không dấu.'; end if;
  if exists (select 1 from vouchers where code = v_code) then raise exception 'Mã này đã tồn tại.'; end if;
  if v_type not in ('percent', 'amount', 'freeship') or v_value is null or v_value < 1 or v_value > 100000000 or (v_type = 'percent' and v_value > 50) then raise exception 'Mức giảm không hợp lệ.'; end if;
  insert into vouchers (id, code, title, type, value, max_discount, min_order, shop_id, expires_at)
  values ('V' || upper(substr(md5(gen_random_uuid()::text), 1, 12)), v_code, coalesce(private.clean(p->>'title', 100), v_code), v_type, v_value, nullif((p->>'maxDiscount')::int, 0), greatest(0, coalesce((p->>'minOrder')::int, 0)), v_shop,
    now() + make_interval(days => least(365, greatest(1, coalesce((p->>'expiresInDays')::int, 7)))));
end $$;

create or replace function public.delete_voucher(p_id text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v vouchers;
begin
  select * into v from vouchers where id = p_id;
  if v.shop_id is null then perform private.need_admin(); else perform private.need_shop(v.shop_id); end if;
  update vouchers set deleted = true where id = p_id;
end $$;

create or replace function public.create_deal(p_shop text, p_qty int, p_percent int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.need_shop(p_shop);
  insert into deals (id, shop_id, min_qty, percent) values ('D' || upper(substr(md5(gen_random_uuid()::text), 1, 12)), p_shop, p_qty, p_percent)
  on conflict (shop_id, min_qty) do update set percent = excluded.percent;
end $$;

create or replace function public.delete_deal(p_id text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.need_shop((select shop_id from deals where id = p_id));
  delete from deals where id = p_id;
end $$;

create or replace function public.register_flash(p_product text, p_slot text, p_price int, p_total int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare pr products; v_start timestamptz; h int; v_list int; v_stock int;
begin
  select * into pr from products where id = p_product;
  perform private.need_shop(pr.shop_id);
  if pr.review <> 'approved' or pr.hidden or pr.banned then raise exception 'Sản phẩm phải đang bán mới đăng ký được Flash Sale.'; end if;
  if p_slot !~ '^\d{4}-\d{2}-\d{2}-(00|09|12|20)$' then raise exception 'Khung giờ không hợp lệ.'; end if;
  h := right(p_slot, 2)::int;
  v_start := (left(p_slot, 10)::date + make_interval(hours => h)) at time zone 'Asia/Ho_Chi_Minh';
  if v_start <= now() or v_start > now() + interval '8 days' then raise exception 'Chỉ đăng ký được khung giờ sắp tới trong 7 ngày.'; end if;
  select coalesce(original_price, price) into v_list from variants where product_id = pr.id order by position, id limit 1;
  select sum(stock) into v_stock from variants where product_id = pr.id;
  if p_price is null or p_price < 1000 or p_price > v_list * 0.95 then raise exception 'Giá Flash Sale phải thấp hơn giá niêm yết ít nhất 5%%.'; end if;
  if p_total is null or p_total not between 1 and v_stock then raise exception 'Số lượng phải từ 1 đến % (tồn kho).', v_stock; end if;
  insert into flash_entries (id, product_id, slot, starts_at, ends_at, price, total)
  values ('F' || upper(substr(md5(gen_random_uuid()::text), 1, 12)), pr.id, p_slot, v_start, v_start + make_interval(hours => case h when 0 then 9 when 9 then 3 when 12 then 8 else 4 end), p_price, p_total);
exception when unique_violation then raise exception 'Sản phẩm đã đăng ký khung giờ này.';
end $$;

create or replace function public.unregister_flash(p_id text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.need_shop((select p.shop_id from flash_entries f join products p on p.id = f.product_id where f.id = p_id));
  delete from flash_entries where id = p_id and starts_at > now();
  if not found then raise exception 'Khung giờ đã bắt đầu nên không hủy được.'; end if;
end $$;

/* ---------- Quản trị sàn ---------- */

create or replace function public.admin_set_shop(p_id text, p_status text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare s shops;
begin
  perform private.need_admin();
  update shops set status = p_status where id = p_id returning * into s;
  if not found then raise exception 'Không tìm thấy shop.'; end if;
  perform private.notify(s.owner_id, 'system', 'Cập nhật trạng thái shop', case p_status
    when 'active' then 'Shop "' || s.name || '" đã được duyệt và bắt đầu hiển thị với người mua.'
    when 'rejected' then 'Hồ sơ shop "' || s.name || '" chưa đạt yêu cầu. Vui lòng cập nhật thông tin và gửi lại.'
    when 'suspended' then 'Shop "' || s.name || '" bị tạm khóa do vi phạm quy định. Liên hệ hotline để được hỗ trợ.'
    else 'Shop "' || s.name || '" đang chờ duyệt.' end);
end $$;

create or replace function public.admin_review_product(p_id text, p_review text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare p products;
begin
  perform private.need_admin();
  update products set review = p_review where id = p_id returning * into p;
  if not found then raise exception 'Không tìm thấy sản phẩm.'; end if;
  perform private.notify((select owner_id from shops where id = p.shop_id), 'system', case p_review when 'approved' then 'Sản phẩm đã được duyệt' else 'Sản phẩm bị từ chối' end,
    case p_review when 'approved' then '"' || p.name || '" đã hiển thị trên VHFresh.' else '"' || p.name || '" chưa đạt yêu cầu. Hãy sửa lại thông tin rồi lưu để gửi duyệt lại.' end);
end $$;

create or replace function public.admin_resolve_report(p_id uuid, p_action text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r reports; v_shop text;
begin
  perform private.need_admin();
  if p_action not in ('dismiss', 'removeProduct', 'suspendShop', 'removeReview') then raise exception 'Thao tác không hợp lệ.'; end if;
  update reports set status = case p_action when 'dismiss' then 'dismissed' else 'actioned' end where id = p_id returning * into r;
  if not found then raise exception 'Không tìm thấy báo cáo.'; end if;
  if p_action = 'removeProduct' and r.target = 'product' then
    update products set banned = true where id = r.target_id returning shop_id into v_shop;
    perform private.notify((select owner_id from shops where id = v_shop), 'system', 'Sản phẩm bị gỡ', 'Một sản phẩm của shop bị gỡ do vi phạm quy định.');
  elsif p_action = 'removeReview' and r.target = 'review' then
    perform private.remove_review(r.target_id::uuid);
  elsif p_action = 'suspendShop' and r.target in ('shop', 'product') then
    perform public.admin_set_shop(case r.target when 'shop' then r.target_id else (select shop_id from products where id = r.target_id) end, 'suspended');
  end if;
end $$;


-- ===== 0004_platform.sql =====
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


-- ===== 0005_finance.sql =====
-- VHFresh: chuyển khoản ngân hàng, phí sàn và đối soát với shop, rút tiền, cài đặt sàn, xóa tài khoản, chặn chat, thông báo đẩy.

/* ---------- Thông báo đẩy ---------- */

/* Gửi qua dịch vụ của Expo. Lỗi gửi không bao giờ được làm hỏng đơn hàng. */
create or replace function private.push(p_user uuid, p_title text, p_body text, p_data jsonb default '{}') returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_messages jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', token, 'title', p_title, 'body', p_body, 'sound', 'default', 'data', jsonb_strip_nulls(p_data)))
    into v_messages from (select token from push_tokens where user_id = p_user order by updated_at desc limit 10) t;
  if v_messages is null then return; end if;
  perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := v_messages);
exception when others then
  raise warning 'Không gửi được thông báo đẩy: %', sqlerrm;
end $$;

create or replace function public.register_push(p_token text, p_platform text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me();
begin
  if coalesce(p_token, '') !~ '^Expo(nent)?PushToken\[[^\]\s]{1,200}\]$' then raise exception 'Mã thiết bị không hợp lệ.'; end if;
  insert into push_tokens (token, user_id, platform) values (p_token, me, private.clean(p_platform, 20))
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

create or replace function public.unregister_push(p_token text) returns void language sql security definer set search_path = public, pg_temp as
$$ delete from push_tokens where token = p_token and user_id = private.me() $$;

/* ---------- Cài đặt sàn ---------- */

create or replace function private.settings_json() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('freeshipThreshold', freeship_threshold, 'maxCoinPercent', max_coin_percent, 'orderCoinPercent', order_coin_percent,
    'checkinRewards', to_jsonb(checkin_rewards), 'referralReward', referral_reward, 'subscriptionDiscount', subscription_discount,
    'commissionPercent', commission_percent, 'returnDays', return_days, 'payoutMin', payout_min, 'bankExpireHours', bank_expire_hours, 'spinEnabled', spin_enabled,
    'bank', bank)
  from app_settings
$$;

create or replace function private.bank_json(p jsonb) returns jsonb language plpgsql immutable as $$
begin
  if coalesce(p->>'bin', '') !~ '^\d{6}$' or private.clean(p->>'name', 60) is null then raise exception 'Vui lòng chọn ngân hàng.'; end if;
  if coalesce(p->>'account', '') !~ '^[0-9A-Za-z]{4,19}$' then raise exception 'Số tài khoản không hợp lệ.'; end if;
  if private.clean(p->>'holder', 60) is null then raise exception 'Vui lòng nhập tên chủ tài khoản.'; end if;
  return jsonb_build_object('bin', p->>'bin', 'name', private.clean(p->>'name', 60), 'account', p->>'account', 'holder', upper(private.clean(p->>'holder', 60)));
end $$;

create or replace function public.admin_save_settings(p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.need_admin();
  if (p->>'commissionPercent')::numeric not between 0 and 50 or (p->>'orderCoinPercent')::numeric not between 0 and 20 or (p->>'maxCoinPercent')::numeric not between 0 and 100
    or (p->>'freeshipThreshold')::int < 0 or (p->>'referralReward')::int not between 0 and 1000000 then
    raise exception 'Giá trị cài đặt không hợp lệ.';
  end if;
  update app_settings set
    commission_percent = coalesce((p->>'commissionPercent')::numeric, commission_percent),
    order_coin_percent = coalesce((p->>'orderCoinPercent')::numeric, order_coin_percent),
    max_coin_percent = coalesce((p->>'maxCoinPercent')::numeric, max_coin_percent),
    freeship_threshold = coalesce((p->>'freeshipThreshold')::int, freeship_threshold),
    referral_reward = coalesce((p->>'referralReward')::int, referral_reward),
    bank = case when not p ? 'bank' then bank when jsonb_typeof(p->'bank') = 'object' then private.bank_json(p->'bank') end;
end $$;

/* ---------- Chuyển khoản ngân hàng ---------- */

/* Số tiền còn phải trả của một mã chuyển khoản (đơn đã hủy thì không tính). */
create or replace function private.pay_due(p_code text) returns bigint language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce(sum(total), 0) from orders where pay_code = p_code and status = 'pending' and paid_at is null $$;

/* Quản trị viên xác nhận đã thấy tiền trong tài khoản ngân hàng. Tiền thừa, hoặc tiền về sau khi đơn đã hủy, được cộng vào ví khách. */
create or replace function public.admin_confirm_payment(p_code text, p_amount bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare b bank_payments; o orders; v_due bigint := 0; v_extra bigint;
begin
  perform private.need_admin();
  select * into b from bank_payments where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'Không tìm thấy mã chuyển khoản.'; end if;
  if b.confirmed_at is not null then raise exception 'Mã này đã được xác nhận trước đó.'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Vui lòng nhập số tiền đã nhận.'; end if;
  perform 1 from orders where pay_code = b.code order by id for update;
  v_due := private.pay_due(b.code);
  if p_amount < v_due then
    raise exception 'Khách chuyển thiếu %. Hãy liên hệ khách chuyển thêm rồi xác nhận tổng số tiền.', private.vnd(v_due - p_amount);
  end if;
  update bank_payments set confirmed_at = now(), confirmed_by = auth.uid(), received = p_amount where code = b.code;
  for o in update orders set paid_at = now() where pay_code = b.code and status = 'pending' and paid_at is null returning * loop
    perform private.notify(o.buyer_id, 'order', 'Đã nhận thanh toán', 'VHFresh đã nhận tiền cho đơn ' || o.id || '. Đơn đang chờ người bán xác nhận.', o.id);
    perform private.notify(m, 'order', 'Shop có đơn mới', 'Đơn ' || o.id || ' trị giá ' || private.vnd(o.total) || ' đã thanh toán, đang chờ bạn xác nhận.', o.id, o.shop_id) from private.managers(o.shop_id) m;
  end loop;
  v_extra := p_amount - v_due;
  if v_extra > 0 then
    if b.user_id is null then raise exception 'Tài khoản của khách đã xóa, hãy hoàn lại % qua ngân hàng.', private.vnd(v_extra); end if;
    perform private.add_wallet(b.user_id, v_extra, case when v_due = 0 then 'Tiền chuyển khoản của đơn đã hủy ' else 'Tiền chuyển khoản thừa ' end || b.code);
    perform private.notify(b.user_id, 'system', 'Ví VHFresh Pay được cộng tiền', 'Đã cộng ' || private.vnd(v_extra) || ' từ khoản chuyển ' || b.code || ' vào ví của bạn.');
  end if;
end $$;

/* ---------- Đối soát với shop ----------
   COD: shop đã cầm tiền khách trả. Trả trước (ví, chuyển khoản): sàn cầm tiền.
   Phần giảm do sàn chịu (voucher sàn, Xu) luôn được bù cho shop; phí sàn tính trên tiền hàng sau khi trừ khuyến mãi của shop. */
create or replace function private.commission(o public.orders) returns int language sql stable security definer set search_path = public, pg_temp as $$
  select round((o.subtotal - greatest(0, o.discount - o.platform_discount)) * coalesce(o.commission_percent, (select commission_percent from app_settings)) / 100)::int
$$;

create or replace function private.settle_amount(o public.orders) returns int language sql stable security definer set search_path = public, pg_temp as $$
  select (case when o.paid_at is not null then o.total else 0 end) + o.coins_used + o.platform_discount - private.commission(o)
$$;

create or replace function private.shop_balance(p_shop text) returns bigint language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce(sum(amount), 0)::bigint from shop_entries where shop_id = p_shop $$;

create or replace function private.settle(p_order text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o orders; v_amount int;
begin
  select * into o from orders where id = p_order and status = 'delivered' and settled_at is null for update;
  if not found or o.return_request->>'status' = 'requested' then return; end if;
  update orders set settled_at = now() where id = o.id;
  if (select owner_id from shops where id = o.shop_id) is null then return; end if; -- shop của sàn: không đối soát với chính mình
  v_amount := private.settle_amount(o);
  insert into shop_entries (shop_id, amount, reason, order_id)
  values (o.shop_id, v_amount, case when o.paid_at is null then 'Đơn COD ' else 'Đơn trả trước ' end || o.id || ' (phí sàn ' || private.vnd(private.commission(o)) || ')', o.id);
  perform private.ping(m) from private.managers(o.shop_id) m;
end $$;

/* Gọi từ run_due_jobs: hết hạn trả hàng thì đối soát; quá hạn chuyển khoản thì hủy đơn. */
create or replace function private.run_money_jobs() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  for r in select o.id from orders o, app_settings c where o.status = 'delivered' and o.settled_at is null
      and o.delivered_at < now() - make_interval(days => c.return_days) and o.return_request->>'status' is distinct from 'requested' order by o.delivered_at limit 1000 loop
    begin
      perform private.settle(r.id);
    exception when others then raise warning 'Đối soát đơn % lỗi: %', r.id, sqlerrm;
    end;
  end loop;
  for r in select o.id from orders o, app_settings c where o.status = 'pending' and o.payment = 'bank' and o.paid_at is null
      and o.created_at < now() - make_interval(hours => c.bank_expire_hours) limit 500 loop
    begin
      perform private.do_cancel(r.id, 'system', 'Quá hạn chuyển khoản');
    exception when others then raise warning 'Hủy đơn quá hạn % lỗi: %', r.id, sqlerrm;
    end;
  end loop;
end $$;

/* ---------- Rút tiền ---------- */

/* p_shop null: rút từ ví của mình; có giá trị: rút số dư của shop. Trừ tiền ngay, bị từ chối thì trả lại. */
create or replace function public.request_payout(p_shop text, p_amount bigint, p_bank jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); u profiles; v_bank jsonb := private.bank_json(p_bank); v_min int := (select payout_min from app_settings);
begin
  select * into u from profiles where id = me for update;
  if p_amount is null or p_amount < v_min then raise exception 'Số tiền rút tối thiểu là %.', private.vnd(v_min); end if;
  if (select count(*) from payouts where user_id = me and status = 'pending') >= 3 then raise exception 'Bạn đang có nhiều yêu cầu rút tiền chờ xử lý.'; end if;
  if p_shop is null then
    if u.wallet < p_amount then raise exception 'Số dư ví không đủ.'; end if;
    perform private.add_wallet(me, -p_amount, 'Yêu cầu rút tiền về ' || (v_bank->>'name'));
  else
    perform 1 from shops where id = p_shop and owner_id = me for update;
    if not found then raise exception 'Bạn không quản lý shop này.'; end if;
    if private.shop_balance(p_shop) < p_amount then raise exception 'Số dư shop không đủ.'; end if;
    insert into shop_entries (shop_id, amount, reason) values (p_shop, -p_amount, 'Yêu cầu rút tiền về ' || (v_bank->>'name'));
  end if;
  update profiles set bank_account = v_bank where id = me;
  insert into payouts (user_id, shop_id, amount, bank) values (me, p_shop, p_amount, v_bank);
  perform private.notify(a.id, 'system', 'Có yêu cầu rút tiền', 'Yêu cầu rút ' || private.vnd(p_amount) || ' đang chờ xử lý.') from profiles a where a.is_admin;
end $$;

create or replace function public.admin_resolve_payout(p_id uuid, p_paid boolean, p_note text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r payouts;
begin
  perform private.need_admin();
  select * into r from payouts where id = p_id for update;
  if not found then raise exception 'Không tìm thấy yêu cầu rút tiền.'; end if;
  if r.status <> 'pending' then raise exception 'Yêu cầu này đã được xử lý.'; end if;
  if p_paid is null then raise exception 'Thao tác không hợp lệ.'; end if;
  update payouts set status = case when p_paid then 'paid' else 'rejected' end, note = private.clean(p_note, 200), resolved_at = now() where id = r.id;
  if not p_paid then
    if r.shop_id is null then perform private.add_wallet(r.user_id, r.amount, 'Hoàn lại yêu cầu rút tiền bị từ chối');
    else insert into shop_entries (shop_id, amount, reason) values (r.shop_id, r.amount, 'Hoàn lại yêu cầu rút tiền bị từ chối'); end if;
  end if;
  perform private.notify(r.user_id, 'system', case when p_paid then 'Đã chuyển tiền rút' else 'Yêu cầu rút tiền bị từ chối' end,
    private.vnd(r.amount) || case when p_paid then ' đã được chuyển vào tài khoản ngân hàng của bạn.' else ' đã được trả lại số dư.' end || coalesce(' ' || private.clean(p_note, 200), ''));
end $$;

/* Ghi nhận shop nộp tiền cho sàn (số dư âm vì phí COD), hoặc điều chỉnh khác. */
create or replace function public.admin_adjust_shop(p_shop text, p_amount bigint, p_reason text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_owner uuid;
begin
  perform private.need_admin();
  select owner_id into v_owner from shops where id = p_shop for update;
  if v_owner is null then raise exception 'Không tìm thấy shop đối tác.'; end if;
  if coalesce(p_amount, 0) = 0 or private.clean(p_reason, 200) is null then raise exception 'Vui lòng nhập số tiền và lý do.'; end if;
  insert into shop_entries (shop_id, amount, reason) values (p_shop, p_amount, private.clean(p_reason, 200));
  perform private.notify(v_owner, 'system', 'Số dư shop thay đổi', private.vnd(p_amount) || ': ' || private.clean(p_reason, 200), null, p_shop);
end $$;

create or replace function private.payout_json(r public.payouts) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object('id', r.id, 'shopId', r.shop_id, 'amount', r.amount, 'bank', r.bank, 'status', r.status, 'note', r.note, 'at', private.ms(r.created_at),
    'name', coalesce((select name from shops where id = r.shop_id), (select name || ' · ' || coalesce(phone, '') from profiles where id = r.user_id), 'Tài khoản đã xóa')))
$$;

/* Phần tiền trong get_mine. */
create or replace function private.finance_json(p_me uuid, p_admin boolean) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'bankAccount', (select bank_account from profiles where id = p_me),
    'payouts', (select coalesce(jsonb_agg(private.payout_json(r) order by r.created_at desc), '[]') from (select * from payouts where user_id = p_me order by created_at desc limit 50) r),
    'shopFinance', (select coalesce(jsonb_object_agg(s.id, jsonb_build_object('balance', private.shop_balance(s.id),
        'pending', (select coalesce(sum(private.settle_amount(o)), 0) from orders o where o.shop_id = s.id and o.status = 'delivered' and o.settled_at is null),
        'entries', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', e.id::text, 'amount', e.amount, 'reason', e.reason, 'orderId', e.order_id, 'at', private.ms(e.created_at))) order by e.id desc), '[]')
          from (select * from shop_entries where shop_id = s.id order by id desc limit 100) e))), '{}') from shops s where s.owner_id = p_me),
    'adminPayments', case when p_admin then (select coalesce(jsonb_agg(jsonb_build_object('code', b.code, 'due', private.pay_due(b.code), 'at', private.ms(b.created_at),
        'name', coalesce((select name || ' · ' || coalesce(phone, '') from profiles where id = b.user_id), 'Tài khoản đã xóa')) order by b.created_at desc), '[]')
      from (select * from bank_payments where confirmed_at is null and created_at > now() - interval '30 days' order by created_at desc limit 300) b) else '[]'::jsonb end,
    'adminPayouts', case when p_admin then (select coalesce(jsonb_agg(private.payout_json(r) order by r.status <> 'pending', r.created_at desc), '[]')
      from (select * from payouts order by status <> 'pending', created_at desc limit 200) r) else '[]'::jsonb end)
$$;

/* ---------- Chặn hội thoại, gỡ đánh giá ---------- */

create or replace function public.block_chat(p_shop text, p_buyer uuid, p_on boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_side text := case when p_buyer is null then 'me' else 'shop' end; c conversations;
begin
  if v_side = 'shop' then perform private.need_shop(p_shop); end if;
  select * into c from conversations where shop_id = p_shop and buyer_id = coalesce(p_buyer, private.me()) for update;
  if not found then raise exception 'Chưa có hội thoại này.'; end if;
  if c.blocked_by is not null and c.blocked_by <> v_side then raise exception 'Hội thoại đã bị bên kia chặn.'; end if;
  update conversations set blocked_by = case when p_on then v_side end where id = c.id;
  perform private.ping(c.buyer_id);
  perform private.ping(m) from private.managers(p_shop) m;
end $$;

create or replace function private.remove_review(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r reviews;
begin
  update reviews set hidden = true where id = p_id and not hidden returning * into r;
  if not found then return; end if;
  update products set rating_sum = greatest(0, rating_sum - r.rating), rating_count = greatest(0, rating_count - 1) where id = r.product_id;
end $$;

/* ---------- Xóa tài khoản ---------- */

create or replace function public.delete_account() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.me(); u profiles; s shops;
begin
  select * into u from profiles where id = me for update;
  if u.is_admin then raise exception 'Tài khoản quản trị không tự xóa được. Hãy chuyển quyền quản trị trước.'; end if;
  if exists (select 1 from orders o where o.buyer_id = me and (o.status in ('pending', 'packing', 'shipping') or (o.status = 'delivered' and o.return_request->>'status' = 'requested'))) then
    raise exception 'Bạn còn đơn hàng chưa hoàn tất. Hãy nhận hoặc hủy đơn trước khi xóa tài khoản.';
  end if;
  if u.wallet > 0 then raise exception 'Ví còn %. Hãy rút hết tiền trước khi xóa tài khoản.', private.vnd(u.wallet); end if;
  if exists (select 1 from payouts where user_id = me and status = 'pending') then raise exception 'Bạn còn yêu cầu rút tiền đang chờ xử lý.'; end if;
  for s in select * from shops where owner_id = me for update loop
    if exists (select 1 from orders o where o.shop_id = s.id and (o.status in ('pending', 'packing', 'shipping') or (o.status = 'delivered' and o.settled_at is null))) then
      raise exception 'Shop của bạn còn đơn chưa hoàn tất hoặc chưa đối soát.';
    end if;
    if private.shop_balance(s.id) <> 0 then raise exception 'Số dư shop phải bằng 0 trước khi xóa tài khoản.'; end if;
    update products set hidden = true, banned = true where shop_id = s.id;
    update shops set status = 'suspended', name = 'Shop đã đóng ' || s.id, phone = null, description = '', cover = null, banners = '{}' where id = s.id;
  end loop;
  -- Giữ đơn hàng cho sổ sách nhưng bỏ thông tin cá nhân
  update orders set address = jsonb_build_object('id', '', 'name', 'Tài khoản đã xóa', 'phone', '', 'detail', '', 'ward', '', 'district', '', 'province', address->>'province', 'isDefault', false),
    note = null, invoice = null where buyer_id = me;
  -- Nhớ dấu vết số điện thoại (đã băm) để không xóa rồi đăng ký lại nhằm lấy ưu đãi khách mới
  if u.phone is not null then insert into private.deleted_phones values (private.phone_hash(u.phone)) on conflict do nothing; end if;
  delete from auth.users where id = me;
end $$;


-- ===== 0006_grants.sql =====
-- VHFresh: quyền gọi hàm. Luôn là file cuối; thêm hàm công khai mới thì thêm tên vào danh sách dưới đây.

/* ---------- Quyền gọi hàm ---------- */

do $$
declare f record;
begin
  -- Postgres mặc định cho mọi người gọi hàm mới: thu hồi hết rồi cấp lại từng nhóm
  for f in select p.oid::regprocedure as sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' or (n.nspname = 'public' and p.proname in (
      'place_order','cancel_order','advance_order','request_return','resolve_return','check_in','spin_wheel','apply_referral','admin_adjust_wallet','save_subscription','update_subscription','cancel_subscription','run_subscription_now',
      'get_catalog','get_mine','update_profile','save_address','delete_address','set_favorite','set_follow','save_voucher','set_flash_reminder','set_price_watch','read_notifications',
      'add_review','rate_shop','reply_review','ask_question','answer_question','add_report','send_message','read_chat','register_shop','decorate_shop','save_product','set_product_hidden',
      'create_voucher','delete_voucher','create_deal','delete_deal','register_flash','unregister_flash','admin_set_shop','admin_review_product','admin_resolve_report',
      'register_push','unregister_push','admin_save_settings','admin_confirm_payment','request_payout','admin_resolve_payout','admin_adjust_shop','block_chat','delete_account'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.get_catalog() to anon; -- khách chưa đăng nhập vẫn xem được hàng


-- ===== seed.sql =====
-- TỰ TẠO bởi supabase/scripts/build.mjs, đừng sửa tay.
-- Tồn kho đặt tạm 50 cho mỗi phân loại: vào Kênh người bán để sửa theo kho thật.
insert into public.shops (id, name, logo, is_mall, location, description, status) values
  ('vhfresh', 'VHFresh Official', 'https://vhfresh.com.vn/assets/brand/logo-mark.png', true, 'TP. Hồ Chí Minh', 'Sạch Từ Đất, Lành Từ Tâm. Gia vị thuần chay, dầu ép nguyên chất, đường mía thô, mật ong và thảo mộc Việt.', 'active')
on conflict do nothing;

insert into public.products (id, shop_id, category_id, name, description, images, tags, review, created_at) values
  ('nuoc-mam-trai-dieu', 'vhfresh', 'gia-vi', 'Nước mắm chay Trái Điều', 'Nước mắm chay lên men từ trái điều, vị đậm đà, thuần chay 100%, không chất bảo quản.', array['https://vhfresh.com.vn/assets/img/nuoc-mam-trai-dieu/1.webp'], array['mall', 'freeship'], 'approved', now() - interval '0 minutes'),
  ('duong-mia-tho', 'vhfresh', 'duong-mat-ong', 'Đường mía thô nguyên chất', 'Đường mía thô giữ nguyên mật mía, không tẩy trắng, ngọt thanh tự nhiên.', array['https://vhfresh.com.vn/assets/img/duong-mia-tho/1.webp'], array['mall'], 'approved', now() - interval '1 minutes'),
  ('mat-ong-hoa-nhan', 'vhfresh', 'duong-mat-ong', 'Mật ong hoa nhãn nguyên chất', 'Mật ong hoa nhãn nguyên chất, thơm dịu, sánh đặc, thu hoạch theo mùa.', array['https://vhfresh.com.vn/assets/img/mat-ong-hoa-nhan/1.webp'], array['mall', 'freeship'], 'approved', now() - interval '2 minutes'),
  ('dau-dau-phong', 'vhfresh', 'dau-thuc-vat', 'Dầu đậu phộng nguyên chất', 'Dầu đậu phộng ép mộc, thơm béo, giữ trọn dưỡng chất.', array['https://vhfresh.com.vn/assets/img/dau-dau-phong/1.webp'], array['mall'], 'approved', now() - interval '3 minutes'),
  ('dau-dua', 'vhfresh', 'dau-thuc-vat', 'Tinh dầu dừa nguyên chất ép lạnh', 'Dầu dừa ép lạnh đa năng: nấu ăn, dưỡng da, dưỡng tóc.', array['https://vhfresh.com.vn/assets/img/dau-dua/1.webp'], array['mall', 'freeship'], 'approved', now() - interval '4 minutes'),
  ('bot-san-day', 'vhfresh', 'hat-bot', 'Bột sắn dây nguyên chất', 'Bột sắn dây lọc kỹ, mịn trắng, giải nhiệt mùa hè.', array['https://vhfresh.com.vn/assets/img/bot-san-day/1.webp'], array['mall'], 'approved', now() - interval '5 minutes'),
  ('cao-re-nhau', 'vhfresh', 'thao-moc', 'Cao rễ nhàu VHFresh', 'Cao rễ nhàu cô đặc theo phương pháp truyền thống.', array['https://vhfresh.com.vn/assets/img/cao-re-nhau/1.webp'], array['mall'], 'approved', now() - interval '6 minutes'),
  ('bot-nem-chay', 'vhfresh', 'gia-vi', 'Bột nêm VHFresh Thuần Chay', 'Bột nêm từ rau củ, nấm, thuần chay, không bột ngọt.', array['https://vhfresh.com.vn/assets/img/bot-nem-chay/1.webp'], array['mall'], 'approved', now() - interval '7 minutes'),
  ('muoi-bien', 'vhfresh', 'gia-vi', 'Muối biển thô VHFresh', 'Muối biển thô phơi nắng tự nhiên, giàu khoáng chất.', array['https://vhfresh.com.vn/assets/img/muoi-bien/3.webp'], array['mall'], 'approved', now() - interval '8 minutes'),
  ('duong-ha-thu-o', 'vhfresh', 'duong-mat-ong', 'Đường mía thô Hà Thủ Ô', 'Đường mía thô kết hợp hà thủ ô.', array['https://vhfresh.com.vn/assets/img/duong-ha-thu-o/1.webp'], array['mall', 'new'], 'approved', now() - interval '9 minutes'),
  ('hat-me-den', 'vhfresh', 'hat-bot', 'Hạt mè đen VHFresh', 'Hạt mè đen chọn lọc, sạch sạn.', array['https://vhfresh.com.vn/assets/img/hat-me-den/1.webp'], array['mall'], 'approved', now() - interval '10 minutes'),
  ('sua-nuba', 'vhfresh', 'hat-bot', 'Sữa hạt NUBA – Cân bằng dinh dưỡng', 'Sữa hạt dinh dưỡng tiện lợi, mỗi gói 30g.', array['https://vhfresh.com.vn/assets/img/sua-nuba/1.webp'], array['mall', 'new'], 'approved', now() - interval '11 minutes'),
  ('rong-cau', 'vhfresh', 'rong-bien', 'Rong câu VHFresh', 'Rong câu sạch, giòn, dùng làm gỏi và chè.', array['https://vhfresh.com.vn/assets/img/rong-cau/1.webp'], array['mall'], 'approved', now() - interval '12 minutes'),
  ('rong-bien', 'vhfresh', 'rong-bien', 'Rong biển xanh VHFresh', 'Rong biển xanh tự nhiên, giàu i-ốt.', array['https://vhfresh.com.vn/assets/img/rong-bien/1.webp'], array['mall'], 'approved', now() - interval '13 minutes'),
  ('dau-goi-bo-ket', 'vhfresh', 'cham-soc-toc', 'Dầu gội bồ kết VHFresh', 'Dầu gội bồ kết thảo mộc, giảm gãy rụng.', array['https://vhfresh.com.vn/assets/img/dau-goi-bo-ket/1.webp'], array['mall'], 'approved', now() - interval '14 minutes'),
  ('u-xa-bo-ket', 'vhfresh', 'cham-soc-toc', 'Dầu xả – Ủ tóc bồ kết VHFresh', 'Dầu xả ủ tóc bồ kết, mềm mượt tự nhiên.', array['https://vhfresh.com.vn/assets/img/u-xa-bo-ket/3.webp'], array['mall'], 'approved', now() - interval '15 minutes')
on conflict do nothing;

insert into public.variants (product_id, id, name, price, original_price, stock, position) values
  ('nuoc-mam-trai-dieu', 'v1', 'Chai 500ml', 110000, null, 50, 0),
  ('duong-mia-tho', 'v1', 'Cát thô – Hũ 1kg', 86000, 95000, 50, 0),
  ('duong-mia-tho', 'v2', 'Cát thô – Túi 1kg', 77000, 85000, 50, 1),
  ('duong-mia-tho', 'v3', 'Hạt – Hũ 500g', 59000, 65000, 50, 2),
  ('duong-mia-tho', 'v4', 'Hạt – Túi 1kg', 80000, 89000, 50, 3),
  ('duong-mia-tho', 'v5', 'Thỏi – Hộp 1kg', 99000, 110000, 50, 4),
  ('mat-ong-hoa-nhan', 'v1', 'Chai 500ml', 200000, null, 50, 0),
  ('mat-ong-hoa-nhan', 'v2', 'Chai 1 lít', 380000, null, 50, 1),
  ('dau-dau-phong', 'v1', 'Chai 1 lít', 202000, 220000, 50, 0),
  ('dau-dau-phong', 'v2', 'Chai 2 lít', 396000, 430000, 50, 1),
  ('dau-dau-phong', 'v3', 'Can 5 lít', 966000, 1050000, 50, 2),
  ('dau-dua', 'v1', 'Chai 100ml', 80000, null, 50, 0),
  ('dau-dua', 'v2', 'Chai 250ml', 150000, null, 50, 1),
  ('dau-dua', 'v3', 'Chai 500ml', 260000, null, 50, 2),
  ('dau-dua', 'v4', 'Chai 1 lít', 480000, null, 50, 3),
  ('bot-san-day', 'v1', 'Hũ 400g', 129000, null, 50, 0),
  ('bot-san-day', 'v2', 'Hũ 600g', 179000, null, 50, 1),
  ('bot-san-day', 'v3', 'Túi 1kg', 269000, null, 50, 2),
  ('cao-re-nhau', 'v1', 'Hũ 220ml', 310000, null, 50, 0),
  ('bot-nem-chay', 'v1', 'Hũ 200g', 80000, null, 50, 0),
  ('bot-nem-chay', 'v2', 'Hũ 500g', 175000, null, 50, 1),
  ('muoi-bien', 'v1', 'Muối sấy hũ 500g', 25000, null, 50, 0),
  ('muoi-bien', 'v2', 'Muối sấy hũ 800g', 35000, null, 50, 1),
  ('muoi-bien', 'v3', 'Muối sấy hũ 1kg', 42000, null, 50, 2),
  ('muoi-bien', 'v4', 'Muối hạt túi 1kg', 30000, null, 50, 3),
  ('duong-ha-thu-o', 'v1', 'Túi 500g', 85000, null, 50, 0),
  ('duong-ha-thu-o', 'v2', 'Túi 1 Kg', 160000, null, 50, 1),
  ('hat-me-den', 'v1', 'Gói 250g', 69000, null, 50, 0),
  ('hat-me-den', 'v2', 'Gói 500g', 125000, null, 50, 1),
  ('sua-nuba', 'v1', 'Hộp 20 gói x 30g', 352000, 370000, 50, 0),
  ('rong-cau', 'v1', 'Túi 100g', 75000, null, 50, 0),
  ('rong-bien', 'v1', 'Túi 100g', 80000, null, 50, 0),
  ('dau-goi-bo-ket', 'v1', 'Chai 500ml', 180000, null, 50, 0),
  ('u-xa-bo-ket', 'v1', 'Hũ 250ml', 180000, null, 50, 0)
on conflict do nothing;

insert into public.vouchers (id, code, title, type, value, max_discount, min_order, shop_id, first_order_only, expires_at) values
  ('fs50', 'FREESHIP50', 'Miễn phí vận chuyển', 'freeship', 50000, null, 150000, null, false, now() + interval '30 days'),
  ('new30', 'BANMOI30K', 'Giảm 30k cho đơn đầu tiên', 'amount', 30000, null, 199000, null, true, now() + interval '30 days'),
  ('all10', 'SACH10', 'Giảm 10% tối đa 50k', 'percent', 10, 50000, 300000, null, false, now() + interval '30 days'),
  ('vh20', 'VHFRESH20K', 'Giảm 20k đơn từ 250k', 'amount', 20000, null, 250000, 'vhfresh', false, now() + interval '30 days'),
  ('vh8', 'VHMALL8', 'Giảm 8% tối đa 40k', 'percent', 8, 40000, 400000, 'vhfresh', false, now() + interval '30 days')
on conflict do nothing;

insert into public.deals (id, shop_id, min_qty, percent) values
  ('d-vh2', 'vhfresh', 2, 5),
  ('d-vh4', 'vhfresh', 4, 10)
on conflict do nothing;

commit;
