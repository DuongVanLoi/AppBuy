import type Ionicons from '@expo/vector-icons/Ionicons';
import type React from 'react';

import type { PaymentMethod } from './types';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export const PAYMENTS: { id: PaymentMethod; name: string; icon: IconName; note?: string }[] = [
  { id: 'cod', name: 'Thanh toán khi nhận hàng (COD)', icon: 'cash-outline' },
  { id: 'wallet', name: 'Ví VHFresh Pay', icon: 'wallet', note: 'Trừ thẳng vào số dư ví' },
  { id: 'vnpay', name: 'VNPay (ATM / QR ngân hàng)', icon: 'qr-code-outline', note: 'Cần tích hợp cổng VNPay' },
  { id: 'momo', name: 'Ví MoMo', icon: 'wallet-outline', note: 'Cần tích hợp cổng MoMo' },
  { id: 'zalopay', name: 'Ví ZaloPay', icon: 'wallet-outline', note: 'Cần tích hợp cổng ZaloPay' },
  { id: 'bank', name: 'Chuyển khoản ngân hàng', icon: 'business-outline', note: 'Quét mã QR bằng app ngân hàng, VHFresh xác nhận rồi shop mới giao' },
];

export const paymentName = (id: PaymentMethod) => PAYMENTS.find((p) => p.id === id)?.name ?? id;
