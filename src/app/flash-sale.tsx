import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isRemote } from '../backend/client';
import { Countdown, Empty, Price } from '../components/ui';
import { listPrice, platformFlashPicks } from '../data/catalog';
import type { FlashEntry, Product } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { slotsFrom } from '../utils/flash';

type Row = { product: Product; price: number; total: number; sold: number };

export default function FlashSaleScreen() {
  const { state, dispatch, catalog } = useStore();
  const slots = useMemo(() => slotsFrom(catalog.now, 4), [catalog.now]);
  const [picked, setPicked] = useState<string | null>(null);
  const slot = slots.find((s) => s.key === picked) ?? slots[0];

  const rows: Row[] = useMemo(() => {
    const visible = new Map(catalog.products.map((p) => [p.id, p]));
    if (slot.live) {
      // Khung đang diễn ra: giá Flash Sale đã được áp trực tiếp vào sản phẩm
      return catalog.products
        .filter((p) => p.flashSale)
        .map((p) => ({ product: p, price: p.flashSale!.price, total: p.flashSale!.total, sold: p.flashSale!.total - p.flashSale!.stockLeft }));
    }
    const entries: FlashEntry[] = [...(isRemote ? [] : platformFlashPicks(slot.key)), ...state.flashEntries.filter((e) => e.slot === slot.key)];
    const seen = new Set<string>();
    return entries.flatMap((e) => {
      const p = visible.get(e.productId);
      if (!p || seen.has(p.id)) return [];
      seen.add(p.id);
      return [{ product: p, price: e.price, total: e.total, sold: 0 }];
    });
  }, [slot, catalog.products, state.flashEntries]);

  const reminded = (productId: string) => state.flashReminders.some((r) => r.productId === productId && r.slot === slot.key);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.slots}>
        {slots.map((s) => {
          const on = s.key === slot.key;
          return (
            <Pressable key={s.key} style={[styles.slot, on && styles.slotOn]} onPress={() => setPicked(s.key)}>
              <Text style={[styles.slotTime, on && { color: colors.white }]}>{s.label}</Text>
              <Text style={[styles.slotState, on && { color: colors.white }]}>{s.live ? 'Đang diễn ra' : 'Sắp diễn ra'}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.bar}>
        <Ionicons name="flash" size={16} color={colors.honey} />
        <Text style={styles.barText}>{slot.live ? 'Kết thúc sau' : 'Bắt đầu sau'}</Text>
        <Countdown endsAt={slot.live ? slot.end : slot.start} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {rows.length === 0 ? <Empty icon="flash-outline" title="Chưa có sản phẩm trong khung giờ này" /> : null}
        {rows.map(({ product: p, price, total, sold }) => {
          const original = listPrice(p.variants[0]);
          const pct = Math.round((1 - price / original) * 100);
          const soldPct = total ? sold / total : 0;
          return (
            <Pressable key={p.id} style={styles.row} onPress={() => router.push({ pathname: '/product/[id]', params: { id: p.id } })}>
              <View>
                <Image source={p.images[0]} style={styles.img} contentFit="cover" />
                {pct > 0 ? (
                  <View style={styles.off}>
                    <Text style={styles.offText}>-{pct}%</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.name} numberOfLines={2}>
                  {p.name}
                </Text>
                <Price value={price} original={original} size={16} />
                {slot.live ? (
                  <View style={styles.progress}>
                    <View style={[styles.progressFill, { width: `${Math.max(10, soldPct * 100)}%` }]} />
                    <Text style={styles.progressText}>{total - sold < 20 ? 'Sắp cháy hàng' : `Đã bán ${sold}`}</Text>
                  </View>
                ) : (
                  <Text style={styles.muted}>Số lượng: {total} sản phẩm</Text>
                )}
              </View>
              {slot.live ? (
                <View style={styles.buy}>
                  <Text style={styles.buyText}>Mua ngay</Text>
                </View>
              ) : (
                <Pressable
                  style={[styles.remind, reminded(p.id) && styles.remindOn]}
                  onPress={() => dispatch({ type: 'flash/remind', productId: p.id, slot: slot.key })}
                >
                  <Text style={[styles.remindText, reminded(p.id) && { color: colors.ink3 }]}>{reminded(p.id) ? 'Đã đặt nhắc' : 'Nhắc tôi'}</Text>
                </Pressable>
              )}
            </Pressable>
          );
        })}
        {!slot.live ? <Text style={styles.note}>Bấm &quot;Nhắc tôi&quot;, VHFresh sẽ gửi thông báo khi khung giờ bắt đầu.</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  slots: { flexDirection: 'row', backgroundColor: colors.fill800 },
  slot: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  slotOn: { backgroundColor: colors.fillHoney },
  slotTime: { fontFamily: fonts.bold, fontSize: 16, color: colors.onFill },
  slotState: { fontFamily: fonts.regular, fontSize: 11, color: colors.onFill },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line },
  barText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  row: { flexDirection: 'row', gap: 10, padding: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line, alignItems: 'center' },
  img: { width: 96, height: 96, borderRadius: 8 },
  off: { position: 'absolute', top: 0, right: 0, backgroundColor: colors.fillHoney, paddingHorizontal: 5, paddingVertical: 2, borderBottomLeftRadius: 6, borderTopRightRadius: 8 },
  offText: { fontFamily: fonts.bold, fontSize: 11, color: colors.white },
  name: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  progress: { height: 16, borderRadius: 8, backgroundColor: colors.honey50, justifyContent: 'center', overflow: 'hidden', maxWidth: 160 },
  progressFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.fillHoney },
  progressText: { textAlign: 'center', fontFamily: fonts.semibold, fontSize: 10, color: colors.white },
  buy: { backgroundColor: colors.fillHoney, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8 },
  buyText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.white },
  remind: { borderWidth: 1, borderColor: colors.green700, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8 },
  remindOn: { borderColor: colors.line, backgroundColor: colors.bg },
  remindText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.green700 },
  note: { textAlign: 'center', padding: 16, fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
}),
);
