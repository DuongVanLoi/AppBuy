import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ProductCard } from '../components/ProductCard';
import { Empty, Tag } from '../components/ui';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { compact, ratingText } from '../utils/format';

/** Các shop đang theo dõi + bảng tin: sản phẩm mới và voucher của các shop đó. */
export default function FollowingScreen() {
  const { state, dispatch, catalog } = useStore();
  const { width } = useWindowDimensions();
  const shops = state.followedShops.map((id) => catalog.getShop(id)).filter((s): s is NonNullable<typeof s> => !!s);

  if (!shops.length) {
    return (
      <Empty
        icon="storefront-outline"
        title="Bạn chưa theo dõi shop nào"
        subtitle="Theo dõi shop để nhận voucher riêng và cập nhật sản phẩm mới."
        action={{ title: 'Khám phá VHFresh Mall', onPress: () => router.replace('/mall') }}
      />
    );
  }
  const ids = new Set(shops.map((s) => s.id));
  const feedVouchers = catalog.vouchers.filter((v) => v.shopId && ids.has(v.shopId));
  // Bảng tin: sản phẩm mới đăng trước, sau đó sản phẩm bán chạy của các shop đang theo dõi
  const feed = catalog.products
    .filter((p) => ids.has(p.shopId))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0) || b.sold - a.sold)
    .slice(0, 12);
  const cardW = (width - 30) / 2;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      {shops.map((s) => (
        <Pressable key={s.id} style={styles.shop} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: s.id } })}>
          <Image source={s.logo} style={styles.logo} contentFit="contain" />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {s.isMall ? <Tag text="Mall" /> : null}
              <Text style={styles.name} numberOfLines={1}>
                {s.name}
              </Text>
            </View>
            <Text style={styles.meta}>
              ★ {ratingText(s.rating)} · {compact(s.followers)} người theo dõi · {catalog.products.filter((p) => p.shopId === s.id).length} sản phẩm
            </Text>
          </View>
          <Pressable style={styles.unfollow} onPress={() => dispatch({ type: 'shop/follow', shopId: s.id })} hitSlop={6}>
            <Text style={styles.unfollowText}>Bỏ theo dõi</Text>
          </Pressable>
        </Pressable>
      ))}

      {feedVouchers.length ? (
        <View style={styles.block}>
          <Text style={styles.title}>Voucher từ shop bạn theo dõi</Text>
          {feedVouchers.map((v) => {
            const saved = state.savedVouchers.includes(v.id);
            return (
              <View key={v.id} style={styles.voucher}>
                <Ionicons name="ticket-outline" size={18} color={colors.honey} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.vTitle}>{v.title}</Text>
                  <Text style={styles.meta}>
                    {catalog.getShop(v.shopId!)?.name} · {v.code}
                  </Text>
                </View>
                <Pressable disabled={saved} onPress={() => dispatch({ type: 'voucher/save', id: v.id })} style={[styles.save, saved && { opacity: 0.5 }]}>
                  <Text style={styles.saveText}>{saved ? 'Đã lưu' : 'Lưu'}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      <Text style={[styles.title, { padding: 12 }]}>Mới từ shop bạn theo dõi</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 10 }}>
        {feed.map((p) => (
          <ProductCard key={p.id} product={p} width={cardW} />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  shop: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, padding: 12, borderBottomWidth: 1, borderColor: colors.line },
  logo: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.line },
  name: { flexShrink: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  unfollow: { borderWidth: 1, borderColor: colors.line, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5 },
  unfollowText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  block: { backgroundColor: colors.surface, marginTop: 10, padding: 12, gap: 8 },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.green800 },
  voucher: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.honey50, backgroundColor: colors.honey50, borderRadius: 8, padding: 10 },
  vTitle: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  save: { backgroundColor: colors.fillHoney, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 5 },
  saveText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.white },
}),
);
