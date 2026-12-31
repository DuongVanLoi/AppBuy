import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OrderActions } from '../../components/OrderActions';
import { orderLabel, STATUS_LABEL } from '../../components/OrderCard';
import { Empty, Tag } from '../../components/ui';

import { paymentName } from '../../data/payments';
import type { OrderStatus } from '../../data/types';
import { useCatalog, useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { isUnpaid } from '../../utils/finance';
import { formatDate, vnd } from '../../utils/format';
import { addressLine } from '../../data/regions';

const STEPS: OrderStatus[] = ['pending', 'packing', 'shipping', 'delivered'];
const STEP_ICON = ['receipt-outline', 'cube-outline', 'car-outline', 'star-outline'] as const;

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { state, findOrder } = useStore();
  const { getShop } = useCatalog();
  const order = findOrder(id);
  if (!order) return <Empty icon="alert-circle-outline" title="Không tìm thấy đơn hàng" />;
  const shop = getShop(order.shopId);
  const current = STEPS.indexOf(order.status);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 90 }}>
        <View style={[styles.banner, (order.status === 'cancelled' || order.status === 'returned') && { backgroundColor: colors.fillGray }]}>
          <Text style={styles.bannerTitle}>{orderLabel(order)}</Text>
          <Text style={styles.bannerSub}>
            {order.status === 'pending' && (isUnpaid(order) ? `Chuyển khoản với nội dung ${order.payCode} để người bán bắt đầu xử lý.` : 'Người bán sẽ xác nhận đơn của bạn sớm.')}
            {order.status === 'packing' && 'Người bán đang chuẩn bị hàng.'}
            {order.status === 'shipping' && 'Đơn hàng đang trên đường giao đến bạn.'}
            {order.status === 'delivered' && 'Cảm ơn bạn đã mua sắm tại VHFresh!'}
            {order.status === 'cancelled' &&
              `${order.cancel?.by === 'seller' ? 'Người bán' : order.cancel?.by === 'system' ? 'Hệ thống' : 'Bạn'} đã hủy đơn${order.cancel ? `. Lý do: ${order.cancel.reason}` : ''}.`}
            {order.status === 'returned' && 'Yêu cầu trả hàng đã được chấp nhận.'}
            {order.refundedToWallet ? ` Đã hoàn ${vnd(order.refundedToWallet)} vào Ví VHFresh Pay.` : ''}
          </Text>
        </View>

        {order.returnRequest ? (
          <View style={[styles.block, { backgroundColor: colors.honey50 }]}>
            <Text style={styles.title}>
              Trả hàng / Hoàn tiền ·{' '}
              {order.returnRequest.status === 'requested' ? 'Chờ người bán xử lý' : order.returnRequest.status === 'approved' ? 'Đã chấp nhận' : 'Bị từ chối'}
            </Text>
            <Text style={[styles.muted, { textAlign: 'left' }]}>Lý do: {order.returnRequest.reason}</Text>
            {order.returnRequest.note ? <Text style={styles.muted}>Ghi chú: {order.returnRequest.note}</Text> : null}
            <Text style={styles.muted}>Số tiền hoàn: {vnd(order.returnRequest.refund)}</Text>
          </View>
        ) : null}

        {order.status !== 'cancelled' && order.status !== 'returned' ? (
          <View style={styles.steps}>
            {STEPS.map((s, i) => {
              const done = i <= current;
              const at = order.timeline.find((t) => t.status === s)?.at;
              return (
                <View key={s} style={styles.step}>
                  <View style={[styles.stepIcon, done && { backgroundColor: colors.fill700, borderColor: colors.green700 }]}>
                    <Ionicons name={STEP_ICON[i]} size={18} color={done ? colors.white : colors.ink3} />
                  </View>
                  <Text style={[styles.stepText, done && { color: colors.green800 }]}>{STATUS_LABEL[s]}</Text>
                  {at ? <Text style={styles.stepTime}>{formatDate(at).slice(0, 11)}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : null}

        <Pressable style={[styles.block, styles.trackRow]} onPress={() => router.push({ pathname: '/tracking/[orderId]', params: { orderId: order.id } })}>
          <Ionicons name="car-outline" size={20} color={colors.green700} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Thông tin vận chuyển</Text>
            <Text style={[styles.muted, { marginTop: 2 }]}>
              {order.tracking ? `${order.tracking.carrier} · ${order.tracking.code}` : 'Xem hành trình đơn hàng'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.ink3} />
        </Pressable>

        <View style={styles.block}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Ionicons name="location-outline" size={20} color={colors.green700} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Địa chỉ nhận hàng</Text>
              <Text style={styles.text}>
                {order.address.name} | {order.address.phone}
              </Text>
              <Text style={styles.text}>
                {addressLine(order.address)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.block}>
          <Pressable style={styles.shopHead} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: order.shopId } })}>
            {shop?.isMall ? <Tag text="Mall" /> : null}
            <Text style={[styles.title, { flex: 1 }]}>{shop?.name}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.ink3} />
          </Pressable>
          {order.items.map((i) => (
            <Pressable key={i.productId + i.variantId} style={styles.item} onPress={() => router.push({ pathname: '/product/[id]', params: { id: i.productId } })}>
              <Image source={i.image} style={styles.img} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.text} numberOfLines={2}>
                  {i.name}
                </Text>
                <Text style={styles.muted}>{i.variantName}</Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={styles.muted}>x{i.qty}</Text>
                  <Text style={styles.price}>{vnd(i.price)}</Text>
                </View>
              </View>
            </Pressable>
          ))}
          <Row label="Tổng tiền hàng" value={vnd(order.subtotal)} />
          <Row label={`Phí vận chuyển (${order.shippingMethod})`} value={vnd(order.shippingFee)} />
          {order.dealDiscount ? <Row label="Combo mua nhiều" value={`-${vnd(order.dealDiscount)}`} /> : null}
          {order.discount - (order.dealDiscount ?? 0) > 0 ? <Row label={order.subscriptionId ? "Giảm mua định kỳ" : "Giảm giá voucher"} value={`-${vnd(order.discount - (order.dealDiscount ?? 0))}`} /> : null}
          {order.coinsUsed ? <Row label="Dùng Xu" value={`-${vnd(order.coinsUsed)}`} /> : null}
          <Row label="Thành tiền" value={vnd(order.total)} strong />
        </View>

        <View style={styles.block}>
          <Row label="Mã đơn hàng" value={order.id} />
          <Row label="Phương thức thanh toán" value={paymentName(order.payment)} />
          {order.payCode ? <Row label="Mã chuyển khoản" value={`${order.payCode}${order.paidAt ? ' · Đã nhận tiền' : ''}`} /> : null}
          <Row label="Thời gian đặt hàng" value={formatDate(order.createdAt)} />
          {order.note ? <Row label="Lời nhắn" value={order.note} /> : null}
          {order.invoice ? (
            <>
              <Row label="Hóa đơn VAT" value={order.invoice.company} />
              <Row label="Mã số thuế" value={order.invoice.taxCode} />
              <Row label="Gửi hóa đơn tới" value={order.invoice.email} />
            </>
          ) : null}
        </View>
      </ScrollView>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 10 }]}>
        {/* Người bán mở đơn của khách thì không có nút của người mua */}
        {!order.buyerId || order.buyerId === state.user?.id ? <OrderActions order={order} /> : null}
      </View>
    </View>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={strong ? styles.price : styles.text} selectable>
        {value}
      </Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  banner: { backgroundColor: colors.fill700, padding: 16 },
  bannerTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.white },
  bannerSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.onFill, marginTop: 4 },
  steps: { flexDirection: 'row', backgroundColor: colors.surface, paddingVertical: 16 },
  step: { flex: 1, alignItems: 'center', gap: 4 },
  stepIcon: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: fonts.medium, fontSize: 11, color: colors.ink3 },
  stepTime: { fontFamily: fonts.regular, fontSize: 10, color: colors.ink3 },
  block: { backgroundColor: colors.surface, marginTop: 10, padding: 12, gap: 6 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  text: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink, flexShrink: 1, textAlign: 'right' },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  price: { fontFamily: fonts.bold, fontSize: 14, color: colors.honey },
  shopHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 6 },
  item: { flexDirection: 'row', gap: 10, paddingVertical: 6 },
  img: { width: 64, height: 64, borderRadius: 6 },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 3 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line, flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 10 },
}),
);
