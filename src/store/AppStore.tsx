import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';

import { getProduct, getVariant } from '../data/catalog';
import type { Address, CartItem, ChatMessage, Notification, Order, OrderStatus, User } from '../data/types';
import { uid } from '../utils/format';

// Trạng thái app lưu trên máy (AsyncStorage). Khi nối backend, thay các action
// bằng lời gọi API, giữ nguyên giao diện hook useStore().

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
  recentSearches: string[];
};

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
      at: Date.now(),
      read: false,
    },
  ],
  chats: {},
  recentSearches: [],
};

type Action =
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
  | { type: 'orders/place'; orders: Order[]; purchasedKeys: string[] }
  | { type: 'orders/status'; id: string; status: OrderStatus }
  | { type: 'orders/reviewed'; id: string }
  | { type: 'notif/readAll' }
  | { type: 'notif/read'; id: string }
  | { type: 'chat/send'; shopId: string; message: ChatMessage }
  | { type: 'search/add'; q: string }
  | { type: 'search/clear' };

const STATUS_TEXT: Record<OrderStatus, string> = {
  pending: 'đã được đặt thành công và đang chờ người bán xác nhận',
  packing: 'đã được người bán xác nhận và đang chuẩn bị hàng',
  shipping: 'đã được giao cho đơn vị vận chuyển',
  delivered: 'đã giao thành công. Hãy đánh giá sản phẩm nhé!',
  cancelled: 'đã bị hủy',
};

function orderNotif(order: Order, status: OrderStatus): Notification {
  return {
    id: uid('N'),
    kind: 'order',
    title: status === 'delivered' ? 'Giao hàng thành công' : 'Cập nhật đơn hàng',
    body: `Đơn hàng ${order.id} ${STATUS_TEXT[status]}.`,
    at: Date.now(),
    read: false,
    orderId: order.id,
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
        cart: state.cart.map((c) => (getProduct(c.productId)?.shopId === action.shopId ? { ...c, selected: action.value } : c)),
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

    case 'orders/place':
      return {
        ...state,
        orders: [...action.orders, ...state.orders],
        cart: state.cart.filter((c) => !action.purchasedKeys.includes(c.key)),
        notifications: [...action.orders.map((o) => orderNotif(o, 'pending')), ...state.notifications],
      };
    case 'orders/status': {
      const order = state.orders.find((o) => o.id === action.id);
      if (!order) return state;
      return {
        ...state,
        orders: state.orders.map((o) =>
          o.id === action.id ? { ...o, status: action.status, timeline: [...o.timeline, { status: action.status, at: Date.now() }] } : o,
        ),
        notifications: [orderNotif(order, action.status), ...state.notifications],
      };
    }
    case 'orders/reviewed':
      return { ...state, orders: state.orders.map((o) => (o.id === action.id ? { ...o, reviewed: true } : o)) };

    case 'notif/readAll':
      return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };
    case 'notif/read':
      return { ...state, notifications: state.notifications.map((n) => (n.id === action.id ? { ...n, read: true } : n)) };

    case 'chat/send':
      return {
        ...state,
        chats: { ...state.chats, [action.shopId]: [...(state.chats[action.shopId] ?? []), action.message] },
      };
    case 'search/add': {
      const q = action.q.trim();
      if (!q) return state;
      return { ...state, recentSearches: [q, ...state.recentSearches.filter((s) => s !== q)].slice(0, 8) };
    }
    case 'search/clear':
      return { ...state, recentSearches: [] };
  }
}

const STORAGE_KEY = 'vhfresh-state-v1';

type Store = {
  state: State;
  dispatch: React.Dispatch<Action>;
  cartCount: number;
  unreadCount: number;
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

  const value = useMemo<Store>(
    () => ({
      state,
      dispatch,
      cartCount: state.cart.filter((c) => getProduct(c.productId)).length,
      unreadCount: state.notifications.filter((n) => !n.read).length,
    }),
    [state],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore phải nằm trong AppStoreProvider');
  return s;
}

/** Các dòng giỏ hàng kèm thông tin sản phẩm, gộp theo shop. */
export function useCartLines() {
  const { state } = useStore();
  return useMemo(() => {
    const lines = state.cart
      .map((c) => {
        const product = getProduct(c.productId);
        if (!product) return null;
        const variant = getVariant(product, c.variantId);
        return { ...c, product, variant };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const byShop: Record<string, typeof lines> = {};
    for (const l of lines) (byShop[l.product.shopId] ??= []).push(l);
    return { lines, byShop };
  }, [state.cart]);
}
