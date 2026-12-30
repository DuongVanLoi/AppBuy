import { isRemote } from '../backend/client';
import type { Shop, ShopRating } from '../data/types';

export type ShopScore = { shipping: number; packing: number; service: number; overall: number; count: number };

/**
 * Điểm shop theo 3 tiêu chí. Shop mẫu có sẵn một lượng đánh giá giả lập quanh điểm `shop.rating`;
 * đánh giá thật của người dùng được cộng dồn vào.
 */
export function shopScore(shop: Shop, ratings: ShopRating[] = []): ShopScore {
  const baseCount = isRemote || shop.ownerId ? 0 : Math.round(shop.followers / 40);
  const base = { shipping: shop.rating - 0.1, packing: shop.rating, service: shop.rating + 0.05 };
  const avg = (k: 'shipping' | 'packing' | 'service') => {
    const sum = Math.min(5, base[k]) * baseCount + ratings.reduce((s, r) => s + r[k], 0);
    const n = baseCount + ratings.length;
    return n ? Math.round((sum / n) * 10) / 10 : 0;
  };
  const shipping = avg('shipping');
  const packing = avg('packing');
  const service = avg('service');
  const count = baseCount + ratings.length;
  return { shipping, packing, service, overall: count ? Math.round(((shipping + packing + service) / 3) * 10) / 10 : 0, count };
}
