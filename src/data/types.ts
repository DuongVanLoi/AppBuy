export type Variant = { id: string; name: string; price: number; originalPrice?: number; stock: number };

export type Review = {
  id?: string; // mã trên máy chủ
  user: string;
  rating: number;
  text: string;
  variant?: string;
  daysAgo: number;
  at?: number; // đánh giá do người dùng viết
  images?: string[];
  sellerReply?: string;
};

export type Product = {
  id: string;
  name: string;
  categoryId: string;
  shopId: string;
  images: string[];
  description: string;
  variants: Variant[];
  rating: number;
  ratingCount: number;
  sold: number;
  tags?: string[]; // 'mall' | 'freeship' | 'bestseller' | 'new'
  flashSale?: { price: number; stockLeft: number; total: number };
  reviews: Review[];
  location: string;
  hidden?: boolean; // người bán ẩn sản phẩm
  video?: string; // video giới thiệu sản phẩm
  /** Sản phẩm người bán thêm mới phải được sàn duyệt; sản phẩm có sẵn coi như đã duyệt. */
  review?: 'pending' | 'approved' | 'rejected';
  banned?: boolean; // bị sàn gỡ do vi phạm
  createdAt?: number; // sản phẩm do người bán thêm
};

export type Shop = {
  id: string;
  name: string;
  logo: string;
  isMall: boolean;
  rating: number;
  followers: number;
  responseRate: number;
  location: string;
  joinedYears: number;
  description: string;
  ownerId?: string; // shop do người dùng tự đăng ký
  managed?: boolean; // người đang đăng nhập quản lý shop này (máy chủ trả về)
  createdAt?: number;
  /** Trạng thái duyệt của shop mới; shop có sẵn coi như đang hoạt động. */
  status?: 'pending' | 'active' | 'rejected' | 'suspended';
  /** Trang trí trang shop */
  cover?: string;
  banners?: string[];
  featured?: string[]; // id sản phẩm nổi bật
  featuredTitle?: string;
};

/** Đánh giá shop sau khi nhận hàng: 3 tiêu chí, 1–5 sao. */
export type ShopRating = { orderId: string; user: string; shipping: number; packing: number; service: number; at: number };

/** Thông tin xuất hóa đơn VAT (hóa đơn điện tử). */
export type Invoice = { company: string; taxCode: string; address: string; email: string };

/** Sản phẩm người bán đăng ký vào một khung giờ Flash Sale. */
export type FlashEntry = { id: string; productId: string; slot: string; price: number; total: number; sold: number };

/** Đơn mua định kỳ: tự tạo đơn mới sau mỗi `everyDays` ngày. */
export type Subscription = {
  id: string;
  productId: string;
  variantId: string;
  qty: number;
  everyDays: 7 | 14 | 30;
  nextAt: number;
  active: boolean;
  createdAt: number;
  orders: string[];
};

export type PriceWatch = { productId: string; price: number; inStock: boolean; at: number };

/** Combo "Mua nhiều giảm giá" của shop, áp dụng cho mọi sản phẩm của shop. */
export type Deal = { id: string; shopId: string; minQty: number; percent: number };

export type Question = { id: string; user: string; text: string; at: number; answer?: string; answerAt?: number };

export type Report = {
  id: string;
  target: 'product' | 'shop' | 'review';
  targetId: string;
  reason: string;
  note?: string;
  at: number;
  status?: 'open' | 'dismissed' | 'actioned';
};

export type WalletEntry = { id: string; amount: number; reason: string; at: number; orderId?: string };

export type Category = { id: string; name: string; icon: string };

export type Voucher = {
  id: string;
  code: string;
  title: string;
  type: 'percent' | 'amount' | 'freeship';
  value: number; // % hoặc số tiền
  maxDiscount?: number;
  minOrder: number;
  shopId?: string; // không có = voucher toàn sàn
  expiresInDays: number;
  createdAt?: number; // voucher do người bán tạo
};

export type CartItem = {
  key: string; // productId:variantId
  productId: string;
  variantId: string;
  qty: number;
  selected: boolean;
};

export type Address = {
  id: string;
  name: string;
  phone: string;
  detail: string;
  ward: string;
  district: string;
  province: string;
  isDefault: boolean;
};

export type OrderStatus = 'pending' | 'packing' | 'shipping' | 'delivered' | 'cancelled' | 'returned';

export type ReturnRequest = {
  reason: string;
  note?: string;
  status: 'requested' | 'approved' | 'rejected';
  at: number;
  refund: number;
};

export type OrderItem = {
  productId: string;
  variantId: string;
  name: string;
  variantName: string;
  image: string;
  price: number;
  qty: number;
};

export type Order = {
  id: string;
  buyerId?: string;
  shopId: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  discount: number;
  total: number;
  status: OrderStatus;
  payment: PaymentMethod;
  shippingMethod: string;
  address: Address;
  note?: string;
  createdAt: number;
  timeline: { status: OrderStatus; at: number }[];
  reviewed?: boolean;
  coinsUsed?: number;
  dealDiscount?: number; // giảm từ combo mua nhiều
  returnRequest?: ReturnRequest;
  cancel?: { by: 'buyer' | 'seller' | 'system'; reason: string };
  tracking?: { carrier: string; code: string };
  refundedToWallet?: number;
  subscriptionId?: string; // đơn tạo tự động từ mua định kỳ
  invoice?: Invoice; // yêu cầu xuất hóa đơn VAT
  shopRated?: boolean;
  payCode?: string; // nội dung chuyển khoản, chung cho các đơn cùng lần đặt
  paidAt?: number; // đã trả trước (ví, chuyển khoản); COD luôn trống
  platformDiscount?: number; // phần giảm do sàn chịu (chỉ có ở dữ liệu mẫu)
  settledAt?: number; // đã đối soát với shop (chỉ có ở dữ liệu mẫu)
};

export type BankAccount = { bin: string; name: string; account: string; holder: string };

/** Cài đặt chung của sàn (bảng app_settings trên máy chủ). */
export type Settings = {
  freeshipThreshold: number;
  maxCoinPercent: number;
  orderCoinPercent: number;
  checkinRewards: number[];
  referralReward: number;
  subscriptionDiscount: number;
  commissionPercent: number;
  returnDays: number;
  payoutMin: number;
  bankExpireHours: number;
  spinEnabled: boolean;
  bank: BankAccount | null; // null: chưa nhận chuyển khoản
};

export type ShopEntry = { id: string; amount: number; reason: string; at: number; orderId?: string };
/** Tiền của một shop: `balance` rút được, `pending` chờ hết hạn trả hàng. */
export type ShopFinance = { balance: number; pending: number; entries: ShopEntry[] };
export type PayoutRequest = { id: string; shopId?: string; amount: number; bank: BankAccount; status: 'pending' | 'paid' | 'rejected'; note?: string; at: number; name: string };
export type PendingPayment = { code: string; due: number; at: number; name: string };

export type PaymentMethod = 'cod' | 'wallet' | 'vnpay' | 'momo' | 'zalopay' | 'bank';

export type Notification = {
  id: string;
  kind: 'order' | 'promo' | 'system' | 'chat';
  title: string;
  body: string;
  at: number;
  read: boolean;
  orderId?: string;
  shopId?: string;
};

export type ChatMessage = {
  id: string;
  from: 'me' | 'shop'; // 'me' = người mua
  text: string;
  at: number;
  productId?: string;
  orderId?: string;
  image?: string;
};

export type CoinEntry = { id: string; amount: number; reason: string; at: number };

export type User = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  avatar?: string;
  gender?: 'male' | 'female' | 'other';
  birthday?: string; // DD/MM/YYYY
  isAdmin?: boolean;
  referralCode?: string;
};
