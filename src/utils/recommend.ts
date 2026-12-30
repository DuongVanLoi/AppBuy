import type { Product } from '../data/types';

/**
 * Gợi ý "Dành cho bạn" (chạy trên máy, chưa có máy học): chấm điểm sản phẩm theo
 * danh mục đã xem / đã thích, shop đang theo dõi và độ bán chạy. Sản phẩm vừa xem bị đẩy xuống.
 */
export function recommend(products: Product[], opts: { viewed: string[]; favorites: string[]; followed: string[] }): Product[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const catScore = new Map<string, number>();
  opts.viewed.slice(0, 15).forEach((id, i) => {
    const p = byId.get(id);
    if (p) catScore.set(p.categoryId, (catScore.get(p.categoryId) ?? 0) + (15 - i));
  });
  for (const id of opts.favorites) {
    const p = byId.get(id);
    if (p) catScore.set(p.categoryId, (catScore.get(p.categoryId) ?? 0) + 10);
  }
  const recent = new Set(opts.viewed.slice(0, 5));
  const maxSold = Math.max(1, ...products.map((p) => p.sold));
  const score = (p: Product) =>
    (catScore.get(p.categoryId) ?? 0) + (opts.followed.includes(p.shopId) ? 8 : 0) + (p.sold / maxSold) * 5 + p.rating - (recent.has(p.id) ? 30 : 0);
  return [...products].sort((a, b) => score(b) - score(a));
}
