// DỮ LIỆU MẪU (demo). Tên, ảnh và giá gốc của sản phẩm lấy từ vhfresh.com.vn.
// Số lượt bán, đánh giá, các shop đối tác và voucher chỉ để chạy thử giao diện.
// Khi có backend (Supabase), thay file này bằng dữ liệu thật từ API.
import type { Category, Deal, FlashEntry, Product, Question, Review, Shop, Variant, Voucher } from './types';

const IMG = 'https://vhfresh.com.vn/assets/img/';
const LOGO = 'https://vhfresh.com.vn/assets/brand/logo-mark.png';

export const categories: Category[] = [
  { id: 'gia-vi', name: 'Gia vị', icon: 'restaurant-outline' },
  { id: 'duong-mat-ong', name: 'Đường & Mật ong', icon: 'flower-outline' },
  { id: 'dau-thuc-vat', name: 'Dầu ăn', icon: 'water-outline' },
  { id: 'hat-bot', name: 'Hạt & Bột', icon: 'nutrition-outline' },
  { id: 'rong-bien', name: 'Rong biển', icon: 'fish-outline' },
  { id: 'thao-moc', name: 'Thảo mộc', icon: 'leaf-outline' },
  { id: 'cham-soc-toc', name: 'Chăm sóc tóc', icon: 'sparkles-outline' },
  { id: 'qua-tang', name: 'Quà tặng', icon: 'gift-outline' },
];

export const seedShops: Shop[] = [
  {
    id: 'vhfresh',
    name: 'VHFresh Official',
    logo: LOGO,
    isMall: true,
    rating: 4.9,
    followers: 12800,
    responseRate: 98,
    location: 'TP. Hồ Chí Minh',
    joinedYears: 3,
    description: 'Sạch Từ Đất, Lành Từ Tâm. Gia vị thuần chay, dầu ép nguyên chất, đường mía thô, mật ong và thảo mộc Việt.',
  },
  {
    id: 'bep-chay',
    name: 'Bếp Chay An Nhiên (demo)',
    logo: LOGO,
    isMall: false,
    rating: 4.8,
    followers: 3400,
    responseRate: 92,
    location: 'Đà Nẵng',
    joinedYears: 2,
    description: 'Shop đối tác mẫu chuyên gia vị và nguyên liệu nấu chay.',
  },
  {
    id: 'thao-moc-viet',
    name: 'Thảo Mộc Việt (demo)',
    logo: LOGO,
    isMall: false,
    rating: 4.7,
    followers: 2100,
    responseRate: 89,
    location: 'Đắk Lắk',
    joinedYears: 1,
    description: 'Shop đối tác mẫu chuyên thảo mộc, trà và chăm sóc tóc tự nhiên.',
  },
];

const sampleReviews: Review[] = [
  { user: 'n***h', rating: 5, text: 'Hàng đóng gói cẩn thận, giao nhanh. Vị rất tự nhiên, sẽ ủng hộ tiếp.', daysAgo: 2 },
  { user: 't***a', rating: 5, text: 'Chất lượng tốt, đúng mô tả. Shop tư vấn nhiệt tình.', daysAgo: 6 },
  { user: 'm***n', rating: 4, text: 'Sản phẩm ổn, giao hơi lâu một chút nhưng chấp nhận được.', daysAgo: 12 },
];

type Seed = {
  id: string;
  name: string;
  cat: string;
  shop: string;
  imgs: string[];
  variants: [string, number][];
  desc: string;
  tags?: string[];
  sale?: number; // % giảm hiển thị so với giá niêm yết
  flash?: number; // % giảm flash sale
  sold: number;
  rating: number;
  stock?: number;
};

const seeds: Seed[] = [
  { id: 'nuoc-mam-trai-dieu', name: 'Nước mắm chay Trái Điều', cat: 'gia-vi', shop: 'vhfresh', imgs: ['nuoc-mam-trai-dieu/1.webp'], variants: [['Chai 500ml', 110000]], desc: 'Nước mắm chay lên men từ trái điều, vị đậm đà, thuần chay 100%, không chất bảo quản.', tags: ['mall', 'freeship', 'bestseller'], flash: 15, sold: 2350, rating: 4.9 },
  { id: 'duong-mia-tho', name: 'Đường mía thô nguyên chất', cat: 'duong-mat-ong', shop: 'vhfresh', imgs: ['duong-mia-tho/1.webp'], variants: [['Cát thô – Hũ 1kg', 95000], ['Cát thô – Túi 1kg', 85000], ['Hạt – Hũ 500g', 65000], ['Hạt – Túi 1kg', 89000], ['Thỏi – Hộp 1kg', 110000]], desc: 'Đường mía thô giữ nguyên mật mía, không tẩy trắng, ngọt thanh tự nhiên.', tags: ['mall'], sale: 10, sold: 1820, rating: 4.8 },
  { id: 'mat-ong-hoa-nhan', name: 'Mật ong hoa nhãn nguyên chất', cat: 'duong-mat-ong', shop: 'vhfresh', imgs: ['mat-ong-hoa-nhan/1.webp'], variants: [['Chai 500ml', 200000], ['Chai 1 lít', 380000]], desc: 'Mật ong hoa nhãn nguyên chất, thơm dịu, sánh đặc, thu hoạch theo mùa.', tags: ['mall', 'freeship', 'bestseller'], flash: 20, sold: 3120, rating: 4.9 },
  { id: 'dau-dau-phong', name: 'Dầu đậu phộng nguyên chất', cat: 'dau-thuc-vat', shop: 'vhfresh', imgs: ['dau-dau-phong/1.webp'], variants: [['Chai 1 lít', 220000], ['Chai 2 lít', 430000], ['Can 5 lít', 1050000]], desc: 'Dầu đậu phộng ép mộc, thơm béo, giữ trọn dưỡng chất.', tags: ['mall'], sale: 8, sold: 960, rating: 4.8 },
  { id: 'dau-dua', name: 'Tinh dầu dừa nguyên chất ép lạnh', cat: 'dau-thuc-vat', shop: 'vhfresh', imgs: ['dau-dua/1.webp'], variants: [['Chai 100ml', 80000], ['Chai 250ml', 150000], ['Chai 500ml', 260000], ['Chai 1 lít', 480000]], desc: 'Dầu dừa ép lạnh đa năng: nấu ăn, dưỡng da, dưỡng tóc.', tags: ['mall', 'freeship'], flash: 25, sold: 1450, rating: 4.8 },
  { id: 'bot-san-day', name: 'Bột sắn dây nguyên chất', cat: 'hat-bot', shop: 'vhfresh', imgs: ['bot-san-day/1.webp'], variants: [['Hũ 400g', 129000], ['Hũ 600g', 179000], ['Túi 1kg', 269000]], desc: 'Bột sắn dây lọc kỹ, mịn trắng, giải nhiệt mùa hè.', tags: ['mall'], sold: 740, rating: 4.7 },
  { id: 'cao-re-nhau', name: 'Cao rễ nhàu VHFresh', cat: 'thao-moc', shop: 'vhfresh', imgs: ['cao-re-nhau/1.webp'], variants: [['Hũ 220ml', 310000]], desc: 'Cao rễ nhàu cô đặc theo phương pháp truyền thống.', tags: ['mall'], sold: 410, rating: 4.8 },
  { id: 'bot-nem-chay', name: 'Bột nêm VHFresh Thuần Chay', cat: 'gia-vi', shop: 'vhfresh', imgs: ['bot-nem-chay/1.webp'], variants: [['Hũ 200g', 80000], ['Hũ 500g', 175000]], desc: 'Bột nêm từ rau củ, nấm, thuần chay, không bột ngọt.', tags: ['mall', 'bestseller'], flash: 18, sold: 4210, rating: 4.9 },
  { id: 'muoi-bien', name: 'Muối biển thô VHFresh', cat: 'gia-vi', shop: 'vhfresh', imgs: ['muoi-bien/3.webp'], variants: [['Muối sấy hũ 500g', 25000], ['Muối sấy hũ 800g', 35000], ['Muối sấy hũ 1kg', 42000], ['Muối hạt túi 1kg', 30000]], desc: 'Muối biển thô phơi nắng tự nhiên, giàu khoáng chất.', tags: ['mall'], sold: 2980, rating: 4.8 },
  { id: 'duong-ha-thu-o', name: 'Đường mía thô Hà Thủ Ô', cat: 'duong-mat-ong', shop: 'vhfresh', imgs: ['duong-ha-thu-o/1.webp'], variants: [['Túi 500g', 85000], ['Túi 1 Kg', 160000]], desc: 'Đường mía thô kết hợp hà thủ ô.', tags: ['mall', 'new'], sold: 320, rating: 4.7 },
  { id: 'duong-phen', name: 'Đường phèn mật mía', cat: 'duong-mat-ong', shop: 'bep-chay', imgs: ['duong-phen/1.webp'], variants: [['Hũ 600g', 165000], ['Hũ 1kg', 255000]], desc: 'Đường phèn kết tinh từ mật mía, vị ngọt thanh.', tags: ['freeship'], sale: 12, sold: 610, rating: 4.7 },
  { id: 'mat-ong-ca-phe', name: 'Mật ong hoa cà phê nguyên chất', cat: 'duong-mat-ong', shop: 'thao-moc-viet', imgs: ['mat-ong-ca-phe/1.webp'], variants: [['Chai 500ml', 175000], ['Chai 1 lít', 330000]], desc: 'Mật ong hoa cà phê Tây Nguyên, hương thơm đặc trưng.', tags: ['freeship'], flash: 22, sold: 880, rating: 4.8 },
  { id: 'dau-me', name: 'Dầu mè đen nguyên chất', cat: 'dau-thuc-vat', shop: 'bep-chay', imgs: ['dau-me/1.webp'], variants: [['Chai 250ml', 160000], ['Chai 500ml', 295000]], desc: 'Dầu mè đen ép mộc, thơm đậm, dùng trộn salad và nấu chay.', sold: 530, rating: 4.8 },
  { id: 'hat-me-den', name: 'Hạt mè đen VHFresh', cat: 'hat-bot', shop: 'vhfresh', imgs: ['hat-me-den/1.webp'], variants: [['Gói 250g', 69000], ['Gói 500g', 125000]], desc: 'Hạt mè đen chọn lọc, sạch sạn.', tags: ['mall'], sold: 1120, rating: 4.8 },
  { id: 'sua-nuba', name: 'Sữa hạt NUBA – Cân bằng dinh dưỡng', cat: 'hat-bot', shop: 'vhfresh', imgs: ['sua-nuba/1.webp'], variants: [['Hộp 20 gói x 30g', 370000]], desc: 'Sữa hạt dinh dưỡng tiện lợi, mỗi gói 30g.', tags: ['mall', 'new'], sale: 5, sold: 290, rating: 4.7 },
  { id: 'rong-cau', name: 'Rong câu VHFresh', cat: 'rong-bien', shop: 'vhfresh', imgs: ['rong-cau/1.webp'], variants: [['Túi 100g', 75000]], desc: 'Rong câu sạch, giòn, dùng làm gỏi và chè.', tags: ['mall'], sold: 450, rating: 4.7 },
  { id: 'rau-cau-chan-vit', name: 'Rau câu chân vịt VHFresh', cat: 'rong-bien', shop: 'bep-chay', imgs: ['rau-cau-chan-vit/1.webp'], variants: [['Túi 100g', 60000]], desc: 'Rau câu chân vịt nấu chè, làm thạch.', sold: 380, rating: 4.6 },
  { id: 'rong-bien', name: 'Rong biển xanh VHFresh', cat: 'rong-bien', shop: 'vhfresh', imgs: ['rong-bien/1.webp'], variants: [['Túi 100g', 80000]], desc: 'Rong biển xanh tự nhiên, giàu i-ốt.', tags: ['mall'], sold: 510, rating: 4.7 },
  { id: 'nuoc-cot-nhau', name: 'Nước cốt nhàu nguyên chất', cat: 'thao-moc', shop: 'thao-moc-viet', imgs: ['nuoc-cot-nhau/1.webp'], variants: [['Chai 500ml', 150000], ['Chai 1 lít', 280000]], desc: 'Nước cốt nhàu lên men tự nhiên.', sale: 10, sold: 670, rating: 4.7 },
  { id: 'tra-la-oi', name: 'Trà lá ổi Tây Nguyên', cat: 'thao-moc', shop: 'thao-moc-viet', imgs: ['tra-la-oi/1.webp'], variants: [['Túi 15 túi lọc (45g)', 70000], ['Túi 30 túi lọc (90g)', 130000]], desc: 'Trà lá ổi túi lọc tiện lợi.', tags: ['freeship'], flash: 30, sold: 1340, rating: 4.8 },
  { id: 'dau-goi-bo-ket', name: 'Dầu gội bồ kết VHFresh', cat: 'cham-soc-toc', shop: 'vhfresh', imgs: ['dau-goi-bo-ket/1.webp'], variants: [['Chai 500ml', 180000]], desc: 'Dầu gội bồ kết thảo mộc, giảm gãy rụng.', tags: ['mall'], sold: 1560, rating: 4.8, stock: 0 },
  { id: 'u-xa-bo-ket', name: 'Dầu xả – Ủ tóc bồ kết VHFresh', cat: 'cham-soc-toc', shop: 'vhfresh', imgs: ['u-xa-bo-ket/3.webp'], variants: [['Hũ 250ml', 180000]], desc: 'Dầu xả ủ tóc bồ kết, mềm mượt tự nhiên.', tags: ['mall'], sold: 820, rating: 4.7, stock: 0 },
  { id: 'dau-goi-buoi', name: 'Dầu gội bưởi VHFresh', cat: 'cham-soc-toc', shop: 'thao-moc-viet', imgs: ['dau-goi-buoi/1.webp'], variants: [['Chai 500ml', 180000]], desc: 'Dầu gội tinh dầu vỏ bưởi, kích thích mọc tóc.', tags: ['freeship', 'bestseller'], sale: 15, sold: 2240, rating: 4.8 },
  { id: 'dau-xa-buoi', name: 'Dầu xả bưởi VHFresh', cat: 'cham-soc-toc', shop: 'thao-moc-viet', imgs: ['dau-xa-buoi/1.webp'], variants: [['Chai 500ml', 180000]], desc: 'Dầu xả bưởi giúp tóc suôn mượt.', sale: 15, sold: 1190, rating: 4.7 },
];

const shopLocation = (id: string) => seedShops.find((s) => s.id === id)?.location ?? 'Việt Nam';
const round = (n: number) => Math.round(n / 1000) * 1000;

export const seedProducts: Product[] = seeds.map((s) => {
  const variants: Variant[] = s.variants.map(([name, listPrice], i) => {
    const price = s.sale ? round(listPrice * (1 - s.sale / 100)) : listPrice;
    return {
      id: `v${i + 1}`,
      name,
      price,
      originalPrice: s.sale ? listPrice : undefined,
      stock: s.stock ?? 50 + ((i * 37 + s.sold) % 150),
    };
  });
  const base = variants[0].originalPrice ?? variants[0].price;
  return {
    id: s.id,
    name: s.name,
    categoryId: s.cat,
    shopId: s.shop,
    images: s.imgs.map((p) => IMG + p),
    description: s.desc,
    variants,
    rating: s.rating,
    ratingCount: Math.round(s.sold * 0.32),
    sold: s.sold,
    tags: s.tags,
    flashSale: s.flash ? { price: round(base * (1 - s.flash / 100)), total: 100, stockLeft: 15 + (s.sold % 60) } : undefined,
    reviews: sampleReviews.map((r) => ({ ...r, variant: variants[0].name })),
    location: shopLocation(s.shop),
  };
});

export const seedVouchers: Voucher[] = [
  { id: 'fs50', code: 'FREESHIP50', title: 'Miễn phí vận chuyển', type: 'freeship', value: 50000, minOrder: 150000, expiresInDays: 7 },
  { id: 'new30', code: 'BANMOI30K', title: 'Giảm 30k cho đơn đầu tiên', type: 'amount', value: 30000, minOrder: 199000, expiresInDays: 30 },
  { id: 'all10', code: 'SACH10', title: 'Giảm 10% tối đa 50k', type: 'percent', value: 10, maxDiscount: 50000, minOrder: 300000, expiresInDays: 5 },
  { id: 'vh20', code: 'VHFRESH20K', title: 'Giảm 20k đơn từ 250k', type: 'amount', value: 20000, minOrder: 250000, shopId: 'vhfresh', expiresInDays: 10 },
  { id: 'vh8', code: 'VHMALL8', title: 'Giảm 8% tối đa 40k', type: 'percent', value: 8, maxDiscount: 40000, minOrder: 400000, shopId: 'vhfresh', expiresInDays: 14 },
  { id: 'bc15', code: 'ANNHIEN15K', title: 'Giảm 15k đơn từ 150k', type: 'amount', value: 15000, minOrder: 150000, shopId: 'bep-chay', expiresInDays: 6 },
  { id: 'tm10', code: 'THAOMOC10', title: 'Giảm 10% tối đa 30k', type: 'percent', value: 10, maxDiscount: 30000, minOrder: 200000, shopId: 'thao-moc-viet', expiresInDays: 9 },
];

export const banners = [
  { id: 'b1', title: 'Sạch Từ Đất,', accent: 'Lành Từ Tâm', subtitle: 'Gia vị thuần chay, dầu ép nguyên chất', image: IMG + 'nuoc-mam-trai-dieu/1.webp', bg: '#dcecd3' },
  { id: 'b2', title: 'Mật ong nguyên chất', accent: 'Giảm đến 20%', subtitle: 'Hoa nhãn & hoa cà phê', image: IMG + 'mat-ong-hoa-nhan/1.webp', bg: '#fdf3e0' },
  { id: 'b3', title: 'Freeship toàn quốc', accent: 'Đơn từ 150k', subtitle: 'Nhập mã FREESHIP50', image: IMG + 'dau-dua/1.webp', bg: '#eef6ea' },
];

export const seedDeals: Deal[] = [
  { id: 'd-vh2', shopId: 'vhfresh', minQty: 2, percent: 5 },
  { id: 'd-vh4', shopId: 'vhfresh', minQty: 4, percent: 10 },
  { id: 'd-bc3', shopId: 'bep-chay', minQty: 3, percent: 10 },
];

/** Hỏi đáp mẫu cho vài sản phẩm. */
export const seedQuestions: Record<string, Question[]> = {
  'mat-ong-hoa-nhan': [
    { id: 'q1', user: 'h***a', text: 'Mật ong có bị kết tinh không shop?', at: Date.UTC(2026, 10, 2), answer: 'Dạ mật ong nguyên chất có thể kết tinh khi trời lạnh, đó là hiện tượng tự nhiên. Bạn ngâm lọ vào nước ấm là tan ạ.', answerAt: Date.UTC(2026, 10, 2) },
    { id: 'q2', user: 't***n', text: 'Trẻ 1 tuổi dùng được không?', at: Date.UTC(2026, 10, 10), answer: 'Dạ không nên cho trẻ dưới 1 tuổi dùng mật ong ạ.', answerAt: Date.UTC(2026, 10, 10) },
  ],
  'nuoc-mam-trai-dieu': [
    { id: 'q3', user: 'l***y', text: 'Người ăn chay trường dùng được không ạ?', at: Date.UTC(2026, 10, 20), answer: 'Dạ được ạ, sản phẩm thuần chay 100%, không có thành phần động vật.', answerAt: Date.UTC(2026, 10, 20) },
  ],
};

/** Ưu đãi combo tốt nhất cho số lượng mua ở một shop. */
export function bestDeal(deals: Deal[], shopId: string, qty: number): Deal | undefined {
  return deals.filter((d) => d.shopId === shopId && qty >= d.minQty).sort((a, b) => b.percent - a.percent)[0];
}
export const getVariant = (p: Product, variantId: string) => p.variants.find((v) => v.id === variantId) ?? p.variants[0];
/** Giá niêm yết (chưa giảm) của một phân loại. */
export const listPrice = (v: Variant) => v.originalPrice ?? v.price;

/** Giá bán thực tế: áp dụng flash sale (nếu có) theo cùng tỉ lệ cho mọi phân loại. */
export function unitPrice(p: Product, v: Variant): number {
  if (!p.flashSale) return v.price;
  // Nhân trước, chia sau để làm tròn giống hệt máy chủ (private.unit_price)
  return Math.min(v.price, round((listPrice(v) * p.flashSale.price) / listPrice(p.variants[0])));
}

export const minPrice = (p: Product) => Math.min(...p.variants.map((v) => unitPrice(p, v)));
export const minOriginal = (p: Product) => {
  const v = p.variants.reduce((a, b) => (unitPrice(p, b) < unitPrice(p, a) ? b : a));
  const lp = listPrice(v);
  return lp > unitPrice(p, v) ? lp : undefined;
};
export const totalStock = (p: Product) => p.variants.reduce((a, v) => a + v.stock, 0);

export function voucherDiscount(v: Voucher, subtotal: number, shippingFee: number): number {
  if (subtotal < v.minOrder) return 0;
  if (v.type === 'freeship') return Math.min(v.value, shippingFee);
  if (v.type === 'amount') return Math.min(v.value, subtotal);
  return Math.min(Math.round((subtotal * v.value) / 100), v.maxDiscount ?? Infinity);
}

export const shippingMethods = [
  { id: 'fast', name: 'Nhanh', eta: 'Nhận hàng sau 2-4 ngày', fee: 25000 },
  { id: 'express', name: 'Hỏa tốc', eta: 'Nhận hàng trong 24h (nội thành)', fee: 45000 },
  { id: 'saving', name: 'Tiết kiệm', eta: 'Nhận hàng sau 4-6 ngày', fee: 15000 },
];

export const FREESHIP_THRESHOLD = 1000000; // giống web: miễn phí giao hàng cho đơn từ 1.000.000đ

/** Giá Flash Sale cho mức giảm `percent`, tính trên giá niêm yết của phân loại đầu tiên (unitPrice áp cùng tỉ lệ cho mọi phân loại). */
export function flashPriceFor(p: Product, percent: number): number {
  return round(listPrice(p.variants[0]) * (1 - percent / 100));
}

/**
 * Sản phẩm sàn tự chọn cho mỗi khung giờ Flash Sale (dữ liệu mẫu): chọn cố định theo khóa khung giờ
 * để khung sắp tới luôn có hàng, và khi tới giờ thì giá được áp dụng thật.
 */
export function platformFlashPicks(slot: string): FlashEntry[] {
  let h = 0;
  for (const c of slot) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  const pool = seedProducts.filter((p) => !p.flashSale);
  const out: FlashEntry[] = [];
  for (let i = 0; i < 4 && pool.length; i++) {
    const p = pool[(h + i * 7) % pool.length];
    if (out.some((e) => e.productId === p.id)) continue;
    const percent = 15 + ((h >>> (i * 3)) % 4) * 5; // 15–30%
    out.push({ id: `auto-${slot}-${p.id}`, productId: p.id, slot, price: flashPriceFor(p, percent), total: 50, sold: (h >>> i) % 30 });
  }
  return out;
}
