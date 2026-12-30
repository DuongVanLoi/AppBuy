import { isRemote } from '../backend/client';
import type { Order } from '../data/types';

export type TrackEvent = { at: number; title: string; detail?: string };

const H = 3600_000;

/**
 * Hành trình đơn hàng, dựng từ các mốc trạng thái thật của đơn.
 * Riêng chế độ dữ liệu mẫu có thêm các chặng trung chuyển giả lập; khi nối máy chủ thì không bịa chặng nào.
 * Khi nối API GHN/GHTK, thay hàm này bằng dữ liệu hành trình của hãng vận chuyển.
 */
export function trackingEvents(order: Order, shopLocation: string, now: number): TrackEvent[] {
  const at = (s: Order['status']) => order.timeline.find((t) => t.status === s)?.at;
  const carrier = order.tracking?.carrier ?? 'đơn vị vận chuyển';
  const events: TrackEvent[] = [{ at: order.createdAt, title: 'Đặt hàng thành công', detail: 'Đơn hàng đang chờ người bán xác nhận' }];

  const packing = at('packing');
  if (packing) events.push({ at: packing, title: 'Người bán đã xác nhận đơn', detail: 'Đang đóng gói và chuẩn bị hàng' });

  const shipping = at('shipping');
  const delivered = at('delivered');
  if (shipping) {
    events.push({ at: shipping, title: `${carrier} đã lấy hàng`, detail: `Từ kho người bán tại ${shopLocation}` });
    const legs = isRemote ? [] : [
      { title: 'Đã đến kho phân loại', detail: shopLocation, after: 2 * H },
      { title: 'Đang trung chuyển', detail: `Đến kho ${order.address.province}`, after: 8 * H },
      { title: 'Đã đến bưu cục giao hàng', detail: order.address.district, after: 20 * H },
      { title: 'Đang giao hàng', detail: 'Shipper sẽ gọi cho bạn trước khi giao', after: 26 * H },
    ];
    // Đơn đã giao: rải đều các chặng giữa lúc lấy hàng và lúc giao để hành trình liền mạch.
    const span = delivered ? (delivered - shipping) / (legs.length + 1) : 0;
    legs.forEach((l, i) => {
      const t = delivered ? shipping + span * (i + 1) : shipping + l.after;
      if (t <= (delivered ?? now)) events.push({ at: t, title: l.title, detail: l.detail });
    });
  }
  if (delivered) events.push({ at: delivered, title: 'Giao hàng thành công', detail: `Người nhận: ${order.address.name}` });

  const cancelled = at('cancelled');
  if (cancelled) {
    events.push({
      at: cancelled,
      title: order.cancel?.by === 'seller' ? 'Người bán đã hủy đơn' : 'Bạn đã hủy đơn',
      detail: order.cancel?.reason,
    });
  }
  const returned = at('returned');
  if (returned) events.push({ at: returned, title: 'Trả hàng được chấp nhận', detail: order.refundedToWallet ? 'Tiền đã được hoàn vào Ví VHFresh Pay' : 'Shop hoàn tiền trực tiếp cho bạn' });

  return events.sort((a, b) => b.at - a.at);
}
