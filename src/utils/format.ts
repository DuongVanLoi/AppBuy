export function vnd(n: number): string {
  return Math.round(n).toLocaleString('vi-VN').replace(/,/g, '.') + 'đ';
}

export function compact(n: number): string {
  if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',') + 'k';
  return String(n);
}

export function discountPercent(price: number, original?: number): number {
  if (!original || original <= price) return 0;
  return Math.round((1 - price / original) * 100);
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function uid(prefix = ''): string {
  return prefix + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
}

/** Che tên người dùng giống Shopee: "Nguyễn An" → "n***n". */
export function maskName(name: string): string {
  const n = name.trim().toLowerCase().replace(/\s+/g, '');
  return n.length <= 2 ? `${n[0] ?? '*'}***` : `${n[0]}***${n[n.length - 1]}`;
}

/** Điểm đánh giá; chưa có đánh giá nào thì ghi "Mới". */
export const ratingText = (n: number) => (n ? n.toFixed(1) : 'Mới');
