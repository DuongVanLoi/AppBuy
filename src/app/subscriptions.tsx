import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Empty } from '../components/ui';
import { getVariant } from '../data/catalog';
import type { Subscription } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';

const FREQ: Subscription['everyDays'][] = [7, 14, 30];
const freqLabel = (d: number) => (d === 7 ? 'Mỗi tuần' : d === 14 ? '2 tuần/lần' : 'Mỗi tháng');

export default function SubscriptionsScreen() {
  const { state, dispatch, catalog } = useStore();
  if (state.subscriptions.length === 0)
    return (
      <Empty
        icon="repeat"
        title="Chưa có gói mua định kỳ"
        subtitle="Hàng dùng thường xuyên như nước mắm, đường, dầu ăn: đăng ký một lần, VHFresh tự giao lại và giảm thêm 5%."
        action={{ title: 'Mua sắm ngay', onPress: () => router.replace('/') }}
      />
    );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 24 }}>
      {state.subscriptions.map((s) => {
        const p = catalog.getProduct(s.productId);
        if (!p) return null;
        const v = getVariant(p, s.variantId);
        return (
          <View key={s.id} style={styles.card}>
            <Pressable style={{ flexDirection: 'row', gap: 10 }} onPress={() => router.push({ pathname: '/product/[id]', params: { id: p.id } })}>
              <Image source={p.images[0]} style={{ width: 56, height: 56, borderRadius: 8 }} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={styles.muted}>
                  {v.name} · x{s.qty} · {freqLabel(s.everyDays)}
                </Text>
                <Text style={[styles.muted, { color: s.active ? colors.green700 : colors.ink3 }]}>
                  {s.active ? `Đơn kế tiếp: ${new Date(s.nextAt).toLocaleDateString('vi-VN')}` : 'Đang tạm dừng'} · Đã tạo {s.orders.length} đơn
                </Text>
              </View>
            </Pressable>
            <View style={styles.chips}>
              {FREQ.map((d) => (
                <Pressable key={d} style={[styles.chip, s.everyDays === d && styles.chipOn]} onPress={() => dispatch({ type: 'subs/update', id: s.id, patch: { everyDays: d } })}>
                  <Text style={styles.chipText}>{freqLabel(d)}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.actions}>
              <Action icon="flash-outline" text="Giao ngay" onPress={() => dispatch({ type: 'subs/runNow', id: s.id })} />
              <Action
                icon={s.active ? 'pause-outline' : 'play-outline'}
                text={s.active ? 'Tạm dừng' : 'Tiếp tục'}
                onPress={() =>
                  dispatch({
                    type: 'subs/update',
                    id: s.id,
                    // Tiếp tục: đơn kế tiếp tính lại từ hôm nay, không tạo bù các kỳ đã bỏ qua
                    patch: s.active ? { active: false } : { active: true, nextAt: Math.max(s.nextAt, Date.now() + s.everyDays * 24 * 3600_000) },
                  })
                }
              />
              <Action icon="close-circle-outline" text="Hủy gói" danger onPress={() => dispatch({ type: 'subs/cancel', id: s.id })} />
            </View>
            {s.orders[0] ? (
              <Pressable onPress={() => router.push({ pathname: '/order/[id]', params: { id: s.orders[0] } })}>
                <Text style={styles.link}>Xem đơn gần nhất ›</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
      <Text style={styles.note}>Đơn định kỳ thanh toán khi nhận hàng, giao tới địa chỉ mặc định. Nếu sản phẩm hết hàng, kỳ đó được bỏ qua và bạn sẽ nhận thông báo.</Text>
    </ScrollView>
  );
}

function Action({ icon, text, onPress, danger }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable style={styles.action} onPress={onPress}>
      <Ionicons name={icon} size={16} color={danger ? colors.red : colors.green700} />
      <Text style={[styles.actionText, danger && { color: colors.red }]}>{text}</Text>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  card: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 10 },
  name: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 6, paddingVertical: 8 },
  actionText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.green700 },
  link: { fontFamily: fonts.semibold, fontSize: 13, color: colors.green700 },
  note: { padding: 16, fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, textAlign: 'center', lineHeight: 18 },
}),
);
