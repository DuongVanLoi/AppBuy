import type { BankAccount, Settings } from './types';

/** Tài khoản giả của bản dữ liệu mẫu; mã QR sinh ra từ đây không chuyển tiền được. */
export const DEMO_BANK: BankAccount = { bin: '970436', name: 'Vietcombank', account: '0000000000', holder: 'TAI KHOAN DEMO' };

/** Giá trị mặc định; khi nối máy chủ thì bảng app_settings thay thế các giá trị này. */
export const DEFAULT_SETTINGS: Settings = {
  freeshipThreshold: 1000000, // giống web: miễn phí giao hàng cho đơn từ 1.000.000đ
  maxCoinPercent: 50,
  orderCoinPercent: 1,
  checkinRewards: [100, 100, 200, 100, 100, 200, 500],
  referralReward: 10000,
  subscriptionDiscount: 5,
  commissionPercent: 5,
  returnDays: 7,
  payoutMin: 50000,
  bankExpireHours: 24,
  spinEnabled: true,
  bank: DEMO_BANK,
};
