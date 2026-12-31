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
