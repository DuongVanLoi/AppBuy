import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, test } from 'node:test';
import { start } from './harness.mjs';

let t;
let admin;
let seller;
let shopId;

const PRODUCT = { name: 'Tra demo', categoryId: 'thao-moc', images: ['https://example.com/a.jpg'], description: 'x', tags: ['freeship', 'mall', 'bestseller'] };
const line = (productId, qty = 1, variantId = 'v1') => ({ productId, variantId, qty });
const group = (shop, items, extra = {}) => ({ shopId: shop, method: 'fast', items, ...extra });
const order = (u, groups, extra = {}) => t.rpc(u.id, 'place_order', { p: { requestId: randomUUID(), addressId: u.addressId, payment: 'cod', expectedTotal: 99_000_000, groups, ...extra } });
const stock = async (p, v = 'v1') => (await t.one('select stock from variants where product_id = $1 and id = $2', [p, v])).stock;
const row = (id) => t.one('select * from orders where id = $1', [id]);
const profile = (u) => t.one('select * from profiles where id = $1', [u.id]);
const fails = (promise, re) => assert.rejects(promise, (e) => (assert.match(e.message, re), true));
const deliver = async (u, id, by) => {
  await t.rpc(by.id, 'advance_order', { p_id: id, p_status: 'packing' });
  await t.rpc(by.id, 'advance_order', { p_id: id, p_status: 'shipping' });
  await t.rpc(u.id, 'advance_order', { p_id: id, p_status: 'delivered' });
};

before(async () => {
  t = await start();
  admin = await t.user({ admin: true });
  seller = await t.user();
  shopId = await t.rpc(seller.id, 'register_shop', { p: { name: 'Shop Demo', phone: '0900000009', location: 'Đà Nẵng', logo: 'https://example.com/l.png' } });
  await t.rpc(admin.id, 'admin_set_shop', { p_id: shopId, p_status: 'active' });
  await t.rpc(seller.id, 'save_product', { p: { ...PRODUCT, id: 'P1', shopId, variants: [{ id: 'v1', name: 'Goi', price: 100000, stock: 20 }] } });
  await t.rpc(admin.id, 'admin_review_product', { p_id: 'P1', p_review: 'approved' });
});

test('khách chưa đăng nhập xem được hàng, không thấy số liệu giả', async () => {
  const c = await t.rpc(null, 'get_catalog');
  assert.ok(c.products.length >= 10);
  assert.ok(c.products.every((p) => p.variants.length && p.sold === 0 && p.ratingCount === 0));
  assert.deepEqual(c.shops.map((s) => s.id).sort(), [shopId, 'vhfresh'].sort());
  await fails(t.rpc(null, 'get_mine'), /permission denied|đăng nhập/);
});

test('không ai đọc hay ghi thẳng vào bảng', async () => {
  const { rows } = await t.db.query(`select tablename from pg_tables where schemaname = 'public'`);
  assert.ok(rows.length > 25);
  for (const { tablename } of rows) {
    if (tablename !== 'pings') await fails(t.as(admin.id, `select * from public.${tablename}`), /permission denied/);
    await fails(t.as(null, `select * from public.${tablename}`), /permission denied/);
    await fails(t.as(seller.id, `delete from public.${tablename}`), /permission denied/);
  }
  await fails(t.as(seller.id, 'update public.profiles set wallet = 1000000, is_admin = true'), /permission denied/);
  await fails(t.as(seller.id, `select private.add_wallet($1, 1000000, 'x')`, [seller.id]), /permission denied/);
});

test('mỗi hàm công khai đều nằm trong danh sách cấp quyền, khách chỉ gọi được get_catalog', async () => {
  const { rows } = await t.db.query(`select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon, p.prosecdef, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
  assert.deepEqual(rows.filter((r) => r.anon).map((r) => r.proname), ['get_catalog']);
  assert.ok(rows.every((r) => r.prosecdef && r.proconfig?.some((c) => c.startsWith('search_path='))));
});

test('tín hiệu cập nhật: chỉ thấy dòng của mình', async () => {
  const rows = await t.as(seller.id, 'select user_id from public.pings');
  assert.deepEqual(rows.map((r) => r.user_id), [seller.id]);
});

test('đặt hàng: máy chủ tự tính tiền, trừ kho, báo cho hai bên', async () => {
  const u = await t.user({ address: 'Hà Nội' });
  const before = await stock('P1');
  const r = await order(u, [group(shopId, [line('P1', 2)])]);
  const o = await row(r.orderIds[0]);
  // 2 x 100.000; Đà Nẵng → Hà Nội khác miền: 25.000 + 10.000
  assert.deepEqual([o.subtotal, o.shipping_fee, o.discount, o.total, o.status], [200000, 35000, 0, 235000, 'pending']);
  assert.equal(await stock('P1'), before - 2);
  const mine = await t.rpc(u.id, 'get_mine');
  assert.equal(mine.orders[0].id, o.id);
  assert.equal(mine.notifications[0].orderId, o.id);
  const theirs = await t.rpc(seller.id, 'get_mine');
  assert.ok(theirs.shopOrders.some((x) => x.id === o.id && x.buyerId === u.id));
  assert.ok(theirs.notifications.some((n) => n.title === 'Shop có đơn mới' && n.orderId === o.id));
});

test('gửi giá giả từ app không có tác dụng; giá đổi thì báo lại', async () => {
  const u = await t.user();
  const cheat = [{ shopId, method: 'fast', subtotal: 1, items: [{ ...line('P1'), price: 1 }] }];
  await fails(order(u, cheat, { expectedTotal: 1 }), /vừa thay đổi, tổng tiền mới là 135\.000đ/);
  const before = await stock('P1');
  await fails(order(u, cheat, { expectedTotal: 134999 }), /vừa thay đổi/);
  assert.equal(await stock('P1'), before, 'đặt lỗi thì kho phải giữ nguyên');
});

test('bấm đặt hàng hai lần chỉ tạo một đơn', async () => {
  const u = await t.user();
  const requestId = randomUUID();
  const a = await order(u, [group(shopId, [line('P1')])], { requestId });
  const b = await order(u, [group(shopId, [line('P1')])], { requestId });
  assert.deepEqual(a, b);
  assert.equal((await t.one('select count(*)::int as n from orders where buyer_id = $1', [u.id])).n, 1);
});

test('không mua quá tồn kho, số lượng âm, hàng shop mình, địa chỉ người khác', async () => {
  const u = await t.user();
  await fails(order(u, [group(shopId, [line('P1', 900)])]), /chỉ còn/);
  await fails(order(u, [group(shopId, [line('P1', -5)])]), /Số lượng không hợp lệ/);
  await fails(order(u, [group(shopId, [line('P1'), line('P1')])]), /không hợp lệ/);
  await fails(order(u, [group('vhfresh', [line('P1')])]), /ngừng bán/);
  await fails(order(seller, [group(shopId, [line('P1')])]), /chính shop mình/);
  await fails(order(u, [group(shopId, [line('P1')])], { addressId: seller.addressId }), /địa chỉ/);
  await fails(order(u, [group(shopId, [line('P1')])], { payment: 'momo' }), /chưa được hỗ trợ/);
  await fails(order(u, [group(shopId, [line('P1')], { method: 'express' })]), /Hỏa tốc/);
});

test('combo, voucher shop, voucher sàn, Xu cộng dồn đúng và chia đều các đơn', async () => {
  const u = await t.user({ address: 'TP. Hồ Chí Minh' });
  await t.db.query('update profiles set coins = 1000000 where id = $1', [u.id]);
  // vhfresh: combo 2 món giảm 5%, 4 món 10%; voucher VHFRESH20K từ 250k, VHMALL8 từ 400k tối đa 40k
  const p = await t.one(`select v.product_id, v.price from variants v join products p on p.id = v.product_id where p.shop_id = 'vhfresh' and v.position = 0 and v.price between 80000 and 120000 order by 1 limit 1`);
  const r = await order(u, [group('vhfresh', [line(p.product_id, 5)]), group(shopId, [line('P1', 1)])], { platformVoucherId: 'all10', useCoins: true });
  const [a, b] = await Promise.all(r.orderIds.map(row));
  const sub = p.price * 5;
  const deal = Math.round(sub * 0.1);
  const shopDisc = sub - deal >= 400000 ? Math.min(40000, Math.round((sub - deal) * 0.08)) : 20000;
  const best = Math.max(shopDisc, 20000);
  const base = sub - deal - best + 100000;
  const platform = Math.min(50000, Math.round(base * 0.1));
  const ship = 15000 + 35000;
  const before = base + ship - platform;
  const coins = Math.floor(before / 2);
  assert.equal(a.deal_discount, deal);
  assert.equal(a.subtotal + b.subtotal + a.shipping_fee + b.shipping_fee - a.discount - b.discount, before);
  assert.equal(a.coins_used + b.coins_used, coins);
  assert.equal(a.total + b.total, before - coins);
  assert.equal(r.total, before - coins);
  assert.equal((await profile(u)).coins, 1000000 - coins);

  // Mỗi voucher một lần; hủy hết thì được trả lại
  await fails(order(u, [group(shopId, [line('P1', 4)])], { platformVoucherId: 'all10' }), /đã dùng/);
  await t.rpc(u.id, 'cancel_order', { p_id: a.id, p_reason: 'Doi y', p_as: 'buyer' });
  await fails(order(u, [group(shopId, [line('P1', 4)])], { platformVoucherId: 'all10' }), /đã dùng/);
  await t.rpc(u.id, 'cancel_order', { p_id: b.id, p_reason: 'Doi y', p_as: 'buyer' });
  assert.equal((await profile(u)).coins, 1000000);
  assert.ok((await t.rpc(u.id, 'get_catalog')).vouchers.some((v) => v.id === 'all10'));
});

test('voucher khách mới chỉ dùng cho đơn đầu tiên', async () => {
  const u = await t.user();
  const r = await order(u, [group(shopId, [line('P1', 2)])], { platformVoucherId: 'new30' });
  assert.equal((await row(r.orderIds[0])).discount, 30000);
  const v = await t.user();
  await order(v, [group(shopId, [line('P1')])]);
  assert.ok(!(await t.rpc(v.id, 'get_catalog')).vouchers.some((x) => x.id === 'new30'));
  await fails(order(v, [group(shopId, [line('P1', 2)])], { platformVoucherId: 'new30' }), /Voucher/);
});

test('ví: không tự nạp được; thanh toán, hủy, trả hàng không làm sinh ra tiền', async () => {
  const u = await t.user();
  await fails(t.rpc(u.id, 'admin_adjust_wallet', { p_phone: u.phone, p_amount: 1000000, p_reason: 'x' }), /quản trị viên/);
  await fails(order(u, [group(shopId, [line('P1')])], { payment: 'wallet' }), /Số dư ví không đủ/);
  await t.rpc(admin.id, 'admin_adjust_wallet', { p_phone: u.phone, p_amount: 500000, p_reason: 'Da nhan chuyen khoan' });
  const r = await order(u, [group(shopId, [line('P1')])], { payment: 'wallet' });
  assert.equal(Number((await profile(u)).wallet), 365000);
  await t.rpc(u.id, 'cancel_order', { p_id: r.orderIds[0], p_reason: 'x', p_as: 'buyer' });
  assert.equal(Number((await profile(u)).wallet), 500000);
  await fails(t.rpc(u.id, 'cancel_order', { p_id: r.orderIds[0], p_reason: 'x', p_as: 'buyer' }), /không hủy được/);
  assert.equal(Number((await profile(u)).wallet), 500000);

  // Đơn COD trả hàng: shop hoàn trực tiếp, ví không đổi
  const before = await stock('P1');
  const c = await order(u, [group(shopId, [line('P1')])]);
  await deliver(u, c.orderIds[0], seller);
  const coins = (await profile(u)).coins;
  assert.equal(coins, 1350);
  await t.rpc(u.id, 'request_return', { p_id: c.orderIds[0], p_reason: 'Hong', p_note: null });
  await fails(t.rpc(u.id, 'resolve_return', { p_id: c.orderIds[0], p_approve: true }), /không quản lý/);
  await t.rpc(seller.id, 'resolve_return', { p_id: c.orderIds[0], p_approve: true });
  await fails(t.rpc(seller.id, 'resolve_return', { p_id: c.orderIds[0], p_approve: true }), /đã được xử lý/);
  assert.equal(Number((await profile(u)).wallet), 500000);
  assert.equal((await profile(u)).coins, 0, 'thu lại Xu thưởng của đơn đã trả');
  assert.equal(await stock('P1'), before);
});

test('trạng thái đơn: đúng người, đúng thứ tự', async () => {
  const u = await t.user();
  const other = await t.user();
  const id = (await order(u, [group(shopId, [line('P1')])])).orderIds[0];
  const go = (who, s) => t.rpc(who.id, 'advance_order', { p_id: id, p_status: s });
  await fails(go(u, 'packing'), /không quản lý/);
  await fails(go(other, 'packing'), /Không tìm thấy/);
  await fails(go(seller, 'delivered'), /Không chuyển được/);
  await go(seller, 'packing');
  await t.rpc(seller.id, 'advance_order', { p_id: id, p_status: 'shipping', p_code: 'GHN123' });
  await fails(go(seller, 'delivered'), /Chờ người mua/);
  await fails(t.rpc(u.id, 'cancel_order', { p_id: id, p_reason: 'x', p_as: 'buyer' }), /không hủy được/);
  await fails(t.rpc(other.id, 'cancel_order', { p_id: id, p_reason: 'x', p_as: 'seller' }), /Không tìm thấy/);
  await go(u, 'delivered');
  const o = await row(id);
  assert.equal(o.status, 'delivered');
  assert.deepEqual(o.tracking, { carrier: 'GHN', code: 'GHN123' });
  assert.deepEqual(o.timeline.map((x) => x.status), ['pending', 'packing', 'shipping', 'delivered']);
});

test('khách quên xác nhận: đơn tự hoàn tất sau 10 ngày', async () => {
  const u = await t.user();
  const id = (await order(u, [group(shopId, [line('P1')])])).orderIds[0];
  await t.rpc(seller.id, 'advance_order', { p_id: id, p_status: 'packing' });
  await t.rpc(seller.id, 'advance_order', { p_id: id, p_status: 'shipping' });
  await t.db.exec('select private.run_due_jobs()');
  assert.equal((await row(id)).status, 'shipping');
  const old = Date.now() - 11 * 86400_000;
  await t.db.query(`update orders set timeline = jsonb_build_array(jsonb_build_object('status', 'shipping', 'at', $2::bigint)) where id = $1`, [id, old]);
  await t.db.exec('select private.run_due_jobs()');
  assert.equal((await row(id)).status, 'delivered');
});

test('Flash Sale: áp giá đúng khung, không bán quá số suất, hủy thì trả suất', async () => {
  const u = await t.user();
  const day = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
  const reg = (args) => t.rpc(seller.id, 'register_flash', { p_product: 'P1', p_slot: `${day}-12`, p_price: 70000, p_total: 3, ...args });
  await fails(reg({ p_price: 99000 }), /ít nhất 5%/);
  await fails(reg({ p_slot: '2020-01-01-12' }), /sắp tới/);
  await fails(t.rpc(u.id, 'register_flash', { p_product: 'P1', p_slot: `${day}-12`, p_price: 70000, p_total: 3 }), /không quản lý/);
  await reg();
  await fails(reg(), /đã đăng ký/);
  await t.rpc(u.id, 'set_flash_reminder', { p_product: 'P1', p_slot: `${day}-12`, p_on: true });
  await t.db.exec(`update flash_entries set starts_at = now() - interval '1 minute'; update flash_reminders set starts_at = now() - interval '1 minute'`);
  await t.db.exec('select private.run_due_jobs()');
  assert.ok((await t.rpc(u.id, 'get_mine')).notifications.some((n) => /Flash Sale đã bắt đầu/.test(n.title)));

  const id = (await order(u, [group(shopId, [line('P1', 2)])])).orderIds[0];
  assert.equal((await row(id)).subtotal, 140000);
  await fails(order(u, [group(shopId, [line('P1', 2)])]), /chỉ còn 1 suất/);
  await t.rpc(u.id, 'cancel_order', { p_id: id, p_reason: 'x', p_as: 'buyer' });
  assert.equal((await t.one('select sold from flash_entries')).sold, 0);
  await t.db.exec('delete from flash_entries');
});

test('điểm danh và vòng quay: mỗi ngày một lần, máy chủ chọn thưởng', async () => {
  const u = await t.user();
  await t.db.query(`insert into checkins select $1, private.today() - n from generate_series(1, 6) n`, [u.id]);
  assert.equal(await t.rpc(u.id, 'check_in'), 500);
  await fails(t.rpc(u.id, 'check_in'), /đã điểm danh/);
  assert.equal((await profile(u)).coins, 500);

  const i = await t.rpc(u.id, 'spin_wheel');
  assert.ok(i >= 0 && i < 8);
  await fails(t.rpc(u.id, 'spin_wheel'), /hết lượt/);
  // Tỉ lệ thực tế khớp tỉ lệ công bố
  const seen = Array(8).fill(0);
  for (let k = 0; k < 1500; k++) {
    await t.db.query('delete from spins where user_id = $1', [u.id]);
    seen[await t.rpc(u.id, 'spin_wheel')]++;
  }
  [30, 10, 20, 12, 10, 12, 2, 4].forEach((w, k) => assert.ok(Math.abs(seen[k] / 15 - w) < 5, `ô ${k}: ${seen[k] / 15}% so với ${w}%`));
  const v = await t.one('select id from vouchers where user_id = $1 limit 1', [u.id]);
  const other = await t.user();
  await fails(t.rpc(other.id, 'save_voucher', { p_id: v.id }), /không còn dùng được/);
  assert.ok(!(await t.rpc(other.id, 'get_catalog')).vouchers.some((x) => x.id === v.id));
});

test('giới thiệu: thưởng cả hai một lần khi đơn đầu giao xong', async () => {
  const a = await t.user();
  const b = await t.user();
  const code = (await profile(a)).referral_code;
  await fails(t.rpc(a.id, 'apply_referral', { p_code: code }), /chính mình/);
  await fails(t.rpc(b.id, 'apply_referral', { p_code: 'VHZZZZZZ' }), /không tồn tại/);
  await t.rpc(b.id, 'apply_referral', { p_code: code.toLowerCase() });
  for (let i = 0; i < 2; i++) await deliver(b, (await order(b, [group(shopId, [line('P1')])])).orderIds[0], seller);
  assert.equal((await profile(a)).coins, 10000);
  assert.equal((await profile(b)).coins, 10000 + 1350 * 2);
  assert.equal((await t.rpc(a.id, 'get_mine')).invited.length, 1);
});

test('đánh giá: chỉ người đã nhận hàng, mỗi món một lần, shop phản hồi được', async () => {
  const u = await t.user();
  const id = (await order(u, [group(shopId, [line('P1')])])).orderIds[0];
  const review = (who, extra = {}) => t.rpc(who.id, 'add_review', { p: { orderId: id, productId: 'P1', variantId: 'v1', rating: 4, text: 'Ngon', images: ['https://example.com/r.jpg'], ...extra } });
  await fails(review(u), /đã nhận hàng/);
  await deliver(u, id, seller);
  await fails(review(seller), /đã nhận hàng/);
  await fails(review(u, { images: ['javascript:alert(1)'] }), /không hợp lệ/);
  await fails(review(u, { rating: 9 }), /check constraint/);
  await review(u);
  await review(u);
  await t.rpc(u.id, 'rate_shop', { p_order: id, p_shipping: 5, p_packing: 4, p_service: 3 });
  const c = await t.rpc(null, 'get_catalog');
  const p = c.products.find((x) => x.id === 'P1');
  assert.deepEqual([p.rating, p.ratingCount, p.reviews.length, p.reviews[0].user], [4, 1, 1, 'k***h']);
  assert.equal(c.shops.find((s) => s.id === shopId).rating, 4);
  await fails(t.rpc(u.id, 'reply_review', { p_id: p.reviews[0].id, p_text: 'x' }), /không quản lý/);
  await t.rpc(seller.id, 'reply_review', { p_id: p.reviews[0].id, p_text: 'Cam on' });
});

test('tin nhắn: nhiều khách mỗi shop, người ngoài không đọc được', async () => {
  const a = await t.user();
  const b = await t.user();
  const say = (who, buyer, text) => t.rpc(who.id, 'send_message', { p_shop: shopId, p_buyer: buyer, p: { text } });
  await say(a, null, 'Con hang khong');
  await say(b, null, 'Ship may ngay');
  await say(seller, a.id, 'Da con');
  await fails(say(b, a.id, 'gia lam shop'), /không quản lý/);
  await fails(say(seller, admin.id, 'spam'), /chưa từng liên hệ/);
  await fails(say(seller, null, 'tu nhan'), /shop của bạn/);
  const ta = (await t.rpc(a.id, 'get_mine')).threads;
  assert.deepEqual(ta.map((x) => [x.key, x.messages.map((m) => m.from)]), [[shopId, ['me', 'shop']]]);
  const ts = (await t.rpc(seller.id, 'get_mine')).threads.map((x) => x.key);
  assert.ok(ts.includes(`${shopId}~${a.id}`) && ts.includes(`${shopId}~${b.id}`));
  await t.rpc(a.id, 'read_chat', { p_shop: shopId, p_buyer: null });
  await fails(t.rpc(b.id, 'read_chat', { p_shop: shopId, p_buyer: a.id }), /không quản lý/);
});

test('người bán: không sửa được hàng shop khác, không tự gắn nhãn Mall, hàng mới phải chờ duyệt', async () => {
  const u = await t.user();
  const save = (who, extra) => t.rpc(who.id, 'save_product', { p: { ...PRODUCT, shopId, variants: [{ id: 'v1', name: 'Goi', price: 50000, stock: 5 }], ...extra } });
  await fails(save(u, { id: 'P9' }), /không quản lý/);
  await fails(save(seller, { id: 'P9', shopId: 'vhfresh' }), /không quản lý/);
  await fails(save(seller, { id: 'P9', images: ['file:///a.jpg'] }), /không hợp lệ/);
  await fails(save(seller, { id: 'P9', variants: [{ id: 'v1', name: 'Goi', price: 1, stock: 5 }] }), /Giá bán/);
  await save(seller, { id: 'P9' });
  const seen = async (who) => (await t.rpc(who, 'get_catalog')).products.find((p) => p.id === 'P9');
  assert.equal(await seen(null), undefined);
  const mine = await seen(seller.id);
  assert.equal(mine.review, 'pending');
  assert.deepEqual([...mine.tags].sort(), ['freeship', 'new']);
  await fails(t.rpc(seller.id, 'admin_review_product', { p_id: 'P9', p_review: 'approved' }), /quản trị viên/);
  await fails(order(u, [group(shopId, [line('P9')])]), /ngừng bán/);
  await t.rpc(admin.id, 'admin_review_product', { p_id: 'P9', p_review: 'approved' });
  assert.ok(await seen(null));

  // Theo dõi giá: giảm giá thì báo
  await t.rpc(u.id, 'set_price_watch', { p_product: 'P9', p_on: true });
  await save(seller, { id: 'P9', variants: [{ id: 'v1', name: 'Goi', price: 40000, stock: 5 }] });
  assert.match((await t.rpc(u.id, 'get_mine')).notifications[0].body, /50\.000đ còn 40\.000đ/);
});

test('khóa shop thì hàng biến mất và không đặt được', async () => {
  const u = await t.user();
  await t.rpc(u.id, 'add_report', { p_target: 'product', p_target_id: 'P9', p_reason: 'Hang gia', p_note: null });
  const r = (await t.rpc(admin.id, 'get_mine')).reports[0];
  await fails(t.rpc(u.id, 'admin_resolve_report', { p_id: r.id, p_action: 'suspendShop' }), /quản trị viên/);
  await t.rpc(admin.id, 'admin_resolve_report', { p_id: r.id, p_action: 'suspendShop' });
  assert.ok(!(await t.rpc(null, 'get_catalog')).products.some((p) => p.shopId === shopId));
  await fails(order(u, [group(shopId, [line('P1')])]), /không hoạt động/);
  await t.rpc(admin.id, 'admin_set_shop', { p_id: shopId, p_status: 'active' });
});

test('mua định kỳ: tạo đơn đến hạn, giảm 5%', async () => {
  const u = await t.user();
  await t.db.exec(`update variants set stock = 50 where product_id = 'P1'`);
  const sub = { productId: 'P1', variantId: 'v1', qty: 2, everyDays: 14 };
  await t.rpc(u.id, 'save_subscription', { p: { ...sub, nextAt: Date.now() } });
  let m = await t.rpc(u.id, 'get_mine');
  assert.deepEqual([m.orders[0].subtotal, m.orders[0].discount, m.orders[0].shippingFee], [200000, 10000, 35000]);
  const s = m.subscriptions[0];
  assert.ok(s.nextAt > Date.now() + 13 * 86400_000);
  await fails(t.rpc(seller.id, 'run_subscription_now', { p_id: s.id }), /Không tìm thấy/);
  await t.db.exec(`update subscriptions set next_at = now() - interval '1 hour'`);
  await t.db.exec('select private.run_due_jobs()');
  m = await t.rpc(u.id, 'get_mine');
  assert.equal(m.orders.length, 2);
  await t.rpc(u.id, 'cancel_subscription', { p_id: s.id });
  assert.equal((await t.rpc(u.id, 'get_mine')).subscriptions.length, 0);
});

test('không xem được đơn của người khác', async () => {
  const u = await t.user();
  const m = await t.rpc(u.id, 'get_mine');
  assert.deepEqual([m.orders, m.shopOrders, m.adminOrders, m.threads, m.reports], [[], [], [], [], []]);
});

test('tải ảnh: chỉ vào thư mục của mình', async () => {
  await t.as(seller.id, `insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${seller.id}/a.jpg`]);
  await fails(t.as(seller.id, `insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${admin.id}/a.jpg`]), /row-level security/);
});
