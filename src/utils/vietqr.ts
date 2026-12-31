import type { BankAccount } from '../data/types';

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value;

function crc16(s: string): string {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let k = 0; k < 8; k++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}

/** Nội dung mã QR chuyển khoản theo chuẩn VietQR (NAPAS 247). Mọi app ngân hàng quét là điền sẵn số tiền và nội dung. */
export function vietQr(bank: BankAccount, amount: number, memo: string): string {
  const account = field('00', bank.bin) + field('01', bank.account);
  const body =
    field('00', '01') +
    field('01', '12') +
    field('38', field('00', 'A000000727') + field('01', account) + field('02', 'QRIBFTTA')) +
    field('53', '704') +
    field('54', String(Math.round(amount))) +
    field('58', 'VN') +
    field('62', field('08', memo)) +
    '6304';
  return body + crc16(body);
}
