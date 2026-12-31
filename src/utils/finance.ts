import type { Order, PayoutRequest, PendingPayment, ShopFinance } from '../data/types';
import { isRemote } from '../backend/client';
import type { State } from '../store/AppStore';

/** Đơn chuyển khoản chưa được xác nhận đã nhận tiền. */
export const isUnpaid = (o: Pick<Order, 'payCode' | 'paidAt'>) => !!o.payCode && !o.paidAt;

export const deliveredAt = (o: Order) => o.timeline.find((t) => t.status === 'delivered')?.at ?? o.createdAt;

/** Phí sàn: % trên tiền hàng sau khi trừ khuyến mãi của chính shop. Cùng công thức với private.commission trên máy chủ. */
export const commissionOf = (o: Order, percent: number) => Math.round(((o.subtotal - Math.max(0, o.discount - (o.platformDiscount ?? 0))) * percent) / 100);

/** Tiền shop được cộng khi đối soát. COD: shop đã thu tiền khách, chỉ còn phí sàn và phần sàn bù (voucher sàn, Xu). */
export const settleAmount = (o: Order, percent: number) => (o.payment === 'cod' ? 0 : o.total) + (o.coinsUsed ?? 0) + (o.platformDiscount ?? 0) - commissionOf(o, percent);

const waiting = (o: Order) => o.status === 'delivered' && !o.settledAt;

export function shopFinanceOf(state: State, shopId: string): ShopFinance {
  const f = state.shopFinance[shopId] ?? { balance: 0, pending: 0, entries: [] };
  if (isRemote) return f;
  return { ...f, pending: state.orders.filter((o) => o.shopId === shopId && waiting(o)).reduce((s, o) => s + settleAmount(o, state.settings.commissionPercent), 0) };
}

/** Các mã chuyển khoản chờ quản trị viên xác nhận. */
export function pendingPayments(state: State): PendingPayment[] {
  if (isRemote) return state.adminPayments;
  const byCode = new Map<string, PendingPayment>();
  for (const o of state.orders) {
    if (!o.payCode || !isUnpaid(o) || o.status !== 'pending') continue;
    const p = byCode.get(o.payCode) ?? { code: o.payCode, due: 0, at: o.createdAt, name: `${state.user?.name ?? 'Khách'} · ${state.user?.phone ?? ''}` };
    byCode.set(o.payCode, { ...p, due: p.due + o.total });
  }
  return [...byCode.values()];
}

export const allPayouts = (state: State): PayoutRequest[] => (isRemote ? state.adminPayouts : state.payouts);
