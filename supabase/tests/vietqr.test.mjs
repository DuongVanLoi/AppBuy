import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vietQr } from '../../src/utils/vietqr.ts';

// Mẫu trong tài liệu VietQR của NAPAS; mẫu có thêm mã hóa đơn (62.01) nên so từng phần.
const SAMPLE = '00020101021238570010A00000072701270006970403011300110123456780208QRIBFTTA530370454061800005802VN62340107NPS68690819thanh toan don hang63042E2E';

test('mã QR chuyển khoản đúng chuẩn VietQR', () => {
  const bank = { bin: '970403', name: 'Sacombank', account: '0011012345678', holder: 'A' };
  const qr = vietQr(bank, 180000, 'thanh toan don hang');
  assert.equal(qr.slice(0, SAMPLE.indexOf('6234')), SAMPLE.slice(0, SAMPLE.indexOf('6234')));
  assert.match(qr, /62230819thanh toan don hang6304[0-9A-F]{4}$/);
  let c = 0xffff; // CRC-16/CCITT-FALSE tính độc lập trên mẫu và trên mã vừa tạo
  const crc = (s) => { c = 0xffff; for (const b of Buffer.from(s)) { c ^= b << 8; for (let i = 0; i < 8; i++) c = ((c << 1) ^ (c & 0x8000 ? 0x1021 : 0)) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, '0'); };
  assert.equal(crc(SAMPLE.slice(0, -4)), '2E2E');
  assert.equal(crc(qr.slice(0, -4)), qr.slice(-4));
});
