import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Empty } from '../../components/ui';
import { unitPrice } from '../../data/catalog';
import type { Subscription } from '../../data/types';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { uid, vnd } from '../../utils/format';

const FREQ: { days: Subscription['everyDays']; label: string }[] = [
  { days: 7, label: 'Mỗi tuần' },
  { days: 14, label: '2 tuần/lần' },
  { days: 30, label: 'Mỗi tháng' },
];
const DAY = 24 * 3600_000;

export default function SubscribeScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { state, dispatch, catalog } = useStore();
  const product = catalog.getProduct(productId);
  const [variantId, setVariantId] = useState(product?.variants.find((v) => v.stock > 0)?.id ?? product?.variants[0].id);
  const [qty, setQty] = useState(1);
  const [days, setDays] = useState<Subscription['everyDays']>(30);
  const [startIn, setStartIn] = useState<0 | 1 | 3>(1);

  if (!product) return <Empty icon="cube-outline" title="Không tìm thấy sản phẩm" />;
  if (!state.user)
    return (
      <Empty icon="person-circle-outline" title="Đăng nhập để mua định kỳ" action={{ title: 'Đăng nhập', onPress: () => router.push('/login') }} />
    );

  const address = state.addresses.find((a) => a.isDefault) ?? state.addresses[0];
  const variant = product.variants.find((v) => v.id === variantId) ?? product.variants[0];
  const price = unitPrice(product, variant);
  const subtotal = price * qty;
  const saving = Math.round((subtotal * state.settings.subscriptionDiscount) / 100);
  const existing = state.subscriptions.find((s) => s.productId === product.id && s.variantId === variant.id);
  const firstAt = new Date(catalog.now + startIn * DAY);
  if (startIn > 0) firstAt.setHours(8, 0, 0, 0);

  const submit = () => {
    const sub: Subscription = {
      id: uid('S'),
      productId: product.id,
      variantId: variant.id,
      qty,
      everyDays: days,
      nextAt: startIn === 0 ? catalog.now : firstAt.getTime(),
      active: true,
      createdAt: catalog.now,
      orders: [],
    };
    dispatch({ type: 'subs/create', sub });
    router.replace('/subscriptions');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={[styles.card, { flexDirection: 'row', gap: 10 }]}>
        <Image source={product.images[0]} style={{ width: 64, height: 64, borderRadius: 8 }} contentFit="cover" />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={2}>
            {product.name}
          </Text>
          <Text style={styles.price}>{vnd(price)}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Phân loại</Text>
        <View style={styles.chips}>
          {product.variants.map((v) => (
            <Pressable key={v.id} style={[styles.chip, v.id === variant.id && styles.chipOn]} onPress={() => setVariantId(v.id)}>
              <Text style={styles.chipText}>{v.name}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Số lượng mỗi lần giao</Text>
        <View style={styles.qty}>
          <Pressable style={styles.qtyBtn} onPress={() => setQty((q) => Math.max(1, q - 1))}>
            <Ionicons name="remove" size={18} color={colors.ink} />
          </Pressable>
          <Text style={styles.qtyText}>{qty}</Text>
          <Pressable style={styles.qtyBtn} onPress={() => setQty((q) => Math.min(20, q + 1))}>
            <Ionicons name="add" size={18} color={colors.ink} />
          </Pressable>
        </View>
        <Text style={styles.label}>Tần suất</Text>
        <View style={styles.chips}>
          {FREQ.map((f) => (
            <Pressable key={f.days} style={[styles.chip, days === f.days && styles.chipOn]} onPress={() => setDays(f.days)}>
              <Text style={styles.chipText}>{f.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Đơn đầu tiên</Text>
        <View style={styles.chips}>
          {([
            [0, 'Ngay bây giờ'],
            [1, 'Ngày mai'],
            [3, 'Sau 3 ngày'],
          ] as const).map(([d, l]) => (
            <Pressable key={d} style={[styles.chip, startIn === d && styles.chipOn]} onPress={() => setStartIn(d)}>
              <Text style={styles.chipText}>{l}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Row label="Tạm tính mỗi đơn" value={vnd(subtotal)} />
        <Row label={`Giảm mua định kỳ ${state.settings.subscriptionDiscount}%`} value={`-${vnd(saving)}`} green />
        <Row label="Thanh toán" value="Khi nhận hàng (COD)" />
        <Row label="Giao tới" value={address ? `${address.name} · ${address.province}` : 'Chưa có địa chỉ'} />
        <Text style={styles.muted}>
          Đơn đầu tiên: {startIn === 0 ? 'tạo ngay' : firstAt.toLocaleDateString('vi-VN')}. Sau đó cứ {days} ngày VHFresh tự tạo đơn mới với giá tại thời điểm
          đó. Bạn có thể tạm dừng hoặc hủy bất cứ lúc nào. Phí vận chuyển tính theo từng đơn.
        </Text>
      </View>
      {existing ? <Text style={[styles.muted, { marginHorizontal: 12 }]}>Bạn đã có gói định kỳ cho phân loại này. Đăng ký thêm sẽ tạo gói thứ hai.</Text> : null}
      {!address ? (
        <Button title="Thêm địa chỉ nhận hàng" variant="outline" onPress={() => router.push('/address-form')} style={{ margin: 12 }} />
      ) : (
        <Button title="Đăng ký mua định kỳ" onPress={submit} style={{ margin: 12 }} />
      )}
    </ScrollView>
  );
}

function Row({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, green && { color: colors.green700 }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  card: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 8 },
  name: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  price: { fontFamily: fonts.semibold, fontSize: 15, color: colors.honey, marginTop: 4 },
  label: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: colors.surface },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  qty: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.line, borderRadius: 6 },
  qtyBtn: { padding: 8 },
  qtyText: { minWidth: 36, textAlign: 'center', fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  rowLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3 },
  rowValue: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink, flexShrink: 1 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, lineHeight: 18 },
}),
);
