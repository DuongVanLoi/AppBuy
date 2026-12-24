import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ProductCard } from '../../components/ProductCard';
import { Empty, Tag } from '../../components/ui';
import { categories, getShop, minPrice, vouchers } from '../../data/catalog';
import { useStore } from '../../store/AppStore';
import { colors, fonts } from '../../theme';
import { compact, vnd } from '../../utils/format';

export default function ShopScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const { state, dispatch, catalog } = useStore();
  const products = catalog.products;
  const [tab, setTab] = useState<'shop' | 'products' | 'categories'>('shop');
  const [cat, setCat] = useState<string | null>(null);
  const shop = getShop(id);

  const items = useMemo(() => products.filter((p) => p.shopId === id), [id, products]);
  if (!shop) return <Empty icon="storefront-outline" title="Không tìm thấy shop" />;

  const following = state.followedShops.includes(shop.id);
  const shopVouchers = vouchers.filter((v) => v.shopId === shop.id);
  const shopCats = categories.filter((c) => items.some((p) => p.categoryId === c.id));
  const cardW = (width - 28) / 2;
  const list =
    tab === 'products'
      ? [...items].sort((a, b) => minPrice(a) - minPrice(b))
      : tab === 'categories' && cat
        ? items.filter((p) => p.categoryId === cat)
        : [...items].sort((a, b) => b.sold - a.sold);

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: shop.name }} />
      <FlatList
        data={tab === 'categories' && !cat ? [] : list}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 8, paddingHorizontal: 10 }}
        contentContainerStyle={{ gap: 8, paddingBottom: 24 }}
        renderItem={({ item }) => <ProductCard product={item} width={cardW} />}
        ListHeaderComponent={
          <View>
            <View style={styles.hero}>
              <Image source={shop.logo} style={styles.logo} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {shop.isMall ? <Tag text="Mall" tone="honey" /> : null}
                  <Text style={styles.name} numberOfLines={1}>
                    {shop.name}
                  </Text>
                </View>
                <Text style={styles.meta}>
                  ★ {shop.rating} · {compact(shop.followers + (following ? 1 : 0))} người theo dõi
                </Text>
                <Text style={styles.meta}>
                  Phản hồi {shop.responseRate}% · {shop.location}
                </Text>
              </View>
              <View style={{ gap: 6 }}>
                <Pressable style={[styles.btn, following && styles.btnOn]} onPress={() => dispatch({ type: 'shop/follow', shopId: shop.id })}>
                  <Text style={[styles.btnText, following && { color: colors.green700 }]}>{following ? 'Đang theo dõi' : '+ Theo dõi'}</Text>
                </Pressable>
                <Pressable style={styles.btn} onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: shop.id } })}>
                  <Text style={styles.btnText}>
                    <Ionicons name="chatbubble-outline" size={12} /> Chat
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.tabs}>
              {(
                [
                  ['shop', 'Shop'],
                  ['products', 'Sản phẩm'],
                  ['categories', 'Danh mục'],
                ] as const
              ).map(([k, label]) => (
                <Pressable key={k} style={[styles.tab, tab === k && styles.tabActive]} onPress={() => setTab(k)}>
                  <Text style={[styles.tabText, tab === k && { color: colors.green700, fontFamily: fonts.semibold }]}>{label}</Text>
                </Pressable>
              ))}
            </View>

            {tab === 'shop' ? (
              <View>
                {shopVouchers.length ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 10 }}>
                    {shopVouchers.map((v) => {
                      const saved = state.savedVouchers.includes(v.id);
                      return (
                        <View key={v.id} style={styles.voucher}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.vTitle}>{v.type === 'percent' ? `Giảm ${v.value}%` : `Giảm ${vnd(v.value)}`}</Text>
                            <Text style={styles.vSub}>Đơn từ {vnd(v.minOrder)}</Text>
                          </View>
                          <Pressable disabled={saved} onPress={() => dispatch({ type: 'voucher/save', id: v.id })} style={[styles.vBtn, saved && { backgroundColor: colors.line }]}>
                            <Text style={styles.vBtnText}>{saved ? 'Đã lưu' : 'Lưu'}</Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </ScrollView>
                ) : null}
                <Text style={styles.desc}>{shop.description}</Text>
                <Text style={styles.section}>Bán chạy nhất</Text>
              </View>
            ) : null}

            {tab === 'categories' ? (
              <View style={{ backgroundColor: colors.white, marginBottom: 8 }}>
                {shopCats.map((c) => (
                  <Pressable key={c.id} style={styles.catRow} onPress={() => setCat(cat === c.id ? null : c.id)}>
                    <Text style={[styles.catText, cat === c.id && { color: colors.green700, fontFamily: fonts.semibold }]}>{c.name}</Text>
                    <Text style={styles.meta}>{items.filter((p) => p.categoryId === c.id).length}</Text>
                    <Ionicons name={cat === c.id ? 'chevron-down' : 'chevron-forward'} size={16} color={colors.ink3} />
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={{ height: 8 }} />
            )}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: colors.green800 },
  logo: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white },
  name: { fontFamily: fonts.bold, fontSize: 16, color: colors.white, flexShrink: 1 },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.green100, marginTop: 2 },
  btn: { borderWidth: 1, borderColor: colors.white, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 4, alignItems: 'center' },
  btnOn: { backgroundColor: colors.white },
  btnText: { fontFamily: fonts.medium, fontSize: 12, color: colors.white },
  tabs: { flexDirection: 'row', backgroundColor: colors.white, borderBottomWidth: 1, borderColor: colors.line },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderColor: 'transparent' },
  tabActive: { borderColor: colors.green700 },
  tabText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2 },
  voucher: { width: 200, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.honey50, borderWidth: 1, borderColor: colors.honey, borderRadius: 6, padding: 10 },
  vTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.honey },
  vSub: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink2 },
  vBtn: { backgroundColor: colors.honey, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 4 },
  vBtnText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 12 },
  desc: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2, backgroundColor: colors.white, padding: 12, lineHeight: 20 },
  section: { fontFamily: fonts.bold, fontSize: 15, color: colors.green800, paddingHorizontal: 12, paddingTop: 14 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14, borderBottomWidth: 1, borderColor: colors.line },
  catText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
});
