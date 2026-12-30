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
