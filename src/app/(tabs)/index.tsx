import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { SearchHeader } from '../../components/HomeHeader';
import { ProductCard } from '../../components/ProductCard';
import { Countdown, flashSaleEnd, Price } from '../../components/ui';
import { banners, categories } from '../../data/catalog';
import { useCatalog, useStore } from '../../store/AppStore';
import { colors, fonts, radius, shadow, themed } from '../../theme';
import { ratingText, vnd } from '../../utils/format';
import { recommend } from '../../utils/recommend';

const GAP = 8;
const PAD = 10;

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const cardW = (width - PAD * 2 - GAP) / 2;
  const [feedTab, setFeedTab] = useState<'suggest' | 'best' | 'new'>('suggest');
  const { products } = useCatalog();
  const { state } = useStore();
  const { recentlyViewed, favorites, followedShops } = state;
  const personal = recentlyViewed.length > 0 || favorites.length > 0;

  const feed = useMemo(() => {
    const list = [...products];
    if (feedTab === 'best') return list.sort((a, b) => b.sold - a.sold);
    if (feedTab === 'new') return list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0) || Number(!!b.tags?.includes('new')) - Number(!!a.tags?.includes('new')));
    return recommend(list, { viewed: recentlyViewed, favorites, followed: followedShops });
  }, [feedTab, products, recentlyViewed, favorites, followedShops]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SearchHeader />
      <FlatList
        data={feed}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: GAP, paddingHorizontal: PAD }}
        contentContainerStyle={{ gap: GAP, paddingBottom: 24 }}
        renderItem={({ item }) => <ProductCard product={item} width={cardW} />}
        ListHeaderComponent={
          <View style={{ gap: 0, marginBottom: 2 }}>
            <BannerCarousel width={width} />
            <QuickActions />
            <CategoryStrip />
            <VoucherStrip />
            <FlashSale />
            <MallShops />
            <View style={styles.feedTabs}>
              {(
                [
                  ['suggest', personal ? 'Dành cho bạn' : 'Gợi ý hôm nay'],
                  ['best', 'Bán chạy'],
                  ['new', 'Hàng mới'],
                ] as const
              ).map(([k, label]) => (
                <Pressable key={k} onPress={() => setFeedTab(k)} style={[styles.feedTab, feedTab === k && styles.feedTabActive]}>
                  <Text style={[styles.feedTabText, feedTab === k && { color: colors.green700, fontFamily: fonts.bold }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        }
      />
    </View>
  );
}

function BannerCarousel({ width }: { width: number }) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(0);
  const w = width - 20;

  useEffect(() => {
    const t = setInterval(() => {
      setIndex((i) => {
        const next = (i + 1) % banners.length;
        ref.current?.scrollTo({ x: next * w, animated: true });
        return next;
      });
    }, 4000);
    return () => clearInterval(t);
  }, [w]);

  return (
    <View style={{ backgroundColor: colors.fill700, paddingBottom: 12 }}>
      <View style={{ marginHorizontal: 10, borderRadius: radius.md, overflow: 'hidden' }}>
        <ScrollView
          ref={ref}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / w))}
        >
          {banners.map((b) => (
            <Pressable key={b.id} onPress={() => router.push('/vouchers')} style={[styles.banner, { width: w, backgroundColor: b.bg }]}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.bannerTitle}>{b.title}</Text>
                <Text style={styles.bannerAccent}>{b.accent}</Text>
                <Text style={styles.bannerSub}>{b.subtitle}</Text>
                <View style={styles.bannerBtn}>
                  <Text style={styles.bannerBtnText}>Mua ngay →</Text>
                </View>
              </View>
              <Image source={b.image} style={styles.bannerImg} contentFit="cover" />
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.dots}>
          {banners.map((b, i) => (
            <View key={b.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      </View>
    </View>
  );
}

function QuickActions() {
  const items = [
    { icon: 'flash' as const, label: 'Flash Sale', color: colors.honey, onPress: () => router.push('/flash-sale') },
    { icon: 'ticket' as const, label: 'Mã giảm giá', color: colors.green700, onPress: () => router.push('/vouchers') },
    { icon: 'car' as const, label: 'Freeship', color: colors.green600, onPress: () => router.push('/search?tag=freeship') },
    { icon: 'storefront' as const, label: 'VHFresh Mall', color: colors.green800, onPress: () => router.push('/mall') },
    { icon: 'logo-bitcoin' as const, label: 'Nhận Xu', color: colors.honey, onPress: () => router.push('/coins') },
    { icon: 'gift' as const, label: 'Vòng quay', color: colors.green700, onPress: () => router.push('/lucky-wheel') },
  ];
  return (
    <View style={styles.quick}>
      {items.map((it) => (
        <Pressable key={it.label} onPress={it.onPress} style={styles.quickItem}>
          <View style={[styles.quickIcon, { backgroundColor: it.color + '1A' }]}>
            <Ionicons name={it.icon} size={22} color={it.color} />
          </View>
          <Text style={styles.quickText} numberOfLines={2}>
            {it.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function CategoryStrip() {
  return (
    <View style={styles.block}>
      <Text style={styles.blockTitle}>DANH MỤC</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8 }}>
        {categories.map((c) => (
          <Pressable key={c.id} style={styles.cat} onPress={() => router.push({ pathname: '/search', params: { category: c.id } })}>
            <View style={styles.catIcon}>
              <Ionicons name={c.icon as never} size={26} color={colors.green700} />
            </View>
            <Text style={styles.catText} numberOfLines={2}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function VoucherStrip() {
  const { state, dispatch } = useStore();
  const { vouchers } = useCatalog();
  const platform = vouchers.filter((v) => !v.shopId);
  return (
    <View style={styles.block}>
      <View style={styles.blockHead}>
        <Text style={styles.blockTitle}>VOUCHER CHO BẠN</Text>
        <Pressable onPress={() => router.push('/vouchers')}>
          <Text style={styles.more}>Xem tất cả ›</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, gap: 8 }}>
        {platform.map((v) => {
          const saved = state.savedVouchers.includes(v.id);
          return (
            <View key={v.id} style={styles.voucher}>
              <View style={styles.voucherLeft}>
                <Ionicons name={v.type === 'freeship' ? 'car' : 'pricetag'} size={20} color={colors.white} />
              </View>
              <View style={{ flex: 1, padding: 8 }}>
                <Text style={styles.voucherTitle} numberOfLines={1}>
                  {v.title}
                </Text>
                <Text style={styles.voucherSub}>Đơn tối thiểu {vnd(v.minOrder)}</Text>
                <Pressable
                  onPress={() => dispatch({ type: 'voucher/save', id: v.id })}
                  disabled={saved}
                  style={[styles.voucherBtn, saved && { backgroundColor: colors.green50 }]}
                >
                  <Text style={[styles.voucherBtnText, saved && { color: colors.green700 }]}>{saved ? 'Đã lưu' : 'Lưu'}</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function FlashSale() {
  const { products } = useCatalog();
  const items = products.filter((p) => p.flashSale);
  const [end] = useState(flashSaleEnd);
  if (!items.length) return null;
  return (
    <View style={styles.block}>
      <View style={styles.blockHead}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={styles.flashTitle}>
            <Ionicons name="flash" size={18} color={colors.honey} /> FLASH SALE
          </Text>
          <Countdown endsAt={end} />
        </View>
        <Pressable onPress={() => router.push('/flash-sale')}>
          <Text style={styles.more}>Xem tất cả ›</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, gap: 10 }}>
        {items.map((p) => {
          const fs = p.flashSale!;
          const soldPct = 1 - fs.stockLeft / fs.total;
          return (
            <Pressable key={p.id} style={{ width: 112 }} onPress={() => router.push({ pathname: '/product/[id]', params: { id: p.id } })}>
              <Image source={p.images[0]} style={{ width: 112, height: 112, borderRadius: 8 }} contentFit="cover" />
              <View style={{ alignItems: 'center', marginTop: 6 }}>
                <Price value={fs.price} size={14} />
              </View>
              <View style={styles.progress}>
                <View style={[styles.progressFill, { width: `${Math.max(12, soldPct * 100)}%` }]} />
                <Text style={styles.progressText}>{fs.stockLeft < 20 ? 'Sắp cháy hàng' : `Đã bán ${fs.total - fs.stockLeft}`}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function MallShops() {
  const { shops } = useCatalog();
  return (
    <View style={styles.block}>
      <View style={styles.blockHead}>
        <Text style={styles.blockTitle}>SHOP NỔI BẬT</Text>
        <Pressable onPress={() => router.push('/mall')}>
          <Text style={styles.more}>Xem tất cả ›</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, gap: 10 }}>
        {shops.map((s) => (
          <Pressable key={s.id} style={styles.shopCard} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: s.id } })}>
            <Image source={s.logo} style={styles.shopLogo} contentFit="contain" />
            <Text style={styles.shopName} numberOfLines={1}>
              {s.name}
            </Text>
            <Text style={styles.shopMeta}>
              ★ {ratingText(s.rating)} · {s.isMall ? 'Mall' : 'Đối tác'}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  banner: { height: 150, flexDirection: 'row', alignItems: 'center', padding: 14 },
  bannerTitle: { fontFamily: fonts.serif, fontSize: 18, color: colors.fill900 }, // nền banner luôn sáng nên chữ luôn đậm
  bannerAccent: { fontFamily: fonts.serifItalic, fontSize: 20, color: colors.fill600 },
  bannerSub: { fontFamily: fonts.regular, fontSize: 12, color: '#4b574b', marginTop: 4 },
  bannerBtn: { marginTop: 10, alignSelf: 'flex-start', backgroundColor: colors.fill700, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  bannerBtnText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 12 },
  bannerImg: { width: 118, height: 118, borderRadius: 12 },
  dots: { position: 'absolute', bottom: 8, alignSelf: 'center', flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green100 },
  dotActive: { width: 16, backgroundColor: colors.fill700 },
  quick: { flexDirection: 'row', backgroundColor: colors.surface, paddingVertical: 12, paddingHorizontal: 4 },
  quickItem: { flex: 1, alignItems: 'center', gap: 6 },
  quickIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  quickText: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink, textAlign: 'center' },
  block: { backgroundColor: colors.surface, marginTop: 8, paddingVertical: 12 },
  blockHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 12, marginBottom: 10 },
  blockTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.green800, paddingHorizontal: 12, marginBottom: 0 },
  more: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink3 },
  cat: { width: 78, alignItems: 'center', gap: 6, marginTop: 10 },
  catIcon: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.green50, alignItems: 'center', justifyContent: 'center' },
  catText: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink, textAlign: 'center' },
  voucher: { width: 230, flexDirection: 'row', borderWidth: 1, borderColor: colors.honey, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.honey50 },
  voucherLeft: { width: 50, backgroundColor: colors.fillHoney, alignItems: 'center', justifyContent: 'center' },
  voucherTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  voucherSub: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2 },
  voucherBtn: { alignSelf: 'flex-end', backgroundColor: colors.fillHoney, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 3, marginTop: 4 },
  voucherBtnText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 12 },
  flashTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.honey, paddingLeft: 12, fontStyle: 'italic' },
  progress: { height: 16, borderRadius: 8, backgroundColor: colors.honey50, marginTop: 6, overflow: 'hidden', justifyContent: 'center' },
  progressFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.fillHoney },
  progressText: { textAlign: 'center', fontSize: 9, color: colors.white, fontFamily: fonts.bold, textShadowColor: 'rgba(0,0,0,0.25)', textShadowRadius: 2 },
  shopCard: { width: 120, alignItems: 'center', padding: 10, borderRadius: radius.sm, backgroundColor: colors.cream, borderWidth: 1, borderColor: colors.line },
  shopLogo: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.white, ...shadow },
  shopName: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink, marginTop: 8 },
  shopMeta: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2 },
  feedTabs: { flexDirection: 'row', backgroundColor: colors.surface, marginTop: 8, marginBottom: 8, borderBottomWidth: 1, borderColor: colors.line },
  feedTab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderColor: 'transparent' },
  feedTabActive: { borderColor: colors.green700 },
  feedTabText: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink2 },
}),
);
