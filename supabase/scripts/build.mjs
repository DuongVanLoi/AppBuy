// Tạo supabase/seed.sql từ src/data/catalog.ts và gộp tất cả thành supabase/setup.sql để dán vào SQL Editor.
// Chạy: npm run backend:build
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { seedDeals, seedProducts, seedShops, seedVouchers } from '../../src/data/catalog.ts';

const dir = new URL('../', import.meta.url);
const q = (v) => (v === undefined || v === null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const arr = (a = []) => (a.length ? `array[${a.map(q).join(', ')}]` : `'{}'::text[]`);
const rows = (list) => list.map((r) => `  (${r.join(', ')})`).join(',\n');

// Chỉ đưa shop và sản phẩm thật của VHFresh. Lượt bán, đánh giá bắt đầu từ 0; không mang số liệu mẫu lên bản thật.
const SHOP = 'vhfresh';
const START_STOCK = 50;
const shop = seedShops.find((s) => s.id === SHOP);
const products = seedProducts.filter((p) => p.shopId === SHOP);
const vouchers = seedVouchers.filter((v) => !v.shopId || v.shopId === SHOP);

const seed = `-- TỰ TẠO bởi supabase/scripts/build.mjs, đừng sửa tay.
-- Tồn kho đặt tạm ${START_STOCK} cho mỗi phân loại: vào Kênh người bán để sửa theo kho thật.
insert into public.shops (id, name, logo, is_mall, location, description, status) values
${rows([[q(shop.id), q(shop.name), q(shop.logo), 'true', q(shop.location), q(shop.description), "'active'"]])}
on conflict do nothing;

insert into public.products (id, shop_id, category_id, name, description, images, tags, review, created_at) values
${rows(products.map((p, i) => [q(p.id), q(p.shopId), q(p.categoryId), q(p.name), q(p.description), arr(p.images), arr((p.tags ?? []).filter((t) => t !== 'bestseller')), "'approved'", `now() - interval '${i} minutes'`]))}
on conflict do nothing;

insert into public.variants (product_id, id, name, price, original_price, stock, position) values
${rows(products.flatMap((p) => p.variants.map((v, i) => [q(p.id), q(v.id), q(v.name), v.price, q(v.originalPrice), START_STOCK, i])))}
on conflict do nothing;

insert into public.vouchers (id, code, title, type, value, max_discount, min_order, shop_id, first_order_only, expires_at) values
${rows(vouchers.map((v) => [q(v.id), q(v.code), q(v.title), q(v.type), v.value, q(v.maxDiscount), v.minOrder, q(v.shopId), String(v.code.startsWith('BANMOI')), `now() + interval '30 days'`]))}
on conflict do nothing;

insert into public.deals (id, shop_id, min_qty, percent) values
${rows(seedDeals.filter((d) => d.shopId === SHOP).map((d) => [q(d.id), q(d.shopId), d.minQty, d.percent]))}
on conflict do nothing;
`;
writeFileSync(new URL('seed.sql', dir), seed);

const parts = readdirSync(new URL('migrations/', dir)).filter((f) => f.endsWith('.sql')).sort();
const all = [
  '-- TỰ TẠO bởi supabase/scripts/build.mjs. Dán toàn bộ vào Supabase > SQL Editor của một dự án MỚI rồi bấm Run.',
  '-- Chạy lại nhiều lần được: không xóa dữ liệu đang có.',
  'begin;',
  ...parts.map((f) => `\n-- ===== ${f} =====\n` + readFileSync(new URL(`migrations/${f}`, dir), 'utf8')),
  '\n-- ===== seed.sql =====\n' + seed,
  'commit;\n',
]
  .join('\n')
  .replace(/\r\n/g, '\n');
writeFileSync(new URL('setup.sql', dir), all);
console.log(`seed: ${products.length} sản phẩm · setup.sql: ${(all.length / 1024).toFixed(0)} KB`);
