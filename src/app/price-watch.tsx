import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Empty, Price } from '../components/ui';
import { minPrice, totalStock } from '../data/catalog';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { vnd } from '../utils/format';

export default function PriceWatchScreen() {
  const { state, dispatch, catalog } = useStore();
  if (state.priceWatch.length === 0)
    return (
      <Empty
        icon="notifications-outline"
        title="Chưa theo dõi sản phẩm nào"
        subtitle={'Bấm "Báo giảm giá" trong trang sản phẩm để nhận thông báo khi giá giảm hoặc có hàng lại.'}
      />
    );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 24 }}>
      {state.priceWatch.map((w) => {
        const p = catalog.getProduct(w.productId);
        if (!p) return null;
        const now = minPrice(p);
        const stock = totalStock(p);
        const diff = now - w.price;
        return (
          <Pressable key={w.productId} style={styles.row} onPress={() => router.push({ pathname: '/product/[id]', params: { id: p.id } })}>
            <Image source={p.images[0]} style={styles.img} contentFit="cover" />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.name} numberOfLines={2}>
                {p.name}
              </Text>
              <Price value={now} size={15} />
              <Text style={[styles.muted, diff < 0 && { color: colors.green700 }]}>
                {stock === 0 ? 'Đang hết hàng · sẽ báo khi có lại' : diff < 0 ? `Đã giảm ${vnd(-diff)} so với lúc theo dõi` : `Giá lúc theo dõi: ${vnd(w.price)}`}
              </Text>
            </View>
            <Pressable onPress={() => dispatch({ type: 'watch/toggle', productId: w.productId })} hitSlop={10}>
              <Ionicons name="notifications-off-outline" size={20} color={colors.ink3} />
            </Pressable>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, padding: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line, alignItems: 'center' },
  img: { width: 72, height: 72, borderRadius: 8 },
  name: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
}),
);
