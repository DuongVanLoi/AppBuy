import type { ChatMessage } from '../data/types';

export function previewText(m: ChatMessage, mine: boolean): string {
  const prefix = mine ? 'Bạn: ' : '';
  if (m.image) return prefix + '[Hình ảnh]';
  if (m.productId) return prefix + '[Sản phẩm]';
  if (m.orderId) return prefix + '[Đơn hàng]';
  return prefix + m.text;
}

export function timeLabel(at: number): string {
  const d = new Date(at);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  return `${d.getDate()}/${d.getMonth() + 1}`;
}
