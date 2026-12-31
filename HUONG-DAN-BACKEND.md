# Cài backend Supabase cho VHFresh

Máy chủ gồm cơ sở dữ liệu, đăng nhập OTP, kho ảnh và cập nhật tức thì. Toàn bộ nằm trong thư mục `supabase/`. Chưa làm các bước dưới thì app vẫn chạy bằng dữ liệu mẫu.

## 1. Tạo dự án

1. Đăng ký tại [supabase.com](https://supabase.com), bấm **New project**.
2. Region chọn **Southeast Asia (Singapore)** để gần Việt Nam nhất. Tự đặt và cất kỹ mật khẩu database.

## 2. Tạo bảng và hàm

1. Mở **SQL Editor > New query**.
2. Dán toàn bộ nội dung file [`supabase/setup.sql`](supabase/setup.sql), bấm **Run**.
3. Nếu báo lỗi thì chưa có gì thay đổi (cả file chạy trọn hoặc không chạy). Chép lại câu báo lỗi để sửa.

## 3. Bật đăng nhập bằng số điện thoại

Vào **Authentication > Sign In / Providers**:

1. **Tắt Email.** Để bật thì một người tạo được nhiều tài khoản miễn phí để gom Xu và mã giới thiệu.
2. **Bật Phone.** Muốn gửi SMS thật phải có tài khoản nhà cung cấp SMS (Twilio, MessageBird, Vonage…), phí tính theo tin.
3. Để thử trước khi có SMS: ở mục **Test phone numbers and OTPs**, nhập ví dụ `84900000001=123456`. Xóa số thử trước khi mở bán.

## 4. Nối app

1. Chép `.env.example` thành `.env.local`.
2. Điền **Project URL** và khóa **publishable** (hoặc `anon`).
3. Chạy lại `npx expo start --clear`.

Không đưa khóa `secret` / `service_role` hay mật khẩu database vào app, GitHub hoặc tin nhắn.

## 5. Đặt quản trị viên đầu tiên

Đăng nhập app một lần bằng số của bạn, rồi chạy trong SQL Editor (thay số điện thoại):

```sql
update public.profiles set is_admin = true where phone = '0900000001';
```

Quản trị viên quản lý shop VHFresh Official trong **Kênh người bán**, và duyệt shop, sản phẩm, báo cáo trong **Tôi > Quản trị sàn**.

**Nhận chuyển khoản:** vào **Quản trị sàn > Cài đặt**, bật "Nhận chuyển khoản ngân hàng" và nhập tài khoản. Chưa nhập thì khách không thấy cách trả này. Trước khi mở bán, tự quét thử mã QR và chuyển một khoản nhỏ để chắc chắn tiền về đúng tài khoản.

## 6. Xem lại trước khi mở bán

- **Tồn kho:** đang đặt tạm 50 cho mỗi phân loại. Sửa theo kho thật.
- **Giá, voucher, combo của VHFresh:** lấy từ dữ liệu ban đầu, voucher hết hạn sau 30 ngày kể từ lúc cài.
- **Các khoản thưởng tốn tiền thật** (1 Xu = 1đ khi khách trả tiền), sửa trong **Quản trị sàn > Cài đặt**. Các mục còn lại sửa trong bảng `app_settings`; app tự đọc số mới:

| Cột | Mặc định | Ý nghĩa |
|---|---|---|
| `order_coin_percent` | 1 | % giá trị đơn thưởng thành Xu khi giao xong |
| `max_coin_percent` | 50 | Phần giá trị đơn tối đa trả bằng Xu |
| `referral_reward` | 10000 | Xu cho mỗi bên khi giới thiệu thành công |
| `checkin_rewards` | 100 đến 500 | Xu điểm danh 7 ngày |
| `spin_enabled` | true | Bật / tắt vòng quay |
| `subscription_discount` | 5 | % giảm khi mua định kỳ |
| `freeship_threshold` | 1000000 | Đơn từ mức này miễn phí ship |
| `auto_complete_days` | 10 | Tự hoàn tất đơn nếu khách không bấm "Đã nhận hàng" |
| `commission_percent` | 5 | Phí sàn thu của shop đối tác |
| `return_days` | 7 | Số ngày được trả hàng; hết hạn thì đối soát cho shop |
| `bank_expire_hours` | 24 | Đơn chuyển khoản tự hủy nếu chưa nhận tiền |
| `payout_min` | 50000 | Số tiền rút tối thiểu |

- **Điều khoản và Chính sách bảo mật** trong app là bản nháp. Nhờ người phụ trách pháp lý đọc, bổ sung tên pháp nhân, mã số thuế, địa chỉ trong `src/data/legal.ts`, rồi đổi `LEGAL_DRAFT` thành `false`.

## 7. Tiền của shop đối tác

- **Đơn trả trước** (ví, chuyển khoản): sàn giữ tiền. Hết hạn trả hàng, shop được cộng tiền hàng và phí ship, trừ phí sàn.
- **Đơn COD:** shop tự thu tiền khách nên chỉ bị trừ phí sàn. Số dư shop có thể âm; khi shop nộp tiền thì ghi vào **Quản trị sàn > Tiền > Điều chỉnh số dư shop**.
- Voucher sàn, giảm giá mua định kỳ và Xu do sàn chịu, được bù lại cho shop. Voucher shop, combo, Flash Sale và miễn phí ship của đơn lớn do shop chịu.
- App chỉ ghi sổ, **không tự chuyển tiền**. Quản trị viên chuyển trong app ngân hàng trước, rồi mới bấm "Đã nhận tiền" / "Đã chuyển".

## 8. Thông báo đẩy

Phần code đã có. Cần bản app tự build, Expo Go không nhận được:

1. Chạy `npx eas-cli@latest init` trong thư mục `mobile` để gắn mã dự án vào `app.json`.
2. Android: tạo dự án Firebase, tải `google-services.json` và nạp khóa FCM V1 theo [hướng dẫn của Expo](https://docs.expo.dev/push-notifications/fcm-credentials/).
3. iOS: cần tài khoản Apple Developer, EAS tự tạo khóa khi build.
4. Build rồi cài lên máy thật: `npx eas-cli@latest build`.

## Quy tắc đang áp dụng

- Máy chủ tự tính giá, phí ship, voucher, Xu. App gửi giá sai cũng không có tác dụng; nếu tổng tiền tăng so với lúc khách xem thì đơn không được tạo và app báo số mới.
- Ví không tự nạp được. Quản trị viên cộng / trừ trong trang Quản trị sau khi tiền thật đã chuyển.
- Đơn COD bị trả: shop hoàn tiền trực tiếp cho khách, ví không được cộng.
- Mỗi voucher dùng một lần mỗi người; đơn bị hủy thì trả lại lượt.
- Shop mới và sản phẩm mới phải được duyệt mới hiện với người mua.

## Chưa có

- Cổng VNPay, MoMo, ZaloPay: bản nối máy chủ nhận COD, số dư ví và chuyển khoản (quản trị viên tự đối chiếu).
- Kết nối GHN / GHTK: người bán tự tạo vận đơn rồi nhập mã.
- Tự nhận biết tiền về từ ngân hàng: cần dịch vụ như Casso, SePay hoặc cổng thanh toán.

## Dành cho lập trình viên

```powershell
npm run backend:test
```

Chạy 37 bài kiểm thử trên PostgreSQL ngay trong Node, không cần Supabase.

```powershell
npm run backend:dev
```

Mở máy chủ thử tại `http://127.0.0.1:54321` (OTP `123456`, quản trị viên `0900000000`, tắt là mất dữ liệu). Chạy app với máy chủ thử:

```powershell
node --env-file=supabase/dev.env node_modules/expo/bin/cli start --web --port 8083
```

Sửa file trong `supabase/migrations/` hoặc `src/data/catalog.ts` xong thì chạy `npm run backend:build` để tạo lại `setup.sql`.
