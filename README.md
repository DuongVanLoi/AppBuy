# VHFresh – App sàn thương mại điện tử (Android & iOS)

App mua sắm nhiều người bán theo mô hình giống Shopee. Viết bằng **React Native + Expo (SDK 58)**, dùng chung một bộ code cho Android, iOS và web. Màu sắc, font và logo lấy từ [vhfresh.com.vn](https://vhfresh.com.vn).

## Chạy thử

```powershell
cd mobile
npm install
npx expo start
```

- **Trên điện thoại:** cài app **Expo Go** (CH Play / App Store), điện thoại và máy tính dùng chung Wi‑Fi, rồi quét mã QR hiện trong terminal.
- **Trên trình duyệt:** bấm `w` trong terminal, hoặc chạy `npx expo start --web`.
- Đăng nhập thử: nhập số điện thoại bất kỳ (10 số), **mã OTP demo là `123456`**.

## Tính năng đã có

| Nhóm | Tính năng |
|---|---|
| Trang chủ | Banner tự chạy, lối tắt, danh mục, voucher, **Flash Sale có đồng hồ đếm ngược**, shop nổi bật, gợi ý / bán chạy / hàng mới |
| Tìm kiếm | Tìm không dấu ("mat ong" ra "mật ong"), lịch sử tìm, gợi ý, lọc theo danh mục, sắp xếp (liên quan, mới, bán chạy, giá) |
| Sản phẩm | Ảnh, giá gốc / giá giảm / giá flash sale, phân loại (size, dung tích), tồn kho, đánh giá, voucher shop, sản phẩm tương tự, yêu thích |
| Shop | Trang shop, theo dõi, voucher riêng của shop, danh mục trong shop, chat với shop |
| Giỏ hàng | **Gộp theo shop**, chọn từng món / cả shop / tất cả, đổi số lượng, xóa, hiển thị số tiền tiết kiệm |
| Thanh toán | Địa chỉ nhận hàng, **tách đơn theo từng shop**, chọn vận chuyển (Nhanh / Hỏa tốc / Tiết kiệm), tự áp voucher shop, chọn voucher sàn, lời nhắn, COD / VNPay / MoMo / ZaloPay / chuyển khoản, miễn phí ship cho đơn từ 1.000.000đ |
| Đơn mua | Các tab Chờ xác nhận, Chờ lấy hàng, Đang giao, Đã giao, Đã hủy; dòng thời gian của đơn; hủy đơn, xác nhận đã nhận hàng, mua lại, **đánh giá sao** |
| Tài khoản | Đăng nhập bằng OTP, sổ địa chỉ, kho voucher, đã thích, thông báo, hotline |
| Kênh người bán | Thống kê đơn và doanh thu; xác nhận đơn và giao cho đơn vị vận chuyển; danh sách sản phẩm và tồn kho |

## Cấu trúc thư mục

```
mobile/
  assets/brand/        logo VHFresh
  src/app/             các màn hình (Expo Router, mỗi file là một trang)
    (tabs)/            Trang chủ, Mall, Danh mục, Thông báo, Tôi
  src/components/      thẻ sản phẩm, nút bấm, bảng chọn phân loại…
  src/data/catalog.ts  dữ liệu mẫu: sản phẩm, shop, voucher
  src/store/           trạng thái app (giỏ hàng, đơn hàng…), lưu trên máy
  src/theme.ts         bảng màu và font lấy từ vhfresh.com.vn
```

## Lưu ý: đây là bản demo chạy trên máy

- **Dữ liệu là dữ liệu mẫu.** Tên, ảnh và giá sản phẩm lấy từ web VHFresh. Lượt bán, đánh giá, 2 shop đối tác "(demo)" và voucher đều là dữ liệu giả để chạy thử giao diện.
- **Chưa có máy chủ.** Giỏ hàng, đơn hàng, địa chỉ chỉ lưu trên điện thoại đang dùng. Người bán và người mua chưa thấy dữ liệu của nhau trên các máy khác.
- **Thanh toán online chưa nối cổng thật.** Chọn VNPay / MoMo / ZaloPay thì bản demo coi như đã thanh toán xong.

## Các bước tiếp theo để kinh doanh thật

1. **Backend (Supabase):** bảng `products`, `shops`, `orders`, `vouchers`, `reviews`, `addresses`; đăng nhập OTP qua SMS; lưu ảnh sản phẩm; chat realtime. Thay `src/data/catalog.ts` và các action trong `src/store/AppStore.tsx` bằng lời gọi API.
2. **Kênh người bán đầy đủ:** đăng ký shop, thêm / sửa sản phẩm, quản lý tồn kho, rút tiền.
3. **Cổng thanh toán:** đăng ký tài khoản merchant VNPay / MoMo / ZaloPay, xử lý thanh toán phía server.
4. **Vận chuyển:** nối API GHN / GHTK / Viettel Post để tính phí và theo dõi đơn.
5. **Thông báo đẩy:** dùng `expo-notifications`.
6. **Phát hành:** dùng `npx eas-cli@latest build` để build Android / iOS trên đám mây (không cần máy Mac), rồi `eas submit` lên CH Play (25 USD một lần) và App Store (99 USD mỗi năm).
