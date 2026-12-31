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
| Trang chủ | **Màn hình giới thiệu lần đầu mở app**, banner tự chạy, lối tắt, danh mục, voucher, **Flash Sale theo khung giờ (0h, 9h, 12h, 20h) với nút "Nhắc tôi"**, shop nổi bật, "Dành cho bạn" gợi ý theo sản phẩm đã xem / đã thích / shop theo dõi, bán chạy, hàng mới |
| Tìm kiếm | **Quét mã QR sản phẩm / shop**, **tìm bằng giọng nói** (trong Expo Go dùng nút micro của bàn phím), Tìm không dấu ("mat ong" ra "mật ong"), lịch sử tìm, gợi ý, sắp xếp (liên quan, mới, bán chạy, giá), **bộ lọc: khoảng giá, số sao, Mall, Freeship, còn hàng, nơi bán** |
| Sản phẩm | Ảnh + video, giá gốc / giá giảm / giá flash sale, phân loại, tồn kho thật, combo mua nhiều, **mua định kỳ (giảm thêm 5%)**, **báo giảm giá / có hàng lại**, đánh giá có ảnh và phản hồi của shop, hỏi đáp, chia sẻ, báo cáo vi phạm, sản phẩm tương tự |
| Shop | Trang shop có **ảnh bìa, banner, nhóm sản phẩm nổi bật**, **điểm shop (giao hàng, đóng gói, phục vụ)**, **mã QR**, theo dõi, voucher riêng của shop, danh mục trong shop, chat với shop |
| Tin nhắn | **Hộp thư** gom các shop, số tin chưa đọc, gửi **thẻ sản phẩm / thẻ đơn hàng / ảnh**, câu hỏi nhanh, shop **tự trả lời** theo nội dung (demo), **chặn hội thoại**, người bán trả lời ngược lại từ Kênh người bán |
| Giỏ hàng | **Gộp theo shop**, chọn từng món / cả shop / tất cả, đổi số lượng, xóa, hiển thị số tiền tiết kiệm |
| Thanh toán | Địa chỉ nhận hàng, tách đơn theo từng shop, **phí ship theo vùng (nội tỉnh / nội miền / liên miền; hỏa tốc chỉ nội tỉnh)**, combo mua nhiều, tự áp voucher shop, voucher sàn, dùng Xu (tối đa 50% đơn), kiểm tra tồn kho, lời nhắn, **yêu cầu hóa đơn VAT**, COD / Ví VHFresh Pay / VNPay / MoMo / ZaloPay / **chuyển khoản bằng mã VietQR**, freeship cho đơn từ 1.000.000đ |
| Đơn mua | Các tab Chờ xác nhận → Đã giao, Trả hàng, Đã hủy; **hủy đơn có chọn lý do** (người mua hoặc người bán); **theo dõi vận chuyển** (hãng, mã vận đơn, hành trình); mua lại; đánh giá sao kèm ảnh, **chấm điểm shop**; trả hàng/hoàn tiền trong 7 ngày; **tiền hoàn tự về ví, rút về ngân hàng** |
| Tài khoản | Đăng nhập OTP, sửa hồ sơ, Ví VHFresh Pay, **sổ địa chỉ chọn theo 34 tỉnh/thành mới**, kho voucher, VHFresh Xu + điểm danh 7 ngày + **vòng quay may mắn**, **giao diện sáng / tối / theo máy**, **mời bạn bè nhận Xu**, **gói mua định kỳ**, **theo dõi giá**, đã thích, đã xem gần đây, shop đang theo dõi + bảng tin, thông báo, hotline, điều khoản, chính sách bảo mật, **xóa tài khoản** |
| Kênh người bán | Đăng ký mở shop (**chờ sàn duyệt**) hoặc thử shop mẫu; xác nhận / giao / hủy đơn có lý do; **in phiếu giao hàng**; duyệt hoặc từ chối trả hàng; thêm / sửa / ẩn sản phẩm (ảnh, video, phân loại, giá, kho; **sản phẩm mới chờ duyệt**); tạo voucher, combo mua nhiều, **đăng ký Flash Sale**; **trang trí shop**; trả lời tin nhắn, hỏi đáp, đánh giá; thống kê 7 ngày có biểu đồ, **xuất báo cáo CSV**; **số dư shop, đối soát, rút tiền** |
| Quản trị sàn (demo) | Tổng quan GMV, phí sàn ước tính, shop bán chạy; duyệt shop mới và sản phẩm mới; xử lý báo cáo vi phạm (bỏ qua, gỡ sản phẩm, gỡ đánh giá, khóa shop); **xác nhận chuyển khoản, trả tiền rút, voucher toàn sàn, cài đặt phí và ưu đãi**. Khi nối máy chủ, chỉ tài khoản quản trị vào được |

## Cấu trúc thư mục

```
mobile/
  assets/brand/        logo VHFresh
  src/app/             các màn hình (Expo Router, mỗi file là một trang)
    (tabs)/            Trang chủ, Mall, Danh mục, Thông báo, Tôi
  src/components/      thẻ sản phẩm, nút bấm, bảng chọn phân loại…
  src/data/catalog.ts  dữ liệu mẫu: sản phẩm, shop, voucher
  src/store/           trạng thái app (giỏ hàng, đơn hàng…)
  src/backend/         kết nối Supabase
  supabase/            bảng, hàm máy chủ, dữ liệu ban đầu và kiểm thử
  src/theme.ts         bảng màu và font lấy từ vhfresh.com.vn
```

## Hai chế độ chạy

- **Dữ liệu mẫu (mặc định):** không cần cài gì. Tên, ảnh, giá lấy từ web VHFresh; lượt bán, đánh giá, 2 shop "(demo)" là giả. Mọi thứ lưu trên máy đang dùng, thanh toán VNPay / MoMo / ZaloPay coi như đã trả xong, mã QR chuyển khoản là mã giả.
- **Máy chủ Supabase:** khai báo hai biến trong `.env.local`. Nhiều người dùng chung dữ liệu thật, đơn và tin nhắn đồng bộ giữa người mua, người bán, quản trị. Xem **[HUONG-DAN-BACKEND.md](HUONG-DAN-BACKEND.md)**.

## Các bước tiếp theo để kinh doanh thật

1. **Tạo dự án Supabase** và nhà cung cấp SMS theo hướng dẫn trên.
2. **Cổng thanh toán** (tùy chọn, để khỏi đối chiếu chuyển khoản bằng tay): đăng ký tài khoản merchant VNPay / MoMo / ZaloPay, xử lý thanh toán phía máy chủ.
3. **Vận chuyển:** nối API GHN / GHTK / Viettel Post để tính phí và theo dõi đơn.
4. **Thông báo đẩy:** code đã có, cần dự án EAS và Firebase (xem hướng dẫn backend, mục 8).
5. **Pháp lý:** duyệt điều khoản, chính sách bảo mật; làm thủ tục sàn thương mại điện tử với Bộ Công Thương.
6. **Phát hành:** dùng `npx eas-cli@latest build` để build Android / iOS trên đám mây (không cần máy Mac), rồi `eas submit` lên CH Play (25 USD một lần) và App Store (99 USD mỗi năm).
