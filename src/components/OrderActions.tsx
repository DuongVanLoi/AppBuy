import { router } from 'expo-router';
import React from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text } from 'react-native';

import type { Order } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { deliveredAt, isUnpaid } from '../utils/finance';

export function confirm(title: string, msg: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n${msg}`) ?? true) onYes();
    return;
  }
  Alert.alert(title, msg, [
    { text: 'Không', style: 'cancel' },
    { text: 'Đồng ý', onPress: onYes },
  ]);
}

/** Còn trong hạn trả hàng kể từ lúc giao thành công. */
export function canRequestReturn(order: Order, returnDays: number): boolean {
  if (order.status !== 'delivered' || order.returnRequest || order.settledAt) return false;
  return Date.now() - deliveredAt(order) < returnDays * 24 * 3600 * 1000;
}

/** Nút thao tác của người mua cho một đơn hàng. */
export function OrderActions({ order }: { order: Order }) {
  const { dispatch, state } = useStore();
  const buyAgain = () => {
    for (const i of order.items) dispatch({ type: 'cart/add', productId: i.productId, variantId: i.variantId, qty: i.qty });
    router.push('/cart');
  };
  switch (order.status) {
    case 'pending':
      return (
        <>
          <SmallBtn title="Liên hệ Shop" onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: order.shopId, orderId: order.id } })} />
          <SmallBtn title="Hủy đơn" onPress={() => router.push({ pathname: '/cancel/[orderId]', params: { orderId: order.id } })} />
          {isUnpaid(order) ? <SmallBtn primary title="Thanh toán" onPress={() => router.push({ pathname: '/pay/[code]', params: { code: order.payCode! } })} /> : null}
        </>
      );
    case 'packing':
      return (
        <>
          <SmallBtn title="Liên hệ Shop" onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: order.shopId, orderId: order.id } })} />
          <SmallBtn title="Hủy đơn" onPress={() => router.push({ pathname: '/cancel/[orderId]', params: { orderId: order.id } })} />
        </>
      );
    case 'shipping':
      return (
        <>
        <SmallBtn title="Theo dõi đơn" onPress={() => router.push({ pathname: '/tracking/[orderId]', params: { orderId: order.id } })} />
        <SmallBtn
          primary
          title="Đã nhận được hàng"
          onPress={() => confirm('Xác nhận', 'Bạn đã nhận được hàng và hài lòng với sản phẩm?', () => dispatch({ type: 'orders/status', id: order.id, status: 'delivered' }))}
        />
        </>
      );
    case 'delivered':
      return (
        <>
          {canRequestReturn(order, state.settings.returnDays) ? (
            <SmallBtn title="Trả hàng/Hoàn tiền" onPress={() => router.push({ pathname: '/return/[orderId]', params: { orderId: order.id } })} />
          ) : null}
          {order.returnRequest?.status === 'requested' ? <SmallBtn title="Đang xử lý trả hàng" onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })} /> : null}
          <SmallBtn title="Mua lại" onPress={buyAgain} />
          {!order.reviewed ? <SmallBtn primary title="Đánh giá" onPress={() => router.push({ pathname: '/review/[orderId]', params: { orderId: order.id } })} /> : null}
        </>
      );
    case 'cancelled':
    case 'returned':
      return <SmallBtn primary title="Mua lại" onPress={buyAgain} />;
  }
}

export function SmallBtn({ title, onPress, primary }: { title: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.btn, primary && styles.primary]}>
      <Text style={[styles.text, primary && { color: colors.white }]}>{title}</Text>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  btn: { borderWidth: 1, borderColor: colors.line, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.surface },
  primary: { backgroundColor: colors.fill700, borderColor: colors.green700 },
  text: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
}),
);
