import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, test } from 'node:test';
import { start } from './harness.mjs';

let t, admin, seller, shopId;
const BANK = { bin: '970436', name: 'Vietcombank', account: '0123456789', holder: 'Nguyen Van A' };
const fails = (promise, re) => assert.rejects(promise, (e) => (assert.match(e.message, re), true));
const item = (qty = 1) => ({ productId: 'P1', variantId: 'v1', qty });
const order = (u, extra = {}, items = [item()]) =>
  t.rpc(u.id, 'place_order', { p: { requestId: randomUUID(), addressId: u.addressId, payment: 'cod', expectedTotal: 99_000_000, groups: [{ shopId, method: 'fast', items }], ...extra } });
const row = (id) => t.one('select * from orders where id = $1', [id]);
const wallet = async (u) => Number((await t.one('select wallet from profiles where id = $1', [u.id])).wallet);
const mine = (u) => t.rpc(u.id, 'get_mine');
const balance = async () => (await mine(seller)).shopFinance[shopId].balance;
const jobs = () => t.db.exec('select private.run_due_jobs()');
const deliver = async (u, id) => {
  for (const [who, s] of [[seller, 'packing'], [seller, 'shipping'], [u, 'delivered']]) await t.rpc(who.id, 'advance_order', { p_id: id, p_status: s });
};
const passReturnWindow = (id) => t.db.query(`update orders set delivered_at = now() - interval '8 days' where id = $1`, [id]);

before(async () => {
  t = await start();
  admin = await t.user({ admin: true });
  seller = await t.user();
  shopId = await t.rpc(seller.id, 'register_shop', { p: { name: 'Shop Demo', phone: '0900000009', location: 'Đà Nẵng', logo: 'https://example.com/l.png' } });
  await t.rpc(admin.id, 'admin_set_shop', { p_id: shopId, p_status: 'active' });
  await t.rpc(seller.id, 'save_product', { p: { id: 'P1', shopId, name: 'Tra demo', categoryId: 'thao-moc', images: ['https://example.com/a.jpg'], description: 'x', tags: [], variants: [{ id: 'v1', name: 'Goi', price: 100000, stock: 500 }] } });
  await t.rpc(admin.id, 'admin_review_product', { p_id: 'P1', p_review: 'approved' });
});

test('chuyển khoản tắt cho tới khi quản trị viên nhập tài khoản ngân hàng', async () => {
  const u = await t.user();
  await fails(order(u, { payment: 'bank' }), /chưa được hỗ trợ/);
  await fails(t.rpc(u.id, 'admin_save_settings', { p: { bank: BANK } }), /quản trị viên/);
  await fails(t.rpc(admin.id, 'admin_save_settings', { p: { bank: { ...BANK, account: 'x y' } } }), /Số tài khoản/);
  await fails(t.rpc(admin.id, 'admin_save_settings', { p: { commissionPercent: 90 } }), /không hợp lệ/);
  await t.rpc(admin.id, 'admin_save_settings', { p: { bank: BANK } });
  const { settings } = await t.rpc(null, 'get_catalog');
  assert.deepEqual([settings.bank.holder, settings.commissionPercent, settings.freeshipThreshold], ['NGUYEN VAN A', 5, 1000000]);
});

test('chuyển khoản: shop chỉ thấy đơn sau khi sàn nhận tiền', async () => {
  const u = await t.user();
  const requestId = randomUUID();
  const r = await order(u, { payment: 'bank', requestId });
  assert.match(r.payCode, /^VHF[0-9A-F]{8}$/);
  assert.deepEqual(await order(u, { payment: 'bank', requestId }), r, 'gửi lại vẫn cùng một mã');
  const id = r.orderIds[0];
  assert.ok(!(await mine(seller)).shopOrders.some((o) => o.id === id));
  await fails(t.rpc(seller.id, 'advance_order', { p_id: id, p_status: 'packing' }), /chưa được thanh toán/);
  assert.equal((await mine(admin)).adminPayments.find((p) => p.code === r.payCode).due, 135000);
  assert.deepEqual((await mine(u)).adminPayments, []);

  await fails(t.rpc(u.id, 'admin_confirm_payment', { p_code: r.payCode, p_amount: 135000 }), /quản trị viên/);
  await fails(t.rpc(admin.id, 'admin_confirm_payment', { p_code: r.payCode, p_amount: 100000 }), /chuyển thiếu 35\.000đ/);
  await t.rpc(admin.id, 'admin_confirm_payment', { p_code: r.payCode, p_amount: 140000 });
  assert.equal(await wallet(u), 5000, 'tiền thừa vào ví');
  await fails(t.rpc(admin.id, 'admin_confirm_payment', { p_code: r.payCode, p_amount: 140000 }), /đã được xác nhận/);
  assert.ok((await mine(seller)).shopOrders.some((o) => o.id === id && o.paidAt));

  await t.rpc(seller.id, 'cancel_order', { p_id: id, p_reason: 'Het hang', p_as: 'seller' });
  assert.equal(await wallet(u), 140000, 'đơn đã trả tiền bị hủy thì hoàn vào ví');
});

test('quá hạn chuyển khoản: hủy đơn, trả kho, không hoàn tiền; tiền về muộn thì vào ví', async () => {
  const u = await t.user();
  const stock = async () => (await t.one(`select stock from variants where product_id = 'P1'`)).stock;
  const s0 = await stock();
  const r = await order(u, { payment: 'bank' });
  await jobs();
  assert.equal((await row(r.orderIds[0])).status, 'pending');
  await t.db.query(`update orders set created_at = now() - interval '25 hours' where id = $1`, [r.orderIds[0]]);
  await jobs();
  const o = await row(r.orderIds[0]);
  assert.deepEqual([o.status, o.cancel.by, o.refunded_to_wallet], ['cancelled', 'system', null]);
  assert.equal(await stock(), s0);
  assert.equal(await wallet(u), 0);
  await t.rpc(admin.id, 'admin_confirm_payment', { p_code: r.payCode, p_amount: 135000 });
  assert.equal(await wallet(u), 135000);
  assert.equal((await row(r.orderIds[0])).status, 'cancelled');
});

test('không giữ hàng bằng nhiều lần đặt mà không trả tiền', async () => {
  const u = await t.user();
  for (let i = 0; i < 3; i++) await order(u, { payment: 'bank' });
  await fails(order(u, { payment: 'bank' }), /3 lần đặt chưa chuyển khoản/);
  await fails(t.rpc(u.id, 'cancel_order', { p_id: (await mine(u)).orders[0].id, p_reason: 'x', p_as: 'system' }), /Không tìm thấy/);
});

test('đối soát: COD thu phí sàn, trả trước trả tiền cho shop, sàn bù voucher và Xu', async () => {
  const u = await t.user();
  await t.db.query('update profiles set coins = 20000 where id = $1', [u.id]);
  const b0 = await balance();
  // Đơn COD: 3 x 100.000 + ship 35.000, voucher sàn 10% = 30.000, Xu 20.000
  const cod = (await order(u, { platformVoucherId: 'all10', useCoins: true }, [item(3)])).orderIds[0];
  assert.equal((await row(cod)).total, 285000);
  await deliver(u, cod);
  await jobs();
  assert.equal(await balance(), b0, 'còn trong hạn trả hàng thì chưa đối soát');
  assert.equal((await mine(seller)).shopFinance[shopId].pending, 30000 + 20000 - 15000);
  await passReturnWindow(cod);
  await jobs();
  await jobs();
  assert.equal(await balance(), b0 + 35000, 'chỉ đối soát một lần');

  // Đơn trả trước: sàn giữ 135.000, trừ phí 5% của 100.000
  await t.rpc(admin.id, 'admin_adjust_wallet', { p_phone: u.phone, p_amount: 135000, p_reason: 'x' });
  const pre = (await order(u, { payment: 'wallet' })).orderIds[0];
  await deliver(u, pre);
  await passReturnWindow(pre);
  await jobs();
  assert.equal(await balance(), b0 + 35000 + 130000);
  await fails(t.rpc(u.id, 'request_return', { p_id: pre, p_reason: 'x', p_note: null }), /quá/i);
});

test('đang tranh chấp trả hàng thì chưa đối soát; đồng ý trả thì shop không được cộng', async () => {
  const u = await t.user();
  const b0 = await balance();
  const id = (await order(u)).orderIds[0];
  await deliver(u, id);
  await t.rpc(u.id, 'request_return', { p_id: id, p_reason: 'Hong', p_note: null });
  await passReturnWindow(id);
  await jobs();
  assert.equal(await balance(), b0);
  await t.rpc(seller.id, 'resolve_return', { p_id: id, p_approve: true });
  await jobs();
  assert.equal(await balance(), b0);
});

test('rút tiền: trừ ngay, không rút quá, từ chối thì trả lại', async () => {
  const b0 = await balance();
  assert.ok(b0 >= 100000);
  const ask = (who, shop, amount, bank = BANK) => t.rpc(who.id, 'request_payout', { p_shop: shop, p_amount: amount, p_bank: bank });
  const u = await t.user();
  await fails(ask(u, shopId, 100000), /không quản lý/);
  await fails(ask(admin, 'vhfresh', 100000), /không quản lý/);
  await fails(ask(seller, shopId, b0 + 1), /không đủ/);
  await fails(ask(seller, shopId, -100000), /tối thiểu/);
  await fails(ask(u, null, 50000), /Số dư ví không đủ/);
  await ask(seller, shopId, 100000);
  assert.equal(await balance(), b0 - 100000);
  const p = (await mine(admin)).adminPayouts.find((x) => x.status === 'pending');
  assert.deepEqual([p.amount, p.bank.account, p.name], [100000, '0123456789', 'Shop Demo']);
  await fails(t.rpc(seller.id, 'admin_resolve_payout', { p_id: p.id, p_paid: true, p_note: null }), /quản trị viên/);
  await t.rpc(admin.id, 'admin_resolve_payout', { p_id: p.id, p_paid: false, p_note: 'Sai ten' });
  assert.equal(await balance(), b0);
  await fails(t.rpc(admin.id, 'admin_resolve_payout', { p_id: p.id, p_paid: false, p_note: null }), /đã được xử lý/);

  await t.rpc(admin.id, 'admin_adjust_wallet', { p_phone: u.phone, p_amount: 80000, p_reason: 'x' });
  await ask(u, null, 80000);
  const w = (await mine(admin)).adminPayouts.find((x) => x.status === 'pending');
  await t.rpc(admin.id, 'admin_resolve_payout', { p_id: w.id, p_paid: true, p_note: null });
  assert.equal(await wallet(u), 0);
  assert.equal((await mine(u)).payouts[0].status, 'paid');
  assert.equal((await mine(u)).bankAccount.name, 'Vietcombank');
});

test('chặn hội thoại: hai chiều đều dừng, chỉ bên chặn mở được', async () => {
  const u = await t.user();
  const say = (who, buyer) => t.rpc(who.id, 'send_message', { p_shop: shopId, p_buyer: buyer, p: { text: 'alo' } });
  await say(u, null);
  await t.rpc(u.id, 'block_chat', { p_shop: shopId, p_buyer: null, p_on: true });
  await fails(say(seller, u.id), /bị chặn/);
  await fails(t.rpc(seller.id, 'block_chat', { p_shop: shopId, p_buyer: u.id, p_on: false }), /bên kia chặn/);
  await fails(t.rpc(u.id, 'block_chat', { p_shop: shopId, p_buyer: u.id, p_on: true }), /không quản lý/);
  assert.equal((await mine(u)).threads[0].blockedBy, 'me');
  await t.rpc(u.id, 'block_chat', { p_shop: shopId, p_buyer: null, p_on: false });
  await say(seller, u.id);
});

test('báo cáo đánh giá: quản trị gỡ thì điểm được tính lại', async () => {
  const u = await t.user();
  const id = (await order(u)).orderIds[0];
  await deliver(u, id);
  await t.rpc(u.id, 'add_review', { p: { orderId: id, productId: 'P1', variantId: 'v1', rating: 1, text: 'chui bay' } });
  const p1 = async () => (await t.rpc(null, 'get_catalog')).products.find((p) => p.id === 'P1');
  const r = (await p1()).reviews[0];
  await t.rpc(seller.id, 'add_report', { p_target: 'review', p_target_id: r.id, p_reason: 'Xuc pham', p_note: null });
  const rep = (await mine(admin)).reports.find((x) => x.target === 'review');
  await t.rpc(admin.id, 'admin_resolve_report', { p_id: rep.id, p_action: 'removeReview' });
  const after = await p1();
  assert.deepEqual([after.rating, after.ratingCount, after.reviews.length], [0, 0, 0]);
});

test('thông báo đẩy: gửi đúng máy, không lộ nội dung chat, lỗi gửi không hỏng đơn', async () => {
  const u = await t.user();
  const token = 'ExponentPushToken[abc123]';
  await fails(t.rpc(u.id, 'register_push', { p_token: 'http://x', p_platform: 'android' }), /không hợp lệ/);
  await t.rpc(u.id, 'register_push', { p_token: token, p_platform: 'android' });
  await order(u);
  const sent = await t.one('select * from net.sent order by id desc limit 1');
  assert.deepEqual([sent.url, sent.body[0].to, sent.body[0].title], ['https://exp.host/--/api/v2/push/send', token, 'Đặt hàng thành công']);
  await t.rpc(u.id, 'send_message', { p_shop: shopId, p_buyer: null, p: { text: 'x' } });
  await t.rpc(seller.id, 'send_message', { p_shop: shopId, p_buyer: u.id, p: { text: 'noi dung rieng' } });
  assert.ok(!JSON.stringify((await t.one('select body from net.sent order by id desc limit 1')).body).includes('noi dung rieng'));
  await t.db.exec('alter table net.sent rename to sent_off');
  await order(u);
  await t.db.exec('alter table net.sent_off rename to sent');
  await t.rpc(seller.id, 'unregister_push', { p_token: token });
  assert.ok(await t.one('select 1 from push_tokens where token = $1', [token]), 'người khác không gỡ được');
  await t.rpc(u.id, 'unregister_push', { p_token: token });
  assert.equal(await t.one('select 1 from push_tokens where token = $1', [token]), undefined);
});

test('xóa tài khoản: chặn khi còn đơn hoặc tiền, xóa thông tin cá nhân, không lấy lại ưu đãi khách mới', async () => {
  const u = await t.user();
  const id = (await order(u)).orderIds[0];
  await fails(t.rpc(u.id, 'delete_account'), /còn đơn hàng/);
  await deliver(u, id);
  await t.rpc(admin.id, 'admin_adjust_wallet', { p_phone: u.phone, p_amount: 1000, p_reason: 'x' });
  await fails(t.rpc(u.id, 'delete_account'), /Ví còn 1\.000đ/);
  await t.rpc(admin.id, 'admin_adjust_wallet', { p_phone: u.phone, p_amount: -1000, p_reason: 'x' });
  await fails(t.rpc(admin.id, 'delete_account'), /quản trị/);
  await fails(t.rpc(seller.id, 'delete_account'), /Shop của bạn còn đơn|Số dư shop/);
  await t.rpc(u.id, 'delete_account');
  assert.equal(await t.one('select 1 from auth.users where id = $1', [u.id]), undefined);
  assert.equal(await t.one('select 1 from profiles where id = $1', [u.id]), undefined);
  const o = await row(id);
  assert.deepEqual([o.buyer_id, o.address.phone, o.address.name], [null, '', 'Tài khoản đã xóa']);
  await passReturnWindow(id);
  await jobs();
  assert.ok((await row(id)).settled_at, 'đơn cũ vẫn đối soát cho shop');

  const again = randomUUID();
  await t.db.query('insert into auth.users values ($1, $2)', [again, `84${u.phone.slice(1)}`]);
  assert.ok(!(await t.rpc(again, 'get_catalog')).vouchers.some((v) => v.id === 'new30'));
  await fails(t.rpc(again, 'apply_referral', { p_code: (await t.one('select referral_code from profiles where id = $1', [admin.id])).referral_code }), /chưa đặt đơn nào/);
});

test('xóa tài khoản chủ shop: shop đóng lại, không thành shop của sàn đang bán', async () => {
  const s = await t.user();
  const id = await t.rpc(s.id, 'register_shop', { p: { name: 'Shop Tam', phone: '0900000008', location: 'Hà Nội', logo: 'https://example.com/l.png' } });
  await t.rpc(admin.id, 'admin_set_shop', { p_id: id, p_status: 'active' });
  await t.rpc(s.id, 'delete_account');
  const x = await t.one('select * from shops where id = $1', [id]);
  assert.deepEqual([x.status, x.phone, x.owner_id], ['suspended', null, null]);
  assert.ok(!(await t.rpc(null, 'get_catalog')).shops.some((y) => y.id === id));
});

test('ảnh: chỉ liệt kê và xóa được ảnh của mình', async () => {
  const [a, b] = [await t.user(), await t.user()];
  for (const u of [a, b]) await t.as(u.id, `insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${u.id}/x.png`]);
  assert.deepEqual((await t.as(a.id, 'select name from storage.objects')).map((r) => r.name), [`${a.id}/x.png`]);
  await t.as(a.id, `delete from storage.objects where bucket_id = 'media'`);
  assert.equal((await t.as(b.id, 'select name from storage.objects')).length, 1);
});
