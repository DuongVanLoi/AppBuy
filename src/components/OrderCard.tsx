import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Order, OrderStatus } from '../data/types';
import { colors, fonts, themed } from '../theme';
import { isUnpaid } from '../utils/finance';
import { vnd } from '../utils/format';
import { useCatalog } from '../store/AppStore';
import { Tag } from './ui';

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Chờ xác nhận',
  packing: 'Chờ lấy hàng',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
  returned: 'Trả hàng',
};

/** Tên trạng thái của đơn; đơn chuyển khoản chưa nhận tiền thì ghi rõ. */
export const orderLabel = (o: Order) => (o.status === 'pending' && isUnpaid(o) ? 'Chờ thanh toán' : STATUS_LABEL[o.status]);

export function OrderCard({ order, actions }: { order: Order; actions?: React.ReactNode }) {
  const { getShop } = useCatalog();
  const shop = getShop(order.shopId);
  const first = order.items[0];
  const count = order.items.reduce((s, i) => s + i.qty, 0);
  return (
    <Pressable style={styles.card} onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })}>
      <View style={styles.head}>
        {shop?.isMall ? <Tag text="Mall" /> : null}
        <Text style={styles.shop} numberOfLines={1}>
          {shop?.name}
        </Text>
        <Text style={[styles.status, order.status === 'cancelled' && { color: colors.ink3 }]}>{orderLabel(order)}</Text>
      </View>
      <View style={styles.item}>
        <Image source={first.image} style={styles.img} contentFit="cover" />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {first.name}
          </Text>
          <Text style={styles.variant}>Phân loại: {first.variantName}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Text style={styles.variant}>x{first.qty}</Text>
            <Text style={styles.price}>{vnd(first.price)}</Text>
          </View>
        </View>
      </View>
      {order.items.length > 1 ? <Text style={styles.more}>Xem thêm {order.items.length - 1} sản phẩm</Text> : null}
      <View style={styles.total}>
        <Text style={styles.variant}>{count} sản phẩm</Text>
        <Text style={styles.totalText}>
          Thành tiền: <Text style={styles.price}>{vnd(order.total)}</Text>
        </Text>
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  card: { backgroundColor: colors.surface, marginTop: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderBottomWidth: 1, borderColor: colors.line },
  shop: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  status: { fontFamily: fonts.medium, fontSize: 13, color: colors.honey },
  item: { flexDirection: 'row', gap: 10, padding: 12 },
  img: { width: 70, height: 70, borderRadius: 6, borderWidth: 1, borderColor: colors.line },
  name: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  variant: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  price: { fontFamily: fonts.semibold, fontSize: 14, color: colors.honey },
  more: { textAlign: 'center', fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, paddingBottom: 8 },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderColor: colors.line },
  totalText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
}),
);
