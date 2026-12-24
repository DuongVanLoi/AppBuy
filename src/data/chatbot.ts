// Trả lời tự động của shop trong bản demo (dữ liệu mẫu).
// Khi có backend: tin nhắn đi qua server (Supabase Realtime) và người bán trả lời thật.
import { getShop } from './catalog';

const RULES: { keys: string[]; reply: (shopName: string) => string }[] = [
  {
    keys: ['con hang', 'het hang', 'con khong', 'ton kho'],
    reply: () => 'Dạ sản phẩm bên em hiện vẫn còn hàng ạ. Bạn đặt ngay để được giao sớm nhất nhé!',
  },
  {
    keys: ['ship', 'giao', 'bao lau', 'van chuyen', 'nhan hang'],
    reply: () =>
      'Dạ đơn nội thành TP.HCM nhận trong 1-2 ngày, các tỉnh khác 2-4 ngày ạ. Đơn từ 1.000.000đ được miễn phí vận chuyển.',
  },
  {
    keys: ['gia', 'giam', 'khuyen mai', 'voucher', 'ma', 'sale'],
    reply: () => 'Dạ shop đang có voucher giảm giá, bạn bấm "Lưu" voucher ở trang shop rồi áp dụng khi thanh toán nhé. Flash Sale đổi mỗi 3 tiếng ạ!',
  },
  {
    keys: ['doi', 'tra', 'hoan', 'loi', 'hong', 'vo'],
    reply: () => 'Dạ bên em hỗ trợ đổi trả trong 7 ngày nếu sản phẩm lỗi hoặc giao sai. Bạn vào Đơn mua → chọn đơn → "Trả hàng/Hoàn tiền" và gửi ảnh giúp em nhé.',
  },
  {
    keys: ['han su dung', 'hsd', 'bao quan', 'het han'],
    reply: () => 'Dạ sản phẩm có hạn sử dụng 12-24 tháng tùy loại, bảo quản nơi khô ráo thoáng mát, tránh ánh nắng trực tiếp ạ.',
  },
  {
    keys: ['chay', 'an chay', 'thuan chay'],
    reply: () => 'Dạ các sản phẩm gia vị của VHFresh đều thuần chay 100%, không chất bảo quản, phù hợp người ăn chay ạ 🌱',
  },
  {
    keys: ['kiem tra', 'xem hang', 'dong kiem'],
    reply: () => 'Dạ bạn được kiểm tra hàng trước khi thanh toán (với đơn COD) ạ.',
  },
  {
    keys: ['cam on', 'thanks', 'ok', 'oke'],
    reply: (name) => `Dạ ${name} cảm ơn bạn đã ủng hộ ạ! Chúc bạn một ngày vui vẻ 💚`,
  },
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

export function autoReply(shopId: string, text: string, context?: { productId?: string; orderId?: string; image?: string }): string {
  const shopName = getShop(shopId)?.name.replace(' (demo)', '') ?? 'Shop';
  if (context?.image) return 'Dạ shop đã nhận được ảnh, bạn chờ shop kiểm tra một chút nhé ạ.';
  if (context?.orderId) return `Dạ shop đã nhận được thông tin đơn ${context.orderId}. Bạn cần hỗ trợ gì về đơn này ạ?`;
  if (context?.productId) return 'Dạ sản phẩm này bên em vẫn còn hàng ạ. Bạn cần tư vấn thêm về phân loại hay cách dùng không ạ?';
  const t = norm(text);
  const rule = RULES.find((r) => r.keys.some((k) => t.includes(k)));
  if (rule) return rule.reply(shopName);
  return `Dạ ${shopName} đã nhận được tin nhắn. Nhân viên sẽ phản hồi bạn trong ít phút ạ. Hotline hỗ trợ: 0936 658 231.`;
}

export const QUICK_QUESTIONS = [
  'Sản phẩm còn hàng không shop?',
  'Bao lâu thì nhận được hàng?',
  'Shop có mã giảm giá không?',
  'Chính sách đổi trả thế nào ạ?',
  'Sản phẩm có thuần chay không?',
];

export const SELLER_QUICK_REPLIES = [
  'Dạ shop chào bạn, bạn cần tư vấn gì ạ?',
  'Dạ sản phẩm vẫn còn hàng ạ.',
  'Dạ đơn của bạn đã được gửi đi, bạn chú ý điện thoại nhé.',
  'Cảm ơn bạn đã ủng hộ shop ạ 💚',
];
