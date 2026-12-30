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
         from (select * from reviews x where x.product_id = p.id order by x.created_at desc limit 20) r)
    )) order by p.created_at desc, p.id), '[]')
  into v_products from vis p;

  select coalesce(jsonb_object_agg(q.product_id, q.list), '{}') into v_questions from (
    select q.product_id, jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', q.id, 'user', q.user_name, 'text', q.text, 'at', private.ms(q.created_at), 'answer', q.answer, 'answerAt', private.ms(q.answered_at))) order by q.created_at desc) as list
    from (select *, row_number() over (partition by product_id order by created_at desc) as n from questions) q where q.n <= 30 group by q.product_id
  ) q;

  return jsonb_build_object(
    'shops', v_shops, 'products', v_products, 'questions', v_questions,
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
    'shopOrders', (select coalesce(jsonb_agg(private.order_json(o) order by o.created_at desc), '[]') from (select * from orders where shop_id = any (v_shops) order by created_at desc limit 500) o),
    'adminOrders', case when adm then (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'shopId', o.shop_id, 'total', o.total, 'status', o.status, 'createdAt', private.ms(o.created_at)) order by o.created_at desc), '[]') from (select * from orders order by created_at desc limit 1000) o) else '[]'::jsonb end,
    'reports', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', r.id, 'target', r.target, 'targetId', r.target_id, 'reason', r.reason, 'note', r.note, 'status', r.status, 'at', private.ms(r.created_at))) order by r.created_at desc), '[]') from (select * from reports where adm or user_id = me order by created_at desc limit 200) r),
    'threads', (select coalesce(jsonb_agg(jsonb_build_object(
        'key', case when c.buyer_id = me then c.shop_id else c.shop_id || '~' || c.buyer_id end, 'shopId', c.shop_id,
        'buyerName', coalesce((select name from profiles where id = c.buyer_id), 'Khách hàng'),
        'buyerReadAt', private.ms(c.buyer_read_at), 'shopReadAt', private.ms(c.shop_read_at), 'messages', private.thread_json(c)) order by c.last_at desc), '[]')
      from (select * from conversations where buyer_id = me or shop_id = any (v_shops) order by last_at desc limit 100) c)
  );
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
  if not ((p_target = 'product' and exists (select 1 from products where id = p_target_id)) or (p_target = 'shop' and exists (select 1 from shops where id = p_target_id))) then raise exception 'Nội dung báo cáo không hợp lệ.'; end if;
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
  insert into conversations (shop_id, buyer_id) values (p_shop, v_buyer) on conflict (shop_id, buyer_id) do update set last_at = clock_timestamp() returning * into c;
  if (select count(*) from messages where conversation_id = c.id and sender = v_side and created_at > now() - interval '1 minute') >= 30 then raise exception 'Bạn gửi tin quá nhanh, vui lòng chờ một chút.'; end if;
  insert into messages (conversation_id, sender, text, product_id, order_id, image)
  values (c.id, v_side, v_text, p->>'productId', (select id from orders where id = p->>'orderId' and shop_id = p_shop and buyer_id = v_buyer), v_image);
  if v_side = 'me' then update conversations set buyer_read_at = clock_timestamp() where id = c.id; else update conversations set shop_read_at = clock_timestamp() where id = c.id; end if;
  perform private.ping(v_buyer);
  perform private.ping(m) from private.managers(p_shop) m;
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
  if p_action not in ('dismiss', 'removeProduct', 'suspendShop') then raise exception 'Thao tác không hợp lệ.'; end if;
  update reports set status = case p_action when 'dismiss' then 'dismissed' else 'actioned' end where id = p_id returning * into r;
  if not found then raise exception 'Không tìm thấy báo cáo.'; end if;
  if p_action = 'removeProduct' and r.target = 'product' then
    update products set banned = true where id = r.target_id returning shop_id into v_shop;
    perform private.notify((select owner_id from shops where id = v_shop), 'system', 'Sản phẩm bị gỡ', 'Một sản phẩm của shop bị gỡ do vi phạm quy định.');
  elsif p_action = 'suspendShop' then
    perform public.admin_set_shop(case r.target when 'shop' then r.target_id else (select shop_id from products where id = r.target_id) end, 'suspended');
  end if;
end $$;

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
      'create_voucher','delete_voucher','create_deal','delete_deal','register_flash','unregister_flash','admin_set_shop','admin_review_product','admin_resolve_report'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.get_catalog() to anon; -- khách chưa đăng nhập vẫn xem được hàng
