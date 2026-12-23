export type Variant = { id: string; name: string; price: number; originalPrice?: number; stock: number };

export type Review = { user: string; rating: number; text: string; variant?: string; daysAgo: number };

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
};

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

export type OrderStatus = 'pending' | 'packing' | 'shipping' | 'delivered' | 'cancelled';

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
};

export type PaymentMethod = 'cod' | 'vnpay' | 'momo' | 'zalopay' | 'bank';

export type Notification = {
  id: string;
  kind: 'order' | 'promo' | 'system';
  title: string;
  body: string;
  at: number;
  read: boolean;
  orderId?: string;
};

export type ChatMessage = { id: string; from: 'me' | 'shop'; text: string; at: number };

export type User = { id: string; name: string; phone: string; email?: string };
