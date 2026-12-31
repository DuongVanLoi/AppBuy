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
