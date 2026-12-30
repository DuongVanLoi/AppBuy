export type QrTarget = { target: 'product' | 'shop'; id: string };

/** Nội dung mã QR: mở thẳng app qua scheme `vhfresh://`. */
export const qrValue = (t: QrTarget) => `vhfresh://${t.target}/${t.id}`;

/** Đọc nội dung QR của VHFresh (mã trong app hoặc link vhfresh.com.vn). Mã lạ trả về null. */
export function parseQr(raw: string): QrTarget | null {
  const m = /^(?:vhfresh:\/\/|https?:\/\/(?:www\.)?vhfresh\.com\.vn\/)(product|san-pham|shop)\/([\w-]+)\/?(?:[?#].*)?$/i.exec(raw.trim());
  if (!m) return null;
  return { target: m[1].toLowerCase() === 'shop' ? 'shop' : 'product', id: m[2] };
}
