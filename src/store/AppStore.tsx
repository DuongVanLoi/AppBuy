import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';

import { getVariant, seedProducts } from '../data/catalog';
import type {
  Address,
  CartItem,
  ChatMessage,
  CoinEntry,
  Notification,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  Review,
  User,
} from '../data/types';
import { uid } from '../utils/format';

// Trạng thái app lưu trên máy (AsyncStorage) – toàn bộ là DỮ LIỆU MẪU.
// Khi nối backend, thay các action bằng lời gọi API, giữ nguyên hook useStore()/useCatalog().

type ChatSide = 'buyer' | 'shop';

type State = {
  hydrated: boolean;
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
};

const now = Date.now();

const initialState: State = {
  hydrated: false,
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
};

export type Action =
  | { type: 'hydrate'; state: Partial<State> }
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
  | { type: 'orders/status'; id: string; status: OrderStatus }
  | { type: 'orders/reviewed'; id: string }
  | { type: 'return/request'; id: string; reason: string; note?: string }
  | { type: 'return/resolve'; id: string; approve: boolean }
  | { type: 'review/add'; productId: string; review: Review }
  | { type: 'review/reply'; productId: string; at: number; reply: string }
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
  | { type: 'coins/checkin'; date: string; amount: number };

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

/** Danh mục đầy đủ: sản phẩm có sẵn (đã áp dụng chỉnh sửa) + sản phẩm người bán thêm, kèm đánh giá mới. */
function buildCatalog(state: Pick<State, 'productEdits' | 'customProducts' | 'userReviews'>): Product[] {
  const all = [...state.customProducts, ...seedProducts.map((p) => state.productEdits[p.id] ?? p)];
  return all.map((p) => {
    const extra = state.userReviews[p.id];
    if (!extra?.length) return p;
    const count = p.ratingCount + extra.length;
    const rating = (p.rating * p.ratingCount + extra.reduce((s, r) => s + r.rating, 0)) / Math.max(1, count);
    return { ...p, reviews: [...extra, ...p.reviews], ratingCount: count, rating: Math.round(rating * 10) / 10 };
  });
}

function findProduct(state: State, id: string): Product | undefined {
  return state.customProducts.find((p) => p.id === id) ?? state.productEdits[id] ?? seedProducts.find((p) => p.id === id);
}

/** Ghi lại một sản phẩm đã đổi vào đúng nơi (sản phẩm mới hoặc bản sửa của sản phẩm có sẵn). */
function writeProduct(state: State, product: Product): Pick<State, 'productEdits' | 'customProducts'> {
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

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'hydrate':
      return { ...state, ...action.state, hydrated: true };
    case 'login':
      return { ...state, user: action.user };
    case 'logout':
      return { ...state, user: null };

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
        notifications: [...action.orders.map((o) => orderNotif(o, 'pending')), ...state.notifications],
      };
      next = adjustProducts(
        next,
        action.orders.flatMap((o) => o.items),
        -1,
      );
      return addCoins(next, -action.coinsUsed, 'Dùng xu khi thanh toán');
    }
    case 'orders/status': {
      const order = state.orders.find((o) => o.id === action.id);
      if (!order || order.status === action.status) return state;
      let next: State = {
        ...state,
        orders: state.orders.map((o) =>
          o.id === action.id ? { ...o, status: action.status, timeline: [...o.timeline, { status: action.status, at: Date.now() }] } : o,
        ),
        notifications: [orderNotif(order, action.status), ...state.notifications],
      };
      if (action.status === 'cancelled') {
        next = adjustProducts(next, order.items, +1);
        next = addCoins(next, order.coinsUsed ?? 0, `Hoàn xu đơn hủy ${order.id}`);
      }
      if (action.status === 'delivered') {
        next = adjustProducts(next, order.items, 0, +1);
        next = addCoins(next, Math.floor(order.total / 100), `Thưởng 1% đơn ${order.id}`);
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
              ? `Đơn ${order.id} sẽ được hoàn ${order.returnRequest.refund.toLocaleString('vi-VN')}đ trong 3-5 ngày làm việc.`
              : `Người bán đã từ chối yêu cầu trả hàng cho đơn ${order.id}. Bạn có thể chat với shop để được hỗ trợ.`,
            orderId: order.id,
          }),
          ...state.notifications,
        ],
      };
      if (action.approve) next = adjustProducts(next, order.items, +1, -1);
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

    case 'product/upsert':
      return { ...state, ...writeProduct(state, action.product) };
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
  }
}

const STORAGE_KEY = 'vhfresh-state-v1';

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
};

type Store = {
  state: State;
  dispatch: React.Dispatch<Action>;
  catalog: Catalog;
  cartCount: number;
  unreadCount: number;
  chatUnread: number;
};

const Ctx = createContext<Store | null>(null);

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => dispatch({ type: 'hydrate', state: raw ? JSON.parse(raw) : {} }))
      .catch(() => dispatch({ type: 'hydrate', state: {} }));
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const { hydrated: _h, ...rest } = state;
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rest)).catch(() => {});
    }, 300);
  }, [state]);

  const { productEdits, customProducts, userReviews } = state;
  const catalog = useMemo<Catalog>(() => {
    const all = buildCatalog({ productEdits, customProducts, userReviews });
    const byId = new Map(all.map((p) => [p.id, p]));
    return { all, products: all.filter((p) => !p.hidden), getProduct: (id) => byId.get(id) };
  }, [productEdits, customProducts, userReviews]);

  const value = useMemo<Store>(
    () => ({
      state,
      dispatch,
      catalog,
      cartCount: state.cart.filter((c) => catalog.getProduct(c.productId)).length,
      unreadCount: state.notifications.filter((n) => !n.read).length,
      chatUnread: Object.keys(state.chats).reduce((s, shopId) => s + unreadIn(state, shopId, 'buyer'), 0),
    }),
    [state, catalog],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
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
