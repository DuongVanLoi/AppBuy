import type { ChatMessage, Deal, FlashEntry, Order, Product, Question, Settings, Shop, ShopRating, Voucher } from '../data/types';
import type { Action, State } from '../store/AppStore';
import { call, deleteAccount, upload, uploadAll } from './client';

type CatalogDto = {
  shops: Shop[];
  products: Product[];
  questions: Record<string, Question[]>;
  vouchers: Voucher[];
  deals: Deal[];
  flash: FlashEntry[];
  shopRatings: Record<string, ShopRating[]>;
  settings: Settings;
};

type Thread = { key: string; shopId: string; buyerName: string; buyerReadAt: number | null; shopReadAt: number | null; blockedBy?: ChatMessage['from']; messages: ChatMessage[] };
type MineDto = Partial<State> & { threads: Thread[] };

export async function fetchCatalog(): Promise<Partial<State>> {
  const c = await call<CatalogDto>('get_catalog');
  return {
    server: { products: c.products, shops: c.shops },
    settings: c.settings,
    customShops: c.shops.filter((s) => s.ownerId),
    questions: c.questions,
    shopVouchers: c.vouchers,
    customDeals: c.deals,
    flashEntries: c.flash,
    shopRatings: c.shopRatings,
    userReviews: Object.fromEntries(c.products.filter((p) => p.reviews.length).map((p) => [p.id, p.reviews])),
  };
}

export async function fetchMine(): Promise<Partial<State>> {
  const { threads, ...mine } = await call<MineDto>('get_mine');
  return {
    ...mine,
    chats: Object.fromEntries(threads.map((t) => [t.key, t.messages])),
    chatRead: Object.fromEntries(threads.map((t) => [t.key, { buyer: t.buyerReadAt ?? 0, shop: t.shopReadAt ?? 0 }])),
    chatNames: Object.fromEntries(threads.map((t) => [t.key, t.buyerName])),
    chatBlocked: Object.fromEntries(threads.flatMap((t) => (t.blockedBy ? [[t.key, t.blockedBy]] : []))),
  };
}

/** Dữ liệu riêng khi chưa đăng nhập (xóa khỏi máy lúc đăng xuất). */
export const EMPTY_MINE: Partial<State> = {
  user: null, coins: 0, wallet: 0, coinHistory: [], walletHistory: [], checkins: [], spins: [], lastSpinDay: null, invoiceInfo: null,
  referredBy: null, referralRewarded: false, invited: [], addresses: [], favorites: [], followedShops: [], savedVouchers: [], flashReminders: [],
  priceWatch: [], subscriptions: [], notifications: [], orders: [], shopOrders: [], adminOrders: [], reports: [], chats: {}, chatRead: {}, chatNames: {}, sellerShopId: null,
  bankAccount: null, payouts: [], shopFinance: {}, adminPayments: [], adminPayouts: [], chatBlocked: {},
} satisfies { [K in keyof State]?: State[K] } & { orders: Order[] };

/** Khóa hội thoại phía shop là "shopId~buyerId", phía người mua là "shopId". */
export const chatKey = (shopId: string, buyerId?: string) => (buyerId ? `${shopId}~${buyerId}` : shopId);
const splitKey = (key: string) => {
  const [shop, buyer] = key.split('~');
  return { p_shop: shop, p_buyer: buyer ?? null };
};

/** Các thao tác hiện ngay trên màn hình trước khi máy chủ trả lời; còn lại chờ máy chủ. */
const OPTIMISTIC = new Set<Action['type']>([
  'fav/toggle', 'shop/follow', 'voucher/save', 'notif/readAll', 'notif/read', 'chat/send', 'chat/read', 'flash/remind', 'watch/toggle',
  'address/upsert', 'address/remove', 'product/toggleHidden',
]);
export const isOptimistic = (a: Action) => OPTIMISTIC.has(a.type);

/**
 * Lời gọi máy chủ tương ứng với một action, hoặc null nếu action chỉ thay đổi trên máy (giỏ hàng, lịch sử tìm, giao diện…).
 * `s` là trạng thái ngay trước action.
 */
export function serverCall(a: Action, s: State): (() => Promise<unknown>) | null {
  switch (a.type) {
    case 'fav/toggle':
      return () => call('set_favorite', { p_product: a.productId, p_on: !s.favorites.includes(a.productId) });
    case 'shop/follow':
      return () => call('set_follow', { p_shop: a.shopId, p_on: !s.followedShops.includes(a.shopId) });
    case 'voucher/save':
      return () => call('save_voucher', { p_id: a.id });
    case 'address/upsert':
      return () => call('save_address', { p: a.address });
    case 'address/remove':
      return () => call('delete_address', { p_id: a.id });
    case 'orders/status':
      return () => call('advance_order', { p_id: a.id, p_status: a.status, p_code: a.code ?? null });
    case 'orders/cancel':
      return () => call('cancel_order', { p_id: a.id, p_reason: a.reason, p_as: a.by });
    case 'return/request':
      return () => call('request_return', { p_id: a.id, p_reason: a.reason, p_note: a.note ?? null });
    case 'return/resolve':
      return () => call('resolve_return', { p_id: a.id, p_approve: a.approve });
    case 'review/add':
      return async () =>
        call('add_review', {
          p: { orderId: a.orderId, productId: a.productId, variantId: a.variantId, rating: a.review.rating, text: a.review.text, images: await uploadAll(a.review.images) },
        });
    case 'review/reply':
      return () => call('reply_review', { p_id: a.id, p_text: a.reply });
    case 'shop/rate':
      return () => call('rate_shop', { p_order: a.rating.orderId, p_shipping: a.rating.shipping, p_packing: a.rating.packing, p_service: a.rating.service });
    case 'product/upsert':
      return async () =>
        call('save_product', { p: { ...a.product, reviews: undefined, images: await uploadAll(a.product.images), video: a.product.video ? await upload(a.product.video) : null } });
    case 'product/toggleHidden':
      return () => call('set_product_hidden', { p_id: a.productId, p_hidden: !s.server?.products.find((p) => p.id === a.productId)?.hidden });
    case 'notif/readAll':
      return () => call('read_notifications', { p_id: null });
    case 'notif/read':
      return s.notifications.some((n) => n.id === a.id && !n.read) ? () => call('read_notifications', { p_id: a.id }) : null;
    case 'chat/send':
      return async () => {
        const m = a.message;
        await call('send_message', { ...splitKey(a.shopId), p: { text: m.text, productId: m.productId, orderId: m.orderId, image: m.image ? await upload(m.image) : undefined } });
      };
    case 'chat/read': {
      const last = s.chatRead[a.shopId]?.[a.side] ?? 0;
      const other = a.side === 'buyer' ? 'shop' : 'me';
      if (!s.chats[a.shopId]?.some((m) => m.from === other && m.at > last)) return null;
      return () => call('read_chat', splitKey(a.shopId));
    }
    case 'coins/checkin':
      return () => call('check_in');
    case 'user/update':
      return async () => {
        const p = Object.fromEntries(Object.entries(a.patch).map(([k, v]) => [k, v ?? null]));
        await call('update_profile', { p: { ...p, ...(a.patch.avatar ? { avatar: await upload(a.patch.avatar) } : {}) } });
      };
    case 'shop/decorate':
      return async () =>
        call('decorate_shop', { p_shop: a.id, p: { ...a.patch, cover: a.patch.cover ? await upload(a.patch.cover) : null, banners: await uploadAll(a.patch.banners) } });
    case 'voucher/create':
      return () => call('create_voucher', { p: a.voucher });
    case 'voucher/delete':
      return () => call('delete_voucher', { p_id: a.id });
    case 'deal/create':
      return () => call('create_deal', { p_shop: a.deal.shopId, p_qty: a.deal.minQty, p_percent: a.deal.percent });
    case 'deal/delete':
      return () => call('delete_deal', { p_id: a.id });
    case 'question/ask':
      return () => call('ask_question', { p_product: a.productId, p_text: a.question.text });
    case 'question/answer':
      return () => call('answer_question', { p_id: a.id, p_text: a.answer });
    case 'report/add':
      return () => call('add_report', { p_target: a.report.target, p_target_id: a.report.targetId, p_reason: a.report.reason, p_note: a.report.note ?? null });
    case 'flash/register':
      return () => call('register_flash', { p_product: a.entry.productId, p_slot: a.entry.slot, p_price: a.entry.price, p_total: a.entry.total });
    case 'flash/unregister':
      return () => call('unregister_flash', { p_id: a.id });
    case 'flash/remind':
      return () =>
        call('set_flash_reminder', { p_product: a.productId, p_slot: a.slot, p_on: !s.flashReminders.some((r) => r.productId === a.productId && r.slot === a.slot) });
    case 'watch/toggle':
      return () => call('set_price_watch', { p_product: a.productId, p_on: !s.priceWatch.some((w) => w.productId === a.productId) });
    case 'subs/create':
      return () => call('save_subscription', { p: a.sub });
    case 'subs/update':
      return () => call('update_subscription', { p_id: a.id, p: a.patch });
    case 'subs/cancel':
      return () => call('cancel_subscription', { p_id: a.id });
    case 'subs/runNow':
      return () => call('run_subscription_now', { p_id: a.id });
    case 'admin/shopStatus':
      return () => call('admin_set_shop', { p_id: a.id, p_status: a.status });
    case 'admin/productReview':
      return () => call('admin_review_product', { p_id: a.id, p_review: a.review });
    case 'admin/report':
      return () => call('admin_resolve_report', { p_id: a.id, p_action: a.action });
    case 'settings/save':
      return () => call('admin_save_settings', { p: a.patch });
    case 'payment/confirm':
      return () => call('admin_confirm_payment', { p_code: a.code, p_amount: a.amount });
    case 'payout/request':
      return () => call('request_payout', { p_shop: a.shopId, p_amount: a.amount, p_bank: a.bank });
    case 'payout/resolve':
      return () => call('admin_resolve_payout', { p_id: a.id, p_paid: a.paid, p_note: a.note ?? null });
    case 'shopBalance/adjust':
      return () => call('admin_adjust_shop', { p_shop: a.shopId, p_amount: a.amount, p_reason: a.reason });
    case 'chat/block':
      return () => call('block_chat', { ...splitKey(a.key), p_on: a.on });
    case 'account/delete':
      return deleteAccount;
    default:
      return null;
  }
}

/** Các action chỉ có ý nghĩa với dữ liệu mẫu: khi có máy chủ thì bỏ qua, vì máy chủ tự làm phần việc đó. */
export const MOCK_ONLY = new Set<Action['type']>(['tick', 'orders/place', 'orders/reviewed', 'wallet/topup', 'referral/simulate', 'referral/apply', 'spin/result', 'shop/register', 'shop/update', 'login', 'finance/settleNow']);
