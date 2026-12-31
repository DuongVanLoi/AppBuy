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
