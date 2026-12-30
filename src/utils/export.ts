import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { paymentName } from '../data/payments';
import type { Order, Shop } from '../data/types';
import { addressLine } from '../data/regions';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const money = (n: number) => `${n.toLocaleString('vi-VN')}đ`;
const date = (t: number) => new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

/** HTML phiếu giao hàng khổ A6, in nhiều phiếu thì mỗi phiếu một trang. */
export function packingSlipHtml(orders: Order[], shop: Shop): string {
  const slips = orders
    .map((o) => {
      const cod = o.payment === 'cod' ? o.total : 0;
      const rows = o.items
        .map((i) => `<tr><td>${esc(i.name)}<br><small>${esc(i.variantName)}</small></td><td class="r">${i.qty}</td></tr>`)
        .join('');
      return `<section class="slip">
  <div class="top"><b>${esc(o.tracking?.carrier ?? 'Chưa có hãng')}</b><span>${esc(o.shippingMethod)}</span></div>
  <div class="code">${esc(o.tracking?.code ?? o.id)}</div>
  <div class="muted">Mã đơn: ${esc(o.id)} · ${date(o.createdAt)}</div>
  <div class="box"><small>TỪ</small><b>${esc(shop.name)}</b><div>${esc(shop.location)}</div></div>
  <div class="box"><small>ĐẾN</small><b>${esc(o.address.name)} · ${esc(o.address.phone)}</b><div>${esc(addressLine(o.address))}</div></div>
  <table><tr><th>Sản phẩm</th><th class="r">SL</th></tr>${rows}</table>
  ${o.note ? `<div class="muted">Ghi chú: ${esc(o.note)}</div>` : ''}
  <div class="cod"><span>Tiền thu người nhận</span><b>${money(cod)}</b></div>
  <div class="muted">${cod ? 'Thu hộ COD' : `Đã thanh toán qua ${esc(paymentName(o.payment))}`} · Cho xem hàng, không cho thử</div>
</section>`;
    })
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Phiếu giao hàng</title><style>
@page { size: A6; margin: 6mm; }
body { font-family: -apple-system, Roboto, Arial, sans-serif; color: #1f2a22; margin: 0; font-size: 12px; }
.slip { border: 2px solid #1f2a22; padding: 8px; page-break-after: always; display: flex; flex-direction: column; gap: 6px; }
.slip:last-child { page-break-after: auto; }
.top { display: flex; justify-content: space-between; font-size: 14px; }
.code { font: bold 22px monospace; letter-spacing: 2px; text-align: center; border: 1px dashed #1f2a22; padding: 6px; }
.box { border-top: 1px solid #ccc; padding-top: 4px; } .box small { display: block; color: #666; }
table { width: 100%; border-collapse: collapse; } th, td { border-bottom: 1px solid #ddd; padding: 3px 0; text-align: left; } .r { text-align: right; }
.cod { display: flex; justify-content: space-between; align-items: center; background: #f1f1f1; padding: 6px; font-size: 14px; } .cod b { font-size: 18px; }
.muted { color: #555; font-size: 11px; }
</style></head><body>${slips}</body></html>`;
}

/** In phiếu: trên điện thoại mở hộp thoại in của hệ thống (có thể lưu PDF); trên web mở cửa sổ in. */
export async function printPackingSlips(orders: Order[], shop: Shop) {
  const html = packingSlipHtml(orders, shop);
  if (Platform.OS === 'web') {
    const w = window.open('', '_blank');
    if (!w) throw new Error('Trình duyệt đã chặn cửa sổ in.');
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
    return;
  }
  await Print.printAsync({ html });
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Ghi CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt) rồi mở bảng chia sẻ / tải xuống. */
export async function shareCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(csv);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Thiết bị không hỗ trợ chia sẻ file.');
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Xuất báo cáo doanh thu', UTI: 'public.comma-separated-values-text' });
}

/** Báo cáo đơn hàng: mỗi dòng một sản phẩm trong đơn. */
export function ordersReport(orders: Order[], statusLabel: (o: Order) => string) {
  const header = ['Mã đơn', 'Ngày đặt', 'Trạng thái', 'Khách hàng', 'Tỉnh/Thành', 'Sản phẩm', 'Phân loại', 'SL', 'Đơn giá', 'Thành tiền', 'Phí ship', 'Giảm giá', 'Tổng đơn', 'Thanh toán'];
  const rows = orders.flatMap((o) =>
    o.items.map((i, k) => [
      o.id,
      date(o.createdAt),
      statusLabel(o),
      o.address.name,
      o.address.province,
      i.name,
      i.variantName,
      i.qty,
      i.price,
      i.price * i.qty,
      k === 0 ? o.shippingFee : 0,
      k === 0 ? o.discount : 0,
      k === 0 ? o.total : 0,
      paymentName(o.payment),
    ]),
  );
  return { header, rows };
}
