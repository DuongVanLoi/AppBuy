import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, View } from 'react-native';

import { call, isRemote, supabase } from '../backend/client';
import { registerPush, unregisterPush } from '../backend/push';
import { EMPTY_MINE, fetchCatalog, fetchMine, isOptimistic, MOCK_ONLY, serverCall } from '../backend/sync';
import {
  getVariant,
  listPrice,
  minPrice,
  platformFlashPicks,
  seedDeals,
  seedProducts,
  seedQuestions,
  seedShops,
  seedVouchers,
  shippingMethods,
  totalStock,
  unitPrice,
} from '../data/catalog';
import { zoneFee } from '../data/regions';
import { DEFAULT_SETTINGS } from '../data/settings';
import type {
  Address,
  BankAccount,
  CartItem,
  ChatMessage,
  CoinEntry,
  Deal,
  FlashEntry,
  Notification,
  Order,
  OrderItem,
  PriceWatch,
  OrderStatus,
  PayoutRequest,
  PendingPayment,
  Product,
  Question,
  Report,
  Review,
  Invoice,
  Settings,
  Shop,
  ShopFinance,
  ShopRating,
  Subscription,
  User,
  Voucher,
  WalletEntry,
} from '../data/types';
import { colors } from '../theme';
import { deliveredAt, isUnpaid, pendingPayments, settleAmount } from '../utils/finance';
import { isLive, slotsFrom, slotStart } from '../utils/flash';
import { uid } from '../utils/format';

// Hai chế độ, cùng một hook useStore():
// - Chưa có khóa Supabase: mọi action xử lý ngay trên máy bằng DỮ LIỆU MẪU (reducer bên dưới).
// - Có khóa: action được gửi lên máy chủ (backend/sync.ts), rồi tải lại dữ liệu thật; reducer chỉ dùng cho
//   những thứ riêng của máy (giỏ hàng, lịch sử tìm…) và để hiện kết quả ngay với các thao tác nhẹ.

type ChatSide = 'buyer' | 'shop';

export type State = {
  hydrated: boolean;
  /** Shop và sản phẩm từ máy chủ; null khi dùng dữ liệu mẫu hoặc chưa tải xong lần đầu. */
  server: { products: Product[]; shops: Shop[] } | null;
  /** Đơn của các shop mình quản lý, và đơn toàn sàn (quản trị viên). Chỉ có khi nối máy chủ. */
  shopOrders: Order[];
  adminOrders: Pick<Order, 'id' | 'shopId' | 'total' | 'status' | 'createdAt'>[];
  /** Tên khách trong các hội thoại phía shop. */
  chatNames: Record<string, string>;
  user: User | null;
  cart: CartItem[];
  favorites: string[];
  followedShops: string[];
  savedVouchers: string[];
  addresses: Address[];
  orders: Order[];
  notifications: Notification[];
  chats: Record<string, ChatMessage[]>;
  /** Thời điểm mỗi bên đọc hội thoại lần cuối, theo shop. */
  chatRead: Record<string, Partial<Record<ChatSide, number>>>;
  recentSearches: string[];
  recentlyViewed: string[];
  /** Sản phẩm có sẵn đã bị người bán sửa (giá, tồn kho, ẩn…). */
  productEdits: Record<string, Product>;
  /** Sản phẩm người bán thêm mới. */
  customProducts: Product[];
  /** Đánh giá do người mua viết, theo sản phẩm. */
  userReviews: Record<string, Review[]>;
  coins: number;
  coinHistory: CoinEntry[];
  checkins: string[]; // các ngày đã điểm danh, dạng YYYY-MM-DD
  wallet: number;
  walletHistory: WalletEntry[];
  /** Shop do người dùng đăng ký và shop đang quản lý trong Kênh người bán. */
  customShops: Shop[];
  sellerShopId: string | null;
  shopVouchers: Voucher[];
  customDeals: Deal[];
  removedDeals: string[];
  /** Câu hỏi về sản phẩm (gồm cả câu trả lời của shop), theo sản phẩm. */
  questions: Record<string, Question[]>;
  reports: Report[];
  flashEntries: FlashEntry[];
  flashReminders: { productId: string; slot: string }[];
  /** Mã giới thiệu đã nhập, đã nhận thưởng chưa, và bạn bè đã mời (giả lập). */
  referredBy: string | null;
  referralRewarded: boolean;
  invited: { name: string; at: number }[];
  subscriptions: Subscription[];
  priceWatch: PriceWatch[];
  onboarded: boolean;
  shopRatings: Record<string, ShopRating[]>;
  invoiceInfo: Invoice | null;
  /** Chỉnh sửa trang trí của shop mẫu (shop tự đăng ký sửa thẳng trong customShops). */
  shopEdits: Record<string, Partial<Shop>>;
  lastSpinDay: string | null;
  spins: { prize: string; at: number }[];
  themeMode: 'system' | 'light' | 'dark';
  settings: Settings;
  /** Tài khoản ngân hàng nhận tiền rút, các yêu cầu rút của mình, và tiền của shop mình (theo shop). */
  bankAccount: BankAccount | null;
  payouts: PayoutRequest[];
  shopFinance: Record<string, ShopFinance>;
  /** Việc về tiền của quản trị viên (máy chủ trả về; dữ liệu mẫu thì suy ra từ đơn, xem utils/finance). */
  adminPayments: PendingPayment[];
  adminPayouts: PayoutRequest[];
  /** Hội thoại bị chặn và bên đã chặn: 'me' = người mua. */
  chatBlocked: Record<string, ChatMessage['from']>;
  /** Đánh giá bị sàn gỡ (dữ liệu mẫu), theo reviewKey. */
  removedReviews: string[];
};

const now = Date.now();

const initialState: State = {
  hydrated: false,
  server: null,
  shopOrders: [],
  adminOrders: [],
  chatNames: {},
  user: null,
  cart: [],
  favorites: [],
  followedShops: [],
  savedVouchers: [],
  addresses: [],
  orders: [],
  notifications: [
    {
      id: 'welcome',
      kind: 'promo',
      title: 'Chào mừng đến với VHFresh 🌱',
      body: 'Nhận ngay mã BANMOI30K giảm 30k cho đơn đầu tiên. Lưu mã trong Kho voucher nhé!',
      at: now,
      read: false,
    },
  ],
  chats: {
    'thao-moc-viet': [
      {
        id: 'seed-1',
        from: 'shop',
        text: 'Chào bạn 👋 Thảo Mộc Việt đang có Flash Sale trà lá ổi giảm 30% hôm nay. Bạn cần tư vấn cứ nhắn shop nhé!',
        at: now - 3600_000,
      },
      { id: 'seed-2', from: 'shop', text: '', productId: 'tra-la-oi', at: now - 3590_000 },
    ],
  },
  chatRead: {},
  recentSearches: [],
  recentlyViewed: [],
  productEdits: {},
  customProducts: [],
  userReviews: {},
  coins: 0,
  coinHistory: [],
  checkins: [],
  wallet: 0,
  walletHistory: [],
  customShops: [],
  sellerShopId: null,
  shopVouchers: [],
  customDeals: [],
  removedDeals: [],
  questions: {},
  reports: [],
  flashEntries: [],
  flashReminders: [],
  referredBy: null,
  referralRewarded: false,
  invited: [],
  subscriptions: [],
  priceWatch: [],
  onboarded: false,
  shopRatings: {},
  invoiceInfo: null,
  shopEdits: {},
  lastSpinDay: null,
  spins: [],
  themeMode: 'system',
  settings: DEFAULT_SETTINGS,
  bankAccount: null,
  payouts: [],
  shopFinance: {},
  adminPayments: [],
  adminPayouts: [],
  chatBlocked: {},
  removedReviews: [],
};

export type Action =
  | { type: 'hydrate'; state: Partial<State> }
  | { type: 'server/load'; patch: Partial<State> }
  | { type: 'login'; user: User }
  | { type: 'logout' }
  | { type: 'cart/add'; productId: string; variantId: string; qty: number }
  | { type: 'cart/qty'; key: string; qty: number }
  | { type: 'cart/remove'; keys: string[] }
  | { type: 'cart/toggle'; key: string }
  | { type: 'cart/selectShop'; shopId: string; value: boolean }
  | { type: 'cart/selectAll'; value: boolean }
  | { type: 'cart/buyNow'; productId: string; variantId: string; qty: number }
  | { type: 'fav/toggle'; productId: string }
  | { type: 'shop/follow'; shopId: string }
  | { type: 'voucher/save'; id: string }
  | { type: 'address/upsert'; address: Address }
  | { type: 'address/remove'; id: string }
  | { type: 'orders/place'; orders: Order[]; purchasedKeys: string[]; coinsUsed: number }
  | { type: 'orders/status'; id: string; status: OrderStatus; code?: string }
  | { type: 'orders/reviewed'; id: string }
  | { type: 'return/request'; id: string; reason: string; note?: string }
  | { type: 'return/resolve'; id: string; approve: boolean }
  | { type: 'review/add'; productId: string; review: Review; orderId: string; variantId: string }
  | { type: 'review/reply'; productId: string; at: number; reply: string; id?: string }
  | { type: 'product/upsert'; product: Product }
  | { type: 'product/toggleHidden'; productId: string }
  | { type: 'notif/readAll' }
  | { type: 'notif/read'; id: string }
  | { type: 'chat/send'; shopId: string; message: ChatMessage }
  | { type: 'chat/read'; shopId: string; side: ChatSide }
  | { type: 'search/add'; q: string }
  | { type: 'search/clear' }
  | { type: 'viewed/add'; productId: string }
  | { type: 'viewed/clear' }
  | { type: 'coins/checkin'; date: string; amount: number }
  | { type: 'orders/cancel'; id: string; by: 'buyer' | 'seller'; reason: string }
  | { type: 'wallet/topup'; amount: number }
  | { type: 'user/update'; patch: Partial<User> }
  | { type: 'shop/register'; shop: Shop }
  | { type: 'shop/update'; shop: Shop }
  | { type: 'seller/use'; shopId: string | null }
  | { type: 'voucher/create'; voucher: Voucher }
  | { type: 'voucher/delete'; id: string }
  | { type: 'deal/create'; deal: Deal }
  | { type: 'deal/delete'; id: string }
  | { type: 'question/ask'; productId: string; question: Question }
  | { type: 'question/answer'; productId: string; id: string; answer: string }
  | { type: 'report/add'; report: Report }
  | { type: 'tick'; now: number }
  | { type: 'onboarding/done' }
  | { type: 'shop/rate'; shopId: string; rating: ShopRating }
  | { type: 'invoice/save'; info: Invoice }
  | { type: 'shop/decorate'; id: string; patch: Pick<Shop, 'cover' | 'banners' | 'featured' | 'featuredTitle'> }
  | { type: 'spin/result'; day: string; prize: SpinPrize }
  | { type: 'theme/set'; mode: State['themeMode'] }
  | { type: 'flash/register'; entry: FlashEntry }
  | { type: 'flash/unregister'; id: string }
  | { type: 'flash/remind'; productId: string; slot: string }
  | { type: 'referral/apply'; code: string }
  | { type: 'referral/simulate'; name: string }
  | { type: 'subs/create'; sub: Subscription }
  | { type: 'subs/update'; id: string; patch: Partial<Subscription> }
  | { type: 'subs/cancel'; id: string }
  | { type: 'subs/runNow'; id: string }
  | { type: 'watch/toggle'; productId: string }
  | { type: 'admin/shopStatus'; id: string; status: NonNullable<Shop['status']> }
  | { type: 'admin/productReview'; id: string; review: 'approved' | 'rejected' }
  | { type: 'admin/report'; id: string; action: 'dismiss' | 'removeProduct' | 'suspendShop' | 'removeReview' }
  | { type: 'settings/save'; patch: Partial<Settings> }
  | { type: 'payment/confirm'; code: string; amount: number }
  | { type: 'payout/request'; shopId: string | null; amount: number; bank: BankAccount }
  | { type: 'payout/resolve'; id: string; paid: boolean; note?: string }
  | { type: 'shopBalance/adjust'; shopId: string; amount: number; reason: string }
  | { type: 'finance/settleNow'; shopId: string }
  | { type: 'chat/block'; key: string; side: ChatMessage['from']; on: boolean }
  | { type: 'account/delete' };

const STATUS_TEXT: Record<OrderStatus, string> = {
  pending: 'đã được đặt thành công và đang chờ người bán xác nhận',
  packing: 'đã được người bán xác nhận và đang chuẩn bị hàng',
  shipping: 'đã được giao cho đơn vị vận chuyển',
  delivered: 'đã giao thành công. Hãy đánh giá sản phẩm nhé!',
  cancelled: 'đã bị hủy',
  returned: 'đã được chấp nhận trả hàng/hoàn tiền',
};

function notif(partial: Omit<Notification, 'id' | 'at' | 'read'>): Notification {
  return { id: uid('N'), at: Date.now(), read: false, ...partial };
}

function orderNotif(order: Order, status: OrderStatus): Notification {
  return notif({
    kind: 'order',
    title: status === 'delivered' ? 'Giao hàng thành công' : 'Cập nhật đơn hàng',
    body: `Đơn hàng ${order.id} ${STATUS_TEXT[status]}.`,
    orderId: order.id,
  });
}

/** Khóa để báo cáo một đánh giá: mã trên máy chủ, hoặc khóa ghép ở dữ liệu mẫu. */
export const reviewKey = (productId: string, r: Review) => r.id ?? `${productId}|${r.at ?? `${r.user}-${r.daysAgo}`}`;

/** Danh mục đầy đủ: sản phẩm có sẵn (đã áp dụng chỉnh sửa) + sản phẩm người bán thêm, kèm đánh giá mới. */
function buildCatalog(state: Pick<State, 'productEdits' | 'customProducts' | 'userReviews' | 'removedReviews'>): Product[] {
  const all = [...state.customProducts, ...seedProducts.map((p) => state.productEdits[p.id] ?? p)];
  const kept = (p: Product, list: Review[]) => (state.removedReviews.length ? list.filter((r) => !state.removedReviews.includes(reviewKey(p.id, r))) : list);
  return all.map((source) => {
    const p = { ...source, reviews: kept(source, source.reviews) };
    const extra = kept(p, state.userReviews[p.id] ?? []);
    if (!extra?.length) return p;
    const count = p.ratingCount + extra.length;
    const rating = (p.rating * p.ratingCount + extra.reduce((s, r) => s + r.rating, 0)) / Math.max(1, count);
    return { ...p, reviews: [...extra, ...p.reviews], ratingCount: count, rating: Math.round(rating * 10) / 10 };
  });
}

function findProduct(state: State, id: string): Product | undefined {
  if (state.server) return state.server.products.find((p) => p.id === id);
  return state.customProducts.find((p) => p.id === id) ?? state.productEdits[id] ?? seedProducts.find((p) => p.id === id);
}

/** Ghi lại một sản phẩm đã đổi vào đúng nơi (sản phẩm mới hoặc bản sửa của sản phẩm có sẵn). */
function writeProduct(state: State, product: Product): Partial<State> & Pick<State, 'productEdits' | 'customProducts'> {
  if (state.server) {
    const { productEdits, customProducts, server } = state;
    return { productEdits, customProducts, server: { ...server, products: server.products.map((p) => (p.id === product.id ? product : p)) } };
  }
  if (state.customProducts.some((p) => p.id === product.id)) {
    return { productEdits: state.productEdits, customProducts: state.customProducts.map((p) => (p.id === product.id ? product : p)) };
  }
  if (seedProducts.some((p) => p.id === product.id)) {
    return { productEdits: { ...state.productEdits, [product.id]: product }, customProducts: state.customProducts };
  }
  return { productEdits: state.productEdits, customProducts: [product, ...state.customProducts] };
}

/** Trừ (sign = -1) hoặc cộng lại (sign = 1) tồn kho; soldDelta cộng vào lượt bán. */
function adjustProducts(state: State, items: OrderItem[], stockSign: number, soldDelta = 0): State {
  let next = state;
  for (const it of items) {
    const p = findProduct(next, it.productId);
    if (!p) continue;
    const updated: Product = {
      ...p,
      sold: p.sold + soldDelta * it.qty,
      variants: p.variants.map((v) => (v.id === it.variantId ? { ...v, stock: Math.max(0, v.stock + stockSign * it.qty) } : v)),
    };
    next = { ...next, ...writeProduct(next, updated) };
  }
  return next;
}

function addCoins(state: State, amount: number, reason: string): State {
  if (!amount) return state;
  return {
    ...state,
    coins: Math.max(0, state.coins + amount),
    coinHistory: [{ id: uid('C'), amount, reason, at: Date.now() }, ...state.coinHistory].slice(0, 100),
  };
}

function addWallet(state: State, amount: number, reason: string, orderId?: string): State {
  if (!amount) return state;
  return {
    ...state,
    wallet: Math.max(0, state.wallet + amount),
    walletHistory: [{ id: uid('W'), amount, reason, at: Date.now(), orderId }, ...state.walletHistory].slice(0, 200),
  };
}

const CARRIERS: Record<string, string> = { 'Hỏa tốc': 'Ahamove', 'Tiết kiệm': 'GHTK', Nhanh: 'GHN' };
const carrierFor = (method: string) => Object.entries(CARRIERS).find(([k]) => method.includes(k))?.[1] ?? 'GHN';

/** Hủy đơn: hoàn kho, hoàn xu, hoàn tiền vào ví nếu đã thanh toán trước. */
function cancelOrder(state: State, order: Order, by: 'buyer' | 'seller' | 'system', reason: string): State {
  const prepaid = order.payment !== 'cod' && !isUnpaid(order);
  let next: State = {
    ...state,
    orders: state.orders.map((o) =>
      o.id === order.id
        ? {
            ...o,
            status: 'cancelled',
            cancel: { by, reason },
            refundedToWallet: prepaid ? o.total : undefined,
            timeline: [...o.timeline, { status: 'cancelled' as const, at: Date.now() }],
          }
        : o,
    ),
    notifications: [
      notif({
        kind: 'order',
        title: by === 'seller' ? 'Người bán đã hủy đơn' : by === 'system' ? 'Đơn hàng đã hết hạn' : 'Đã hủy đơn hàng',
        body: `Đơn ${order.id} đã bị hủy. Lý do: ${reason}.${prepaid ? ` Đã hoàn ${order.total.toLocaleString('vi-VN')}đ vào Ví VHFresh Pay.` : ''}`,
        orderId: order.id,
      }),
      ...state.notifications,
    ],
  };
  next = adjustProducts(next, order.items, +1);
  next = addCoins(next, order.coinsUsed ?? 0, `Hoàn xu đơn hủy ${order.id}`);
  if (prepaid) next = addWallet(next, order.total, `Hoàn tiền đơn hủy ${order.id}`, order.id);
  return next;
}

export type SpinPrize = { label: string; coins?: number; voucher?: Voucher };

const DAY = 24 * 3600_000;

/** Mã giới thiệu cố định của một tài khoản. */
export function referralCodeOf(user: User): string {
  if (user.referralCode) return user.referralCode;
  let h = 0;
  for (const c of user.id + user.phone) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `VH${h.toString(36).toUpperCase().slice(0, 6).padEnd(6, '0')}`;
}

/** Tạo một đơn từ gói mua định kỳ (nếu đủ điều kiện). */
function runSubscription(state: State, sub: Subscription, at: number): State {
  const product = findProduct(state, sub.productId);
  const address = state.addresses.find((a) => a.isDefault) ?? state.addresses[0];
  const fail = (body: string): State => ({
    ...state,
    subscriptions: state.subscriptions.map((x) => (x.id === sub.id ? { ...x, nextAt: at + sub.everyDays * DAY } : x)),
    notifications: [notif({ kind: 'order', title: 'Chưa tạo được đơn định kỳ', body }), ...state.notifications],
  });
  if (!product || product.hidden || product.banned) return fail('Sản phẩm trong gói mua định kỳ đã ngừng bán.');
  if (!address) return fail('Bạn chưa có địa chỉ nhận hàng. Vui lòng thêm địa chỉ.');
  const variant = getVariant(product, sub.variantId);
  if (variant.stock < sub.qty) return fail(`${product.name} (${variant.name}) tạm hết hàng. Shop sẽ giao ở đợt sau.`);
  const price = unitPrice(product, variant);
  const subtotal = price * sub.qty;
  const shop = seedShops.find((x) => x.id === product.shopId) ?? state.customShops.find((x) => x.id === product.shopId);
  const base = shippingMethods[0];
  const shippingFee = subtotal >= state.settings.freeshipThreshold ? 0 : zoneFee(base.fee, shop?.location ?? '', address.province).fee;
  const discount = Math.round((subtotal * state.settings.subscriptionDiscount) / 100);
  const order: Order = {
    id: uid('VH'),
    shopId: product.shopId,
    items: [{ productId: product.id, variantId: variant.id, name: product.name, variantName: variant.name, image: product.images[0], price, qty: sub.qty }],
    subtotal,
    shippingFee,
    discount,
    platformDiscount: discount,
    total: subtotal + shippingFee - discount,
    status: 'pending',
    payment: 'cod',
    shippingMethod: base.name,
    address,
    note: 'Đơn mua định kỳ',
    createdAt: at,
    timeline: [{ status: 'pending', at }],
    subscriptionId: sub.id,
  };
  let next: State = {
    ...state,
    orders: [order, ...state.orders],
    subscriptions: state.subscriptions.map((x) =>
      x.id === sub.id ? { ...x, nextAt: at + sub.everyDays * DAY, orders: [order.id, ...x.orders] } : x,
    ),
    notifications: [
      notif({ kind: 'order', title: 'Đã tạo đơn định kỳ', body: `Đơn ${order.id}: ${sub.qty} x ${product.name}. Thanh toán khi nhận hàng.`, orderId: order.id }),
      ...state.notifications,
    ],
  };
  next = adjustProducts(next, order.items, -1);
  return next;
}

const EMPTY_FINANCE: ShopFinance = { balance: 0, pending: 0, entries: [] };

function addShopEntry(state: State, shopId: string, amount: number, reason: string, orderId?: string): State {
  const f = state.shopFinance[shopId] ?? EMPTY_FINANCE;
  return {
    ...state,
    shopFinance: { ...state.shopFinance, [shopId]: { ...f, balance: f.balance + amount, entries: [{ id: uid('E'), amount, reason, orderId, at: Date.now() }, ...f.entries].slice(0, 100) } },
  };
}

/** Đối soát một đơn: cộng tiền vào số dư shop, mỗi đơn một lần. */
function settleOrder(state: State, order: Order): State {
  const amount = settleAmount(order, state.settings.commissionPercent);
  return addShopEntry(
    { ...state, orders: state.orders.map((o) => (o.id === order.id ? { ...o, settledAt: Date.now() } : o)) },
    order.shopId,
    amount,
    `Đơn ${order.payment === 'cod' ? 'COD' : 'trả trước'} ${order.id}`,
    order.id,
  );
}
const canSettle = (o: Order) => o.status === 'delivered' && !o.settledAt && o.returnRequest?.status !== 'requested';

/** Báo cho người theo dõi giá khi sản phẩm giảm giá hoặc có hàng lại. */
function checkWatches(state: State, before: Product | undefined, after: Product): State {
  const w = state.priceWatch.find((x) => x.productId === after.id);
  if (!w || !before) return state;
  const newPrice = minPrice(after);
  const backInStock = !w.inStock && totalStock(after) > 0;
  const dropped = newPrice < w.price;
  if (!dropped && !backInStock) return state;
  return {
    ...state,
    priceWatch: state.priceWatch.map((x) => (x.productId === after.id ? { ...x, price: newPrice, inStock: totalStock(after) > 0 } : x)),
    notifications: [
      notif({
        kind: 'promo',
        title: dropped ? 'Sản phẩm bạn theo dõi đã giảm giá' : 'Sản phẩm bạn theo dõi đã có hàng lại',
        body: dropped
          ? `${after.name} giảm từ ${w.price.toLocaleString('vi-VN')}đ còn ${newPrice.toLocaleString('vi-VN')}đ.`
          : `${after.name} đã có hàng trở lại. Mua ngay kẻo hết!`,
      }),
      ...state.notifications,
    ],
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'hydrate':
      return { ...state, ...action.state, hydrated: true };
    case 'server/load':
      return { ...state, ...action.patch };
    case 'login':
      return { ...state, user: action.user };
    case 'logout':
      return isRemote ? { ...state, ...EMPTY_MINE } : { ...state, user: null };

    case 'cart/add': {
      const key = `${action.productId}:${action.variantId}`;
      const exists = state.cart.find((c) => c.key === key);
      const cart = exists
        ? state.cart.map((c) => (c.key === key ? { ...c, qty: c.qty + action.qty } : c))
        : [{ key, productId: action.productId, variantId: action.variantId, qty: action.qty, selected: true }, ...state.cart];
      return { ...state, cart };
    }
    case 'cart/buyNow': {
      const key = `${action.productId}:${action.variantId}`;
      const others = state.cart.filter((c) => c.key !== key).map((c) => ({ ...c, selected: false }));
      return {
        ...state,
        cart: [{ key, productId: action.productId, variantId: action.variantId, qty: action.qty, selected: true }, ...others],
      };
    }
    case 'cart/qty':
      return { ...state, cart: state.cart.map((c) => (c.key === action.key ? { ...c, qty: Math.max(1, action.qty) } : c)) };
    case 'cart/remove':
      return { ...state, cart: state.cart.filter((c) => !action.keys.includes(c.key)) };
    case 'cart/toggle':
      return { ...state, cart: state.cart.map((c) => (c.key === action.key ? { ...c, selected: !c.selected } : c)) };
    case 'cart/selectShop':
      return {
        ...state,
        cart: state.cart.map((c) => (findProduct(state, c.productId)?.shopId === action.shopId ? { ...c, selected: action.value } : c)),
      };
    case 'cart/selectAll':
      return { ...state, cart: state.cart.map((c) => ({ ...c, selected: action.value })) };

    case 'fav/toggle':
      return {
        ...state,
        favorites: state.favorites.includes(action.productId)
          ? state.favorites.filter((f) => f !== action.productId)
          : [action.productId, ...state.favorites],
      };
    case 'shop/follow':
      return {
        ...state,
        followedShops: state.followedShops.includes(action.shopId)
          ? state.followedShops.filter((s) => s !== action.shopId)
          : [...state.followedShops, action.shopId],
      };
    case 'voucher/save':
      return state.savedVouchers.includes(action.id) ? state : { ...state, savedVouchers: [...state.savedVouchers, action.id] };

    case 'address/upsert': {
      let list = state.addresses.some((a) => a.id === action.address.id)
        ? state.addresses.map((a) => (a.id === action.address.id ? action.address : a))
        : [...state.addresses, action.address];
      if (action.address.isDefault || list.length === 1) {
        list = list.map((a) => ({ ...a, isDefault: a.id === action.address.id }));
      }
      return { ...state, addresses: list };
    }
    case 'address/remove': {
      let list = state.addresses.filter((a) => a.id !== action.id);
      if (list.length && !list.some((a) => a.isDefault)) list = list.map((a, i) => ({ ...a, isDefault: i === 0 }));
      return { ...state, addresses: list };
    }

    case 'orders/place': {
      let next: State = {
        ...state,
        orders: [...action.orders, ...state.orders],
        cart: state.cart.filter((c) => !action.purchasedKeys.includes(c.key)),
        notifications: [
          ...action.orders.map((o) =>
            isUnpaid(o)
              ? notif({ kind: 'order', title: 'Chờ chuyển khoản', body: `Đơn ${o.id} cần được chuyển khoản trong ${state.settings.bankExpireHours} giờ. Nội dung chuyển khoản: ${o.payCode}.`, orderId: o.id })
              : orderNotif(o, 'pending'),
          ),
          ...state.notifications,
        ],
      };
      next = adjustProducts(
        next,
        action.orders.flatMap((o) => o.items),
        -1,
      );
      const paidByWallet = action.orders.filter((o) => o.payment === 'wallet').reduce((s, o) => s + o.total, 0);
      if (paidByWallet) next = addWallet(next, -paidByWallet, `Thanh toán ${action.orders.length} đơn hàng`, action.orders[0].id);
      return addCoins(next, -action.coinsUsed, 'Dùng xu khi thanh toán');
    }
    case 'orders/status': {
      const order = state.orders.find((o) => o.id === action.id);
      if (!order || order.status === action.status) return state;
      if (action.status === 'cancelled') return cancelOrder(state, order, 'buyer', 'Không còn nhu cầu');
      const tracking =
        action.status === 'shipping' && !order.tracking
          ? { carrier: carrierFor(order.shippingMethod), code: `VN${order.id.replace(/\D/g, '').slice(-6).padStart(6, '0')}${Math.floor(Math.random() * 900 + 100)}` }
          : order.tracking;
      let next: State = {
        ...state,
        orders: state.orders.map((o) =>
          o.id === action.id ? { ...o, status: action.status, tracking, timeline: [...o.timeline, { status: action.status, at: Date.now() }] } : o,
        ),
        notifications: [orderNotif(order, action.status), ...state.notifications],
      };
      if (action.status === 'delivered') {
        next = adjustProducts(next, order.items, 0, +1);
        next = addCoins(next, Math.floor((order.total * state.settings.orderCoinPercent) / 100), `Thưởng đơn ${order.id}`);
        if (next.referredBy && !next.referralRewarded) {
          next = addCoins({ ...next, referralRewarded: true }, state.settings.referralReward, `Thưởng đơn đầu tiên (mã ${next.referredBy})`);
        }
      }
      return next;
    }
    case 'orders/reviewed':
      return { ...state, orders: state.orders.map((o) => (o.id === action.id ? { ...o, reviewed: true } : o)) };

    case 'return/request': {
      const order = state.orders.find((o) => o.id === action.id);
      if (!order) return state;
      return {
        ...state,
        orders: state.orders.map((o) =>
          o.id === action.id
            ? { ...o, returnRequest: { reason: action.reason, note: action.note, status: 'requested', at: Date.now(), refund: o.total } }
            : o,
        ),
        notifications: [
          notif({ kind: 'order', title: 'Đã gửi yêu cầu trả hàng', body: `Yêu cầu trả hàng cho đơn ${order.id} đang chờ người bán xem xét.`, orderId: order.id }),
          ...state.notifications,
        ],
      };
    }
    case 'return/resolve': {
      const order = state.orders.find((o) => o.id === action.id);
      if (!order?.returnRequest) return state;
      const status = action.approve ? 'approved' : 'rejected';
      let next: State = {
        ...state,
        orders: state.orders.map((o) =>
          o.id === action.id
            ? {
                ...o,
                status: action.approve ? 'returned' : o.status,
                timeline: action.approve ? [...o.timeline, { status: 'returned' as const, at: Date.now() }] : o.timeline,
                returnRequest: { ...o.returnRequest!, status },
              }
            : o,
        ),
        notifications: [
          notif({
            kind: 'order',
            title: action.approve ? 'Yêu cầu trả hàng được chấp nhận' : 'Yêu cầu trả hàng bị từ chối',
            body: action.approve
              ? `Đã hoàn ${order.returnRequest.refund.toLocaleString('vi-VN')}đ của đơn ${order.id} vào Ví VHFresh Pay.`
              : `Người bán đã từ chối yêu cầu trả hàng cho đơn ${order.id}. Bạn có thể chat với shop để được hỗ trợ.`,
            orderId: order.id,
          }),
          ...state.notifications,
        ],
      };
      if (action.approve) {
        next = adjustProducts(next, order.items, +1, -1);
        next = addWallet(next, order.returnRequest.refund, `Hoàn tiền trả hàng ${order.id}`, order.id);
        next = { ...next, orders: next.orders.map((o) => (o.id === order.id ? { ...o, refundedToWallet: order.returnRequest!.refund } : o)) };
      }
      return next;
    }

    case 'review/add':
      return {
        ...state,
        userReviews: { ...state.userReviews, [action.productId]: [action.review, ...(state.userReviews[action.productId] ?? [])] },
      };
    case 'review/reply':
      return {
        ...state,
        userReviews: {
          ...state.userReviews,
          [action.productId]: (state.userReviews[action.productId] ?? []).map((r) => (r.at === action.at ? { ...r, sellerReply: action.reply } : r)),
        },
      };

    case 'product/upsert': {
      const before = findProduct(state, action.product.id);
      const isSeed = seedProducts.some((p) => p.id === action.product.id);
      // Sản phẩm mới, hoặc sản phẩm bị từ chối được sửa lại, phải chờ sàn duyệt
      const product: Product =
        !isSeed && (!before || before.review === 'rejected') ? { ...action.product, review: 'pending' } : action.product;
      return checkWatches({ ...state, ...writeProduct(state, product) }, before, product);
    }
    case 'product/toggleHidden': {
      const p = findProduct(state, action.productId);
      return p ? { ...state, ...writeProduct(state, { ...p, hidden: !p.hidden }) } : state;
    }

    case 'notif/readAll':
      return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };
    case 'notif/read':
      return { ...state, notifications: state.notifications.map((n) => (n.id === action.id ? { ...n, read: true } : n)) };

    case 'chat/send': {
      const side: ChatSide = action.message.from === 'me' ? 'buyer' : 'shop';
      return {
        ...state,
        chats: { ...state.chats, [action.shopId]: [...(state.chats[action.shopId] ?? []), action.message] },
        // người gửi đương nhiên đã đọc hội thoại của mình
        chatRead: { ...state.chatRead, [action.shopId]: { ...state.chatRead[action.shopId], [side]: action.message.at } },
      };
    }
    case 'chat/read':
      return { ...state, chatRead: { ...state.chatRead, [action.shopId]: { ...state.chatRead[action.shopId], [action.side]: Date.now() } } };

    case 'search/add': {
      const q = action.q.trim();
      if (!q) return state;
      return { ...state, recentSearches: [q, ...state.recentSearches.filter((s) => s !== q)].slice(0, 8) };
    }
    case 'search/clear':
      return { ...state, recentSearches: [] };
    case 'viewed/add':
      if (state.recentlyViewed[0] === action.productId) return state;
      return { ...state, recentlyViewed: [action.productId, ...state.recentlyViewed.filter((x) => x !== action.productId)].slice(0, 30) };
    case 'viewed/clear':
      return { ...state, recentlyViewed: [] };

    case 'coins/checkin':
      if (state.checkins.includes(action.date)) return state;
      return addCoins({ ...state, checkins: [...state.checkins, action.date].slice(-60) }, action.amount, 'Điểm danh hằng ngày');

    case 'orders/cancel': {
      const order = state.orders.find((o) => o.id === action.id);
      if (!order || (order.status !== 'pending' && order.status !== 'packing')) return state;
      return cancelOrder(state, order, action.by, action.reason);
    }
    case 'wallet/topup':
      return addWallet(state, action.amount, 'Nạp tiền vào ví (demo)');
    case 'user/update':
      return state.user ? { ...state, user: { ...state.user, ...action.patch } } : state;

    case 'shop/register':
      return {
        ...state,
        customShops: [{ ...action.shop, status: 'pending' }, ...state.customShops],
        sellerShopId: action.shop.id,
        notifications: [
          notif({ kind: 'system', title: 'Đã nhận hồ sơ mở shop', body: `Shop "${action.shop.name}" đang chờ VHFresh duyệt (thường trong 24 giờ).` }),
          ...state.notifications,
        ],
      };
    case 'shop/update':
      return { ...state, customShops: state.customShops.map((s) => (s.id === action.shop.id ? action.shop : s)) };
    case 'seller/use':
      return { ...state, sellerShopId: action.shopId };
    case 'voucher/create':
      return { ...state, shopVouchers: [action.voucher, ...state.shopVouchers] };
    case 'voucher/delete':
      return { ...state, shopVouchers: state.shopVouchers.filter((v) => v.id !== action.id) };
    case 'deal/create':
      return { ...state, customDeals: [...state.customDeals, action.deal] };
    case 'deal/delete':
      return state.customDeals.some((d) => d.id === action.id)
        ? { ...state, customDeals: state.customDeals.filter((d) => d.id !== action.id) }
        : { ...state, removedDeals: [...state.removedDeals, action.id] };

    case 'question/ask':
      return {
        ...state,
        questions: { ...state.questions, [action.productId]: [action.question, ...(state.questions[action.productId] ?? [])] },
      };
    case 'question/answer':
      return {
        ...state,
        questions: {
          ...state.questions,
          [action.productId]: (state.questions[action.productId] ?? []).map((q) =>
            q.id === action.id ? { ...q, answer: action.answer, answerAt: Date.now() } : q,
          ),
        },
      };
    case 'onboarding/done':
      return { ...state, onboarded: true };
    case 'shop/rate':
      return {
        ...state,
        shopRatings: { ...state.shopRatings, [action.shopId]: [action.rating, ...(state.shopRatings[action.shopId] ?? [])] },
        orders: state.orders.map((o) => (o.id === action.rating.orderId ? { ...o, shopRated: true } : o)),
      };
    case 'invoice/save':
      return { ...state, invoiceInfo: action.info };
    case 'shop/decorate':
      if (state.customShops.some((x) => x.id === action.id))
        return { ...state, customShops: state.customShops.map((x) => (x.id === action.id ? { ...x, ...action.patch } : x)) };
      return { ...state, shopEdits: { ...state.shopEdits, [action.id]: { ...state.shopEdits[action.id], ...action.patch } } };
    case 'spin/result': {
      if (state.lastSpinDay === action.day) return state;
      let next: State = { ...state, lastSpinDay: action.day, spins: [{ prize: action.prize.label, at: Date.now() }, ...state.spins].slice(0, 20) };
      if (action.prize.coins) next = addCoins(next, action.prize.coins, 'Vòng quay may mắn');
      if (action.prize.voucher) {
        const v = action.prize.voucher;
        next = { ...next, shopVouchers: [v, ...next.shopVouchers], savedVouchers: [...new Set([...next.savedVouchers, v.id])] };
      }
      return next;
    }
    case 'theme/set':
      return { ...state, themeMode: action.mode };
    case 'tick': {
      let next = state;
      // Nhắc Flash Sale: khung giờ đã bắt đầu
      const due = next.flashReminders.filter((r) => slotStart(r.slot) <= action.now);
      if (due.length) {
        next = {
          ...next,
          flashReminders: next.flashReminders.filter((r) => slotStart(r.slot) > action.now),
          notifications: [
            ...due.map((r) =>
              notif({
                kind: 'promo',
                title: '⚡ Flash Sale đã bắt đầu',
                body: `${findProduct(next, r.productId)?.name ?? 'Sản phẩm bạn quan tâm'} đang giảm giá. Số lượng có hạn!`,
              }),
            ),
            ...next.notifications,
          ],
        };
      }
      // Hết hạn trả hàng thì đối soát với shop; quá hạn chuyển khoản thì hủy đơn
      for (const o of next.orders) {
        if (canSettle(o) && deliveredAt(o) < action.now - next.settings.returnDays * DAY) next = settleOrder(next, o);
        else if (o.status === 'pending' && isUnpaid(o) && o.createdAt < action.now - next.settings.bankExpireHours * 3600_000) next = cancelOrder(next, o, 'system', 'Quá hạn chuyển khoản');
      }
      // Mua định kỳ đến hạn
      for (const sub of next.subscriptions) if (sub.active && sub.nextAt <= action.now) next = runSubscription(next, sub, action.now);
      return next;
    }
    case 'flash/register':
      return { ...state, flashEntries: [...state.flashEntries, action.entry] };
    case 'flash/unregister':
      return { ...state, flashEntries: state.flashEntries.filter((e) => e.id !== action.id) };
    case 'flash/remind': {
      const has = state.flashReminders.some((r) => r.productId === action.productId && r.slot === action.slot);
      return {
        ...state,
        flashReminders: has
          ? state.flashReminders.filter((r) => !(r.productId === action.productId && r.slot === action.slot))
          : [...state.flashReminders, { productId: action.productId, slot: action.slot }],
      };
    }

    case 'referral/apply':
      return state.referredBy ? state : { ...state, referredBy: action.code.toUpperCase() };
    case 'referral/simulate':
      return addCoins({ ...state, invited: [{ name: action.name, at: Date.now() }, ...state.invited] }, state.settings.referralReward, `Bạn ${action.name} đặt đơn đầu tiên`);

    case 'subs/create': {
      const created: State = {
        ...state,
        subscriptions: [action.sub, ...state.subscriptions],
        notifications: [
          notif({ kind: 'system', title: 'Đã đăng ký mua định kỳ', body: `Đơn đầu tiên sẽ được tạo vào ${new Date(action.sub.nextAt).toLocaleDateString('vi-VN')}.` }),
          ...state.notifications,
        ],
      };
      // Chọn "Ngay bây giờ": tạo đơn đầu tiên luôn
      return action.sub.nextAt <= action.sub.createdAt ? runSubscription(created, action.sub, action.sub.createdAt) : created;
    }
    case 'subs/update':
      return { ...state, subscriptions: state.subscriptions.map((x) => (x.id === action.id ? { ...x, ...action.patch } : x)) };
    case 'subs/cancel':
      return { ...state, subscriptions: state.subscriptions.filter((x) => x.id !== action.id) };
    case 'subs/runNow': {
      const sub = state.subscriptions.find((x) => x.id === action.id);
      return sub ? runSubscription(state, sub, Date.now()) : state;
    }

    case 'watch/toggle': {
      if (state.priceWatch.some((w) => w.productId === action.productId))
        return { ...state, priceWatch: state.priceWatch.filter((w) => w.productId !== action.productId) };
      const p = findProduct(state, action.productId);
      if (!p) return state;
      return { ...state, priceWatch: [{ productId: p.id, price: minPrice(p), inStock: totalStock(p) > 0, at: Date.now() }, ...state.priceWatch] };
    }

    case 'admin/shopStatus': {
      const shop = state.customShops.find((x) => x.id === action.id);
      if (!shop) return state;
      const text: Record<string, string> = {
        active: `Shop "${shop.name}" đã được duyệt và bắt đầu hiển thị với người mua.`,
        rejected: `Hồ sơ shop "${shop.name}" chưa đạt yêu cầu. Vui lòng cập nhật thông tin và gửi lại.`,
        suspended: `Shop "${shop.name}" bị tạm khóa do vi phạm quy định. Liên hệ hotline để được hỗ trợ.`,
        pending: '',
      };
      return {
        ...state,
        customShops: state.customShops.map((x) => (x.id === action.id ? { ...x, status: action.status } : x)),
        notifications: text[action.status]
          ? [notif({ kind: 'system', title: 'Cập nhật trạng thái shop', body: text[action.status] }), ...state.notifications]
          : state.notifications,
      };
    }
    case 'admin/productReview': {
      const p = findProduct(state, action.id);
      if (!p) return state;
      return {
        ...state,
        ...writeProduct(state, { ...p, review: action.review }),
        notifications: [
          notif({
            kind: 'system',
            title: action.review === 'approved' ? 'Sản phẩm đã được duyệt' : 'Sản phẩm bị từ chối',
            body: action.review === 'approved' ? `"${p.name}" đã hiển thị trên VHFresh.` : `"${p.name}" chưa đạt yêu cầu. Hãy sửa lại thông tin rồi lưu để gửi duyệt lại.`,
          }),
          ...state.notifications,
        ],
      };
    }
    case 'admin/report': {
      const r = state.reports.find((x) => x.id === action.id);
      if (!r) return state;
      let next: State = {
        ...state,
        reports: state.reports.map((x) => (x.id === action.id ? { ...x, status: action.action === 'dismiss' ? 'dismissed' : 'actioned' } : x)),
      };
      if (action.action === 'removeProduct' && r.target === 'product') {
        const p = findProduct(next, r.targetId);
        if (p) next = { ...next, ...writeProduct(next, { ...p, banned: true }) };
      }
      if (action.action === 'removeReview' && r.target === 'review') next = { ...next, removedReviews: [...next.removedReviews, r.targetId] };
      if (action.action === 'suspendShop') {
        const shopId = r.target === 'shop' ? r.targetId : findProduct(next, r.targetId)?.shopId;
        if (shopId && next.customShops.some((x) => x.id === shopId)) {
          next = { ...next, customShops: next.customShops.map((x) => (x.id === shopId ? { ...x, status: 'suspended' } : x)) };
        } else if (shopId) {
          // Shop mẫu: gỡ toàn bộ sản phẩm để mô phỏng việc khóa shop
          for (const p of seedProducts.filter((x) => x.shopId === shopId)) next = { ...next, ...writeProduct(next, { ...(findProduct(next, p.id) ?? p), banned: true }) };
        }
      }
      return next;
    }

    case 'settings/save':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'payment/confirm': {
      const p = pendingPayments(state).find((x) => x.code === action.code);
      if (!p || action.amount < p.due) return state;
      const paid = state.orders.filter((o) => o.payCode === action.code && o.status === 'pending' && !o.paidAt);
      const next: State = {
        ...state,
        orders: state.orders.map((o) => (paid.includes(o) ? { ...o, paidAt: Date.now() } : o)),
        notifications: [
          ...paid.map((o) => notif({ kind: 'order', title: 'Đã nhận thanh toán', body: `VHFresh đã nhận tiền cho đơn ${o.id}. Đơn đang chờ người bán xác nhận.`, orderId: o.id })),
          ...state.notifications,
        ],
      };
      return addWallet(next, action.amount - p.due, `Tiền chuyển khoản thừa ${action.code}`);
    }
    case 'payout/request': {
      const reason = `Yêu cầu rút tiền về ${action.bank.name}`;
      const request: PayoutRequest = {
        id: uid('P'), shopId: action.shopId ?? undefined, amount: action.amount, bank: action.bank, status: 'pending', at: Date.now(),
        name: action.shopId ? (seedShops.find((x) => x.id === action.shopId) ?? state.customShops.find((x) => x.id === action.shopId))?.name ?? 'Shop' : `${state.user?.name ?? 'Khách'} · ${state.user?.phone ?? ''}`,
      };
      const next = { ...state, bankAccount: action.bank, payouts: [request, ...state.payouts] };
      return action.shopId ? addShopEntry(next, action.shopId, -action.amount, reason) : addWallet(next, -action.amount, reason);
    }
    case 'payout/resolve': {
      const r = state.payouts.find((x) => x.id === action.id);
      if (!r || r.status !== 'pending') return state;
      const next: State = {
        ...state,
        payouts: state.payouts.map((x) => (x.id === r.id ? { ...x, status: action.paid ? 'paid' : 'rejected', note: action.note } : x)),
        notifications: [
          notif({
            kind: 'system',
            title: action.paid ? 'Đã chuyển tiền rút' : 'Yêu cầu rút tiền bị từ chối',
            body: `${r.amount.toLocaleString('vi-VN')}đ ${action.paid ? 'đã được chuyển vào tài khoản ngân hàng của bạn.' : 'đã được trả lại số dư.'}${action.note ? ` ${action.note}` : ''}`,
          }),
          ...state.notifications,
        ],
      };
      if (action.paid) return next;
      const back = 'Hoàn lại yêu cầu rút tiền bị từ chối';
      return r.shopId ? addShopEntry(next, r.shopId, r.amount, back) : addWallet(next, r.amount, back);
    }
    case 'shopBalance/adjust':
      return addShopEntry(state, action.shopId, action.amount, action.reason);
    case 'finance/settleNow':
      return state.orders.filter((o) => o.shopId === action.shopId && canSettle(o)).reduce(settleOrder, state);
    case 'chat/block': {
      const { [action.key]: _old, ...rest } = state.chatBlocked;
      return { ...state, chatBlocked: action.on ? { ...rest, [action.key]: action.side } : rest };
    }
    case 'account/delete':
      // Dữ liệu mẫu: xóa sạch mọi thứ trên máy
      return { ...initialState, hydrated: true, onboarded: true, themeMode: state.themeMode };

    case 'report/add':
      return {
        ...state,
        reports: [{ ...action.report, status: 'open' }, ...state.reports],
        notifications: [
          notif({ kind: 'system', title: 'Đã nhận báo cáo', body: 'Cảm ơn bạn. VHFresh sẽ xem xét báo cáo trong vòng 24 giờ.' }),
          ...state.notifications,
        ],
      };
  }
}

const STORAGE_KEY = isRemote ? 'vhfresh-remote-v1' : 'vhfresh-state-v1';

/** Số tin chưa đọc của một hội thoại, nhìn từ phía `side`. */
export function unreadIn(state: Pick<State, 'chats' | 'chatRead'>, shopId: string, side: ChatSide): number {
  const lastRead = state.chatRead[shopId]?.[side] ?? 0;
  const fromOther = side === 'buyer' ? 'shop' : 'me';
  return (state.chats[shopId] ?? []).filter((m) => m.from === fromOther && m.at > lastRead).length;
}

type Catalog = {
  /** Mọi sản phẩm, kể cả sản phẩm bị ẩn (dùng cho kênh người bán, đơn hàng). */
  all: Product[];
  /** Sản phẩm đang bán, hiển thị cho người mua. */
  products: Product[];
  getProduct: (id: string) => Product | undefined;
  shops: Shop[];
  getShop: (id: string) => Shop | undefined;
  /** Thời điểm hiện tại theo đồng hồ của app (cập nhật mỗi 30 giây). */
  now: number;
  /** Voucher sàn + voucher shop (kể cả voucher người bán tạo). */
  vouchers: Voucher[];
  deals: Deal[];
  /** Hỏi đáp của một sản phẩm: câu hỏi mới nhất trước. */
  questionsFor: (productId: string) => Question[];
};

type Store = {
  state: State;
  dispatch: React.Dispatch<Action>;
  /** Gọi thẳng máy chủ khi màn hình cần kết quả hoặc cần tự hiện lỗi; xong thì tải lại dữ liệu. */
  callServer: <T = void>(fn: string, args?: Record<string, unknown>) => Promise<T>;
  /** Như dispatch, nhưng báo lại khi máy chủ đã nhận (hoặc ném lỗi có câu tiếng Việt) để màn hình tự hiện kết quả. */
  submit: (action: Action) => Promise<void>;
  /** Shop đang mở trong Kênh người bán. */
  sellerShop: Shop | undefined;
  /** Tìm đơn trong đơn mua và đơn của shop mình. */
  findOrder: (id?: string) => Order | undefined;
  catalog: Catalog;
  cartCount: number;
  unreadCount: number;
  chatUnread: number;
};

const Ctx = createContext<Store | null>(null);

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, localDispatch] = useReducer(reducer, isRemote ? { ...initialState, ...EMPTY_MINE } : initialState);
  const { dispatch, callServer, submit, refresh, error, clearError } = useBackend(state, localDispatch);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Đồng hồ của app: mỗi 30 giây cập nhật giá Flash Sale, gửi nhắc giờ mở bán và tạo đơn mua định kỳ đến hạn.
  useEffect(() => {
    if (!state.hydrated) return;
    const run = () => {
      const t = Date.now();
      setNow(t);
      if (!isRemote) localDispatch({ type: 'tick', now: t });
    };
    const first = setTimeout(run, 0);
    const timer = setInterval(run, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [state.hydrated]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => localDispatch({ type: 'hydrate', state: raw ? JSON.parse(raw) : {} }))
      .catch(() => localDispatch({ type: 'hydrate', state: {} }));
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const { hydrated: _h, ...rest } = state;
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rest)).catch(() => {});
    }, 300);
  }, [state]);

  const { productEdits, customProducts, userReviews, customShops, shopVouchers, customDeals, removedDeals, questions, flashEntries, shopEdits, removedReviews, server } = state;
  const catalog = useMemo<Catalog>(() => {
    const liveSlot = slotsFrom(now, 1)[0].key;
    const live = new Map([...(isRemote ? [] : platformFlashPicks(liveSlot)), ...flashEntries.filter((e) => isLive(e.slot, now) && e.sold < e.total)].map((e) => [e.productId, e]));
    const base = isRemote ? (server?.products ?? []) : buildCatalog({ productEdits, customProducts, userReviews, removedReviews });
    const all = base.map((p) => {
      const e = live.get(p.id);
      // Sản phẩm người bán đăng ký vào khung giờ đang diễn ra: áp giá Flash Sale
      const q = e ? { ...p, flashSale: { price: e.price, total: e.total, stockLeft: Math.max(0, e.total - e.sold) } } : p;
      // Người bán đã hạ giá thấp hơn giá Flash Sale: bỏ Flash Sale để không tăng giá ngược
      return q.flashSale && q.flashSale.price >= listPrice(q.variants[0]) ? { ...q, flashSale: undefined } : q;
    });
    const byId = new Map(all.map((p) => [p.id, p]));
    const shops = isRemote ? (server?.shops ?? []) : [...seedShops.map((x) => (shopEdits[x.id] ? { ...x, ...shopEdits[x.id] } : x)), ...customShops];
    const shopById = new Map(shops.map((s) => [s.id, s]));
    const shopOpen = (id: string) => {
      const st = shopById.get(id)?.status;
      return !st || st === 'active';
    };
    return {
      all,
      // Người mua chỉ thấy sản phẩm đang bán, đã được duyệt, của shop đang hoạt động
      products: all.filter((p) => !p.hidden && !p.banned && (!p.review || p.review === 'approved') && shopOpen(p.shopId)),
      getProduct: (id) => byId.get(id),
      shops: shops.filter((x) => !x.status || x.status === 'active'),
      getShop: (id) => shopById.get(id),
      now,
      vouchers: isRemote ? shopVouchers : [...seedVouchers, ...shopVouchers],
      deals: isRemote ? customDeals : [...seedDeals.filter((d) => !removedDeals.includes(d.id)), ...customDeals],
      questionsFor: (id) => [...(questions[id] ?? []), ...(isRemote ? [] : (seedQuestions[id] ?? []))],
    };
  }, [productEdits, customProducts, userReviews, customShops, shopVouchers, customDeals, removedDeals, questions, flashEntries, shopEdits, removedReviews, server, now]);

  const value = useMemo<Store>(
    () => ({
      state,
      dispatch,
      callServer,
      submit,
      sellerShop: isRemote
        ? (state.server?.shops.find((s) => s.managed && s.id === state.sellerShopId) ?? state.server?.shops.find((s) => s.managed))
        : state.sellerShopId ? catalog.getShop(state.sellerShopId) : undefined,
      findOrder: (id) => state.orders.find((o) => o.id === id) ?? state.shopOrders.find((o) => o.id === id),
      catalog,
      cartCount: state.cart.filter((c) => catalog.getProduct(c.productId)).length,
      unreadCount: state.notifications.filter((n) => !n.read).length,
      chatUnread: Object.keys(state.chats).filter((k) => !k.includes('~')).reduce((s, shopId) => s + unreadIn(state, shopId, 'buyer'), 0),
    }),
    [state, catalog, dispatch, callServer, submit],
  );

  // Chờ đọc xong dữ liệu đã lưu rồi mới hiện màn hình, để form và trạng thái đăng nhập không bị khởi tạo rỗng.
  const ready = state.hydrated && (!isRemote || state.server !== null);
  return (
    <Ctx.Provider value={value}>
      {ready ? children : <Splash error={state.hydrated ? error : null} onRetry={refresh} />}
      {ready && error ? <ErrorBar text={error} onClose={clearError} /> : null}
    </Ctx.Provider>
  );
}

function Splash({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.bg }}>
      {error ? (
        <>
          <Text style={{ color: colors.ink, textAlign: 'center' }}>{error}</Text>
          <Pressable onPress={onRetry} style={{ backgroundColor: colors.fill700, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 12 }}>
            <Text style={{ color: colors.white }}>Thử lại</Text>
          </Pressable>
        </>
      ) : (
        <ActivityIndicator color={colors.green700} />
      )}
    </View>
  );
}

/** Thanh báo lỗi từ máy chủ, tự ẩn sau vài giây. */
function ErrorBar({ text, onClose }: { text: string; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [text, onClose]);
  return (
    <Pressable
      onPress={onClose}
      accessibilityRole="alert"
      style={{ position: 'absolute', left: 12, right: 12, bottom: 90, backgroundColor: colors.fillRed, borderRadius: 8, padding: 12 }}
    >
      <Text style={{ color: colors.white, textAlign: 'center' }}>{text}</Text>
    </Pressable>
  );
}

/**
 * Nối store với máy chủ: gửi action theo thứ tự, tải lại dữ liệu sau mỗi thay đổi, khi có tín hiệu tức thì (bảng pings),
 * khi mở lại app và mỗi phút. Ở chế độ dữ liệu mẫu thì chỉ chuyển action thẳng vào reducer.
 */
function useBackend(state: State, localDispatch: React.Dispatch<Action>) {
  const [error, setError] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null | undefined>(undefined); // undefined: chưa đọc xong phiên đăng nhập
  const latest = useRef(state);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const version = useRef(0);
  const uidRef = useRef(uid);
  useEffect(() => {
    latest.current = state;
    uidRef.current = uid;
  });
  const hydrated = state.hydrated;

  const refresh = useCallback(async () => {
    if (!isRemote || uidRef.current === undefined) return;
    const v = ++version.current;
    const who = uidRef.current;
    try {
      const [catalog, mine] = await Promise.all([fetchCatalog(), who ? fetchMine() : Promise.resolve(EMPTY_MINE)]);
      // Có thay đổi đang gửi, đã đổi tài khoản, hoặc có lượt tải mới hơn: bỏ kết quả cũ
      if (pending.current > 0 || v !== version.current || who !== uidRef.current) return;
      localDispatch({ type: 'server/load', patch: { ...catalog, ...mine } });
      if (!latest.current.server) setError(null);
    } catch (e) {
      if (!latest.current.server) setError((e as Error).message);
    }
  }, [localDispatch]);

  /** Xếp hàng một lời gọi máy chủ; lời gọi cuối cùng xong thì tải lại dữ liệu. */
  const enqueue = useCallback(
    <T,>(job: () => Promise<T>): Promise<T> => {
      pending.current += 1;
      const run = queue.current.then(job);
      queue.current = run.catch(() => {});
      return run.finally(() => {
        pending.current -= 1;
        if (pending.current === 0) refresh();
      });
    },
    [refresh],
  );

  const callServer = useCallback(<T = void,>(fn: string, args?: Record<string, unknown>) => enqueue(() => call<T>(fn, args)), [enqueue]);

  const submit = useCallback(
    async (action: Action) => {
      const job = isRemote ? serverCall(action, latest.current) : null;
      if (job) await enqueue(job);
      else localDispatch(action);
    },
    [enqueue, localDispatch],
  );

  const dispatch = useCallback(
    (action: Action) => {
      if (!isRemote) return localDispatch(action);
      if (MOCK_ONLY.has(action.type)) return;
      // Gỡ máy này khỏi danh sách nhận thông báo trước khi mất phiên đăng nhập
      if (action.type === 'logout') unregisterPush().finally(() => supabase?.auth.signOut({ scope: 'local' }));
      const job = serverCall(action, latest.current);
      if (!job) return localDispatch(action);
      if (isOptimistic(action)) localDispatch(action);
      enqueue(job).catch((e: Error) => setError(e.message));
    },
    [enqueue, localDispatch],
  );

  // Phiên đăng nhập
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUid(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  // Tải dữ liệu khi mở app, đăng nhập, đăng xuất; nghe tín hiệu cập nhật của mình
  useEffect(() => {
    if (!supabase || !hydrated || uid === undefined) return;
    if (latest.current.user && latest.current.user.id !== uid) localDispatch({ type: 'server/load', patch: EMPTY_MINE });
    if (uid) registerPush(false);
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 60_000);
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        supabase?.auth.startAutoRefresh();
        refresh();
      } else supabase?.auth.stopAutoRefresh();
    });
    const channel = uid
      ? supabase.channel(`pings-${uid}`).on('postgres_changes', { event: '*', schema: 'public', table: 'pings', filter: `user_id=eq.${uid}` }, () => refresh()).subscribe()
      : null;
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      app.remove();
      if (channel) supabase?.removeChannel(channel);
    };
  }, [uid, hydrated, refresh, localDispatch]);

  const clearError = useCallback(() => setError(null), []);
  return { dispatch, callServer, submit, refresh, error, clearError };
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore phải nằm trong AppStoreProvider');
  return s;
}

export function useCatalog(): Catalog {
  return useStore().catalog;
}

/** Các dòng giỏ hàng kèm thông tin sản phẩm, gộp theo shop. */
export function useCartLines() {
  const { state, catalog } = useStore();
  return useMemo(() => {
    const lines = state.cart
      .map((c) => {
        const product = catalog.getProduct(c.productId);
        if (!product || product.hidden) return null;
        const variant = getVariant(product, c.variantId);
        return { ...c, product, variant };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const byShop: Record<string, typeof lines> = {};
    for (const l of lines) (byShop[l.product.shopId] ??= []).push(l);
    return { lines, byShop };
  }, [state.cart, catalog]);
}
