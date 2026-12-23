import { router } from 'expo-router';
import React from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text } from 'react-native';

import type { Order } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts } from '../theme';

function confirm(title: string, msg: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n${msg}`) ?? true) onYes();
    return;
  }
  Alert.alert(title, msg, [
    { text: 'Không', style: 'cancel' },
    { text: 'Đồng ý', onPress: onYes },
  ]);
}

/** Nút thao tác của người mua cho một đơn hàng. */
export function OrderActions({ order }: { order: Order }) {
  const { dispatch } = useStore();
  const buyAgain = () => {
    for (const i of order.items) dispatch({ type: 'cart/add', productId: i.productId, variantId: i.variantId, qty: i.qty });
    router.push('/cart');
  };
  switch (order.status) {
    case 'pending':
      return (
        <>
          <SmallBtn title="Liên hệ Shop" onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: order.shopId } })} />
          <SmallBtn
            title="Hủy đơn"
            onPress={() => confirm('Hủy đơn hàng', 'Bạn chắc chắn muốn hủy đơn này?', () => dispatch({ type: 'orders/status', id: order.id, status: 'cancelled' }))}
          />
        </>
      );
    case 'packing':
      return <SmallBtn title="Liên hệ Shop" onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: order.shopId } })} />;
    case 'shipping':
      return (
        <SmallBtn
          primary
          title="Đã nhận được hàng"
          onPress={() => confirm('Xác nhận', 'Bạn đã nhận được hàng và hài lòng với sản phẩm?', () => dispatch({ type: 'orders/status', id: order.id, status: 'delivered' }))}
        />
      );
    case 'delivered':
      return (
        <>
          <SmallBtn title="Mua lại" onPress={buyAgain} />
          {!order.reviewed ? <SmallBtn primary title="Đánh giá" onPress={() => router.push({ pathname: '/review/[orderId]', params: { orderId: order.id } })} /> : null}
        </>
      );
    case 'cancelled':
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

const styles = StyleSheet.create({
  btn: { borderWidth: 1, borderColor: colors.line, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.white },
  primary: { backgroundColor: colors.green700, borderColor: colors.green700 },
  text: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
});
