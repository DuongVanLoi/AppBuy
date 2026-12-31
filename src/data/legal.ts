import type { Settings } from './types';

// BẢN NHÁP: mô tả đúng cách app đang hoạt động, nhưng cần người phụ trách pháp lý của VHFresh đọc và bổ sung
// (tên pháp nhân, mã số thuế, địa chỉ, số đăng ký sàn với Bộ Công Thương) trước khi phát hành.
export const LEGAL_DRAFT = true;

export type LegalDoc = { title: string; sections: [string, string][] };

const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`;

export const terms = (s: Settings): LegalDoc => ({
  title: 'Điều khoản sử dụng',
  sections: [
    ['1. Về VHFresh', 'VHFresh là sàn thương mại điện tử nơi nhiều shop bán hàng cho người mua. Mỗi sản phẩm ghi rõ shop bán. Shop chịu trách nhiệm về chất lượng, nguồn gốc và mô tả hàng hóa của mình.'],
    ['2. Tài khoản', 'Bạn đăng nhập bằng số điện thoại và mã OTP. Không đưa mã OTP cho bất kỳ ai, kể cả người tự xưng là nhân viên VHFresh. Mỗi người chỉ nên dùng một tài khoản; việc lập nhiều tài khoản để lấy ưu đãi có thể bị khóa.'],
    ['3. Đặt hàng và giá', 'Giá, phí vận chuyển và khuyến mãi được chốt tại lúc bấm Đặt hàng. Người mua hủy được đơn khi shop chưa giao cho đơn vị vận chuyển. Shop có thể hủy đơn khi hết hàng và phải nêu lý do.'],
    ['4. Thanh toán', `Bạn có thể trả khi nhận hàng (COD), bằng số dư Ví VHFresh Pay, hoặc chuyển khoản khi VHFresh có mở phương thức này. Đơn chuyển khoản tự hủy nếu chưa nhận được tiền sau ${s.bankExpireHours} giờ. Tiền về sau khi đơn đã hủy, hoặc chuyển thừa, được cộng vào ví.`],
    ['5. Trả hàng, hoàn tiền', `Bạn có ${s.returnDays} ngày kể từ khi nhận hàng để yêu cầu trả hàng. Đơn đã trả trước được hoàn vào ví; đơn COD do shop hoàn trực tiếp cho bạn. Số dư ví rút được về tài khoản ngân hàng, tối thiểu ${vnd(s.payoutMin)} mỗi lần.`],
    ['6. Xu và voucher', 'VHFresh Xu dùng để giảm giá khi thanh toán, không đổi được thành tiền mặt và mất khi xóa tài khoản. Mỗi voucher có điều kiện và hạn dùng riêng.'],
    ['7. Dành cho người bán', `Shop và sản phẩm mới phải được duyệt. VHFresh thu phí ${s.commissionPercent}% trên tiền hàng của đơn giao thành công và đối soát sau khi hết hạn trả hàng. Không được bán hàng giả, hàng cấm, hàng không rõ nguồn gốc.`],
    ['8. Nội dung và hành vi bị cấm', 'Không đăng nội dung lừa đảo, xúc phạm, khiêu dâm, hoặc vi phạm pháp luật trong sản phẩm, đánh giá, câu hỏi và tin nhắn. Bạn có thể báo cáo sản phẩm, shop, đánh giá và chặn hội thoại ngay trong app. VHFresh có thể gỡ nội dung hoặc khóa shop, tài khoản vi phạm.'],
    ['9. Liên hệ và khiếu nại', 'Hotline 0936 658 231 hoặc website vhfresh.com.vn.'],
  ],
});

export const privacy = (): LegalDoc => ({
  title: 'Chính sách bảo mật',
  sections: [
    ['1. Dữ liệu VHFresh lưu', 'Số điện thoại, tên và thông tin hồ sơ bạn nhập; địa chỉ nhận hàng; đơn hàng; tin nhắn với shop; đánh giá, câu hỏi, báo cáo; ảnh và video bạn tải lên; thông tin hóa đơn VAT và tài khoản ngân hàng nhận tiền rút nếu bạn cung cấp. VHFresh không lưu số thẻ hay mật khẩu ngân hàng.'],
    ['2. Dùng để làm gì', 'Để giao hàng, thanh toán, hoàn tiền, hỗ trợ và gửi thông báo về đơn hàng, tin nhắn. Lịch sử tìm kiếm, sản phẩm đã xem và giỏ hàng chỉ nằm trên máy của bạn.'],
    ['3. Ai nhìn thấy', 'Shop bán hàng thấy tên, số điện thoại, địa chỉ nhận hàng, ghi chú và thông tin hóa đơn của đơn đặt tại shop đó để giao hàng. Tên của bạn được che bớt trong đánh giá và câu hỏi. Quản trị viên VHFresh thấy thông tin cần cho việc đối chiếu thanh toán, rút tiền và xử lý khiếu nại.'],
    ['4. Bên cung cấp dịch vụ', 'Dữ liệu được lưu trên hạ tầng Supabase. Mã OTP được gửi qua nhà cung cấp tin nhắn SMS. Thông báo đẩy đi qua dịch vụ của Expo, Google và Apple. VHFresh không bán dữ liệu của bạn.'],
    ['5. Quyền truy cập trên máy', 'Camera để quét mã QR, thư viện ảnh để gửi ảnh, thông báo để báo tình trạng đơn. App chỉ xin khi bạn dùng tới tính năng đó và bạn có thể từ chối.'],
    ['6. Xóa dữ liệu', 'Vào Tôi › Xóa tài khoản. Hồ sơ, địa chỉ, tin nhắn, ảnh và thông báo bị xóa ngay. Đơn hàng cũ được giữ cho sổ sách kế toán nhưng bỏ tên, số điện thoại và địa chỉ chi tiết. VHFresh giữ lại một mã băm của số điện thoại để ngăn việc đăng ký lại nhằm nhận ưu đãi khách mới.'],
    ['7. Liên hệ', 'Hotline 0936 658 231 hoặc website vhfresh.com.vn.'],
  ],
});
