import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProductCard } from '../../components/ProductCard';
import { ProductQA } from '../../components/ProductQA';
import { ProductVideo } from '../../components/ProductVideo';
import { CartButton, Countdown, Empty, flashSaleEnd, Price, Stars, Tag } from '../../components/ui';
import { SheetMode, VariantSheet } from '../../components/VariantSheet';
import { minOriginal, minPrice, unitPrice } from '../../data/catalog';
import { reviewKey, useStore } from '../../store/AppStore';
import { colors, fonts, radius, themed } from '../../theme';
import { compact, discountPercent, formatDate, ratingText, vnd } from '../../utils/format';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { state, dispatch, cartCount, catalog } = useStore();
  const watching = state.priceWatch.some((w) => w.productId === id);
  const { getShop, vouchers, deals } = catalog;
  const product = catalog.getProduct(id);
  const products = catalog.products;
  const [sheet, setSheet] = useState<SheetMode>(null);
  const [imgIndex, setImgIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const toast = useToast();
  const [flashEnd] = useState(flashSaleEnd);
  const [allReviews, setAllReviews] = useState(false);
  const exists = !!product;

  useEffect(() => {
    if (exists) dispatch({ type: 'viewed/add', productId: id });
  }, [dispatch, id, exists]);

  if (!product || product.hidden) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <Empty icon="alert-circle-outline" title={product?.hidden ? 'Sản phẩm đã ngừng bán' : 'Không tìm thấy sản phẩm'} action={{ title: 'Về trang chủ', onPress: () => router.replace('/') }} />
      </View>
    );
  }

  const shop = getShop(product.shopId)!;
  const price = minPrice(product);
  const original = minOriginal(product);
  const off = discountPercent(price, original);
  const liked = state.favorites.includes(product.id);
  const shopVouchers = vouchers.filter((v) => v.shopId === product.shopId);
  const shopDeals = deals.filter((d) => d.shopId === product.shopId).sort((a, b) => a.minQty - b.minQty);
  const pages = (product.video ? 1 : 0) + product.images.length;
  const similar = products.filter((p) => p.categoryId === product.categoryId && p.id !== product.id).slice(0, 6);
  const cardW = (width - 30) / 2;
  const shopProductCount = products.filter((p) => p.shopId === shop.id).length;
  const priceRange =
    product.variants.length > 1 ? `${vnd(price)} - ${vnd(Math.max(...product.variants.map((v) => unitPrice(product, v))))}` : null;

  const requireLogin = () => {
    if (!state.user) {
      router.push('/login');
      return true;
    }
    return false;
  };

  const onConfirm = (variantId: string, qty: number) => {
    const mode = sheet;
    setSheet(null);
    if (mode === 'buy') {
      if (requireLogin()) return;
      dispatch({ type: 'cart/buyNow', productId: product.id, variantId, qty });
      router.push('/checkout');
    } else {
      dispatch({ type: 'cart/add', productId: product.id, variantId, qty });
      toast.show('Đã thêm vào giỏ hàng');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 90 }}>
        {/* Ảnh */}
        <View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setImgIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          >
            {product.video ? <ProductVideo uri={product.video} size={width} /> : null}
            {product.images.map((src) => (
              <Image key={src} source={src} style={{ width, height: width }} contentFit="cover" />
            ))}
          </ScrollView>
          <View style={styles.imgCount}>
            <Text style={styles.imgCountText}>
              {product.video && imgIndex === 0 ? '▶ Video' : `${imgIndex + 1}/${pages}`}
            </Text>
          </View>
        </View>

        {/* Flash sale */}
        {product.flashSale ? (
          <View style={styles.flashBar}>
            <Text style={styles.flashText}>
              <Ionicons name="flash" size={16} /> FLASH SALE
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: colors.white, fontSize: 11, fontFamily: fonts.medium }}>Kết thúc sau</Text>
              <Countdown endsAt={flashEnd} compact />
            </View>
          </View>
        ) : null}

        {/* Giá + tên */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Price value={price} original={original} size={22} />
            {off > 0 ? <Tag text={`-${off}%`} tone="red" /> : null}
          </View>
          {priceRange ? <Text style={styles.range}>Khoảng giá: {priceRange}</Text> : null}
          <Text style={styles.name}>
            {shop.isMall ? <Text style={styles.mall}> Mall </Text> : null}
            {shop.isMall ? ' ' : ''}
            {product.name}
          </Text>
          <View style={styles.metaRow}>
            <Stars value={product.rating} />
            <Text style={styles.meta}>
              {ratingText(product.rating)} | {compact(product.ratingCount)} đánh giá | Đã bán {compact(product.sold)}
            </Text>
            <Pressable onPress={() => dispatch({ type: 'fav/toggle', productId: product.id })} hitSlop={10} style={{ marginLeft: 'auto' }}>
              <Ionicons name={liked ? 'heart' : 'heart-outline'} size={24} color={liked ? colors.red : colors.ink3} />
            </Pressable>
          </View>
        </View>

        {/* Voucher shop */}
        {shopVouchers.length ? (
          <Pressable style={[styles.card, styles.lineRow]} onPress={() => router.push('/vouchers')}>
            <Text style={styles.lineLabel}>Voucher của Shop</Text>
            <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
              {shopVouchers.slice(0, 2).map((v) => (
                <Tag key={v.id} tone="honey" text={v.type === 'percent' ? `Giảm ${v.value}%` : `Giảm ${vnd(v.value)}`} />
              ))}
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </Pressable>
        ) : null}

        {/* Combo mua nhiều */}
        {shopDeals.length ? (
          <Pressable style={[styles.card, styles.lineRow]} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: product.shopId } })}>
            <Text style={styles.lineLabel}>Mua nhiều giảm</Text>
            <View style={{ flexDirection: 'row', gap: 6, flex: 1, flexWrap: 'wrap' }}>
              {shopDeals.map((d) => (
                <Tag key={d.id} tone="honey" text={`Mua ${d.minQty} giảm ${d.percent}%`} />
              ))}
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </Pressable>
        ) : null}

        {/* Mua định kỳ + báo giảm giá */}
        <View style={[styles.card, { gap: 0, paddingVertical: 0 }]}>
          <Pressable style={styles.lineRow} onPress={() => router.push({ pathname: '/subscribe/[productId]', params: { productId: product.id } })}>
            <Text style={styles.lineLabel}>Mua định kỳ</Text>
            <Text style={styles.lineValue} numberOfLines={1}>
              <Ionicons name="repeat" size={14} color={colors.green700} /> Tự giao lại mỗi tuần / tháng, giảm thêm {state.settings.subscriptionDiscount}%
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </Pressable>
          <Pressable
            style={[styles.lineRow, { borderTopWidth: 1, borderColor: colors.line }]}
            onPress={() => dispatch({ type: 'watch/toggle', productId: product.id })}
          >
            <Text style={styles.lineLabel}>Báo giảm giá</Text>
            <Text style={styles.lineValue} numberOfLines={1}>
              {watching ? 'Đang theo dõi · sẽ báo khi giảm giá hoặc có hàng lại' : 'Nhận thông báo khi sản phẩm giảm giá'}
            </Text>
            <Ionicons name={watching ? 'notifications' : 'notifications-outline'} size={18} color={watching ? colors.honey : colors.ink3} />
          </Pressable>
        </View>

        {/* Phân loại + vận chuyển */}
        <View style={[styles.card, { gap: 0, paddingVertical: 0 }]}>
          <Pressable style={styles.lineRow} onPress={() => setSheet('cart')}>
            <Text style={styles.lineLabel}>Phân loại</Text>
            <Text style={styles.lineValue} numberOfLines={1}>
              {product.variants.length} loại: {product.variants.map((v) => v.name).join(', ')}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </Pressable>
          <View style={[styles.lineRow, { borderTopWidth: 1, borderColor: colors.line }]}>
            <Text style={styles.lineLabel}>Vận chuyển</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.lineValue}>
                <Ionicons name="car-outline" size={14} color={colors.green700} /> Gửi từ {product.location}
              </Text>
              <Text style={[styles.lineValue, { color: colors.green700, marginTop: 2 }]}>
                Miễn phí vận chuyển cho đơn từ {vnd(state.settings.freeshipThreshold)}
              </Text>
            </View>
          </View>
          <View style={[styles.lineRow, { borderTopWidth: 1, borderColor: colors.line }]}>
            <Text style={styles.lineLabel}>Đảm bảo</Text>
            <Text style={styles.lineValue}>Đổi trả 7 ngày · Hàng chính hãng · Kiểm tra khi nhận</Text>
          </View>
        </View>

        {/* Shop */}
        <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
          <Image source={shop.logo} style={styles.shopLogo} contentFit="contain" />
          <View style={{ flex: 1 }}>
            <Text style={styles.shopName}>{shop.name}</Text>
            <Text style={styles.meta}>
              {shop.location} · {shopProductCount} sản phẩm · ★ {ratingText(shop.rating)}
            </Text>
          </View>
          <Pressable style={styles.shopBtn} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: shop.id } })}>
            <Text style={styles.shopBtnText}>Xem Shop</Text>
          </Pressable>
        </View>

        {/* Mô tả */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Mô tả sản phẩm</Text>
          <Text style={styles.desc} numberOfLines={expanded ? undefined : 4}>
            {product.description}
            {'\n\n'}• Thương hiệu: VHFresh{'\n'}• Xuất xứ: Việt Nam{'\n'}• Phân loại: {product.variants.map((v) => v.name).join(', ')}
            {'\n'}• Bảo quản: nơi khô ráo, thoáng mát, tránh ánh nắng trực tiếp.
          </Text>
          <Pressable onPress={() => setExpanded(!expanded)}>
            <Text style={styles.more}>{expanded ? 'Thu gọn ▲' : 'Xem thêm ▼'}</Text>
          </Pressable>
        </View>

        {/* Đánh giá */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={styles.sectionTitle}>Đánh giá sản phẩm</Text>
            <Text style={styles.meta}>
              ★ {product.rating ? `${product.rating.toFixed(1)}/5` : 'Mới'} ({compact(product.ratingCount)})
            </Text>
          </View>
          {product.reviews.length === 0 ? <Text style={styles.meta}>Chưa có đánh giá nào.</Text> : null}
          {(allReviews ? product.reviews : product.reviews.slice(0, 3)).map((r, i) => (
            <View key={i} style={styles.review}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.avatar}>
                  <Ionicons name="person" size={14} color={colors.white} />
                </View>
                <Text style={[styles.reviewUser, { flex: 1 }]}>{r.user}</Text>
                <Pressable hitSlop={8} accessibilityLabel="Báo cáo đánh giá" onPress={() => router.push({ pathname: '/report', params: { target: 'review', id: reviewKey(product.id, r), name: r.user } })}>
                  <Ionicons name="flag-outline" size={15} color={colors.ink3} />
                </Pressable>
              </View>
              <Stars value={r.rating} />
              <Text style={styles.meta}>
                {r.at ? formatDate(r.at) : `${r.daysAgo} ngày trước`} | Phân loại: {r.variant}
              </Text>
              {r.text ? <Text style={styles.reviewText}>{r.text}</Text> : null}
              {r.images?.length ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {r.images.map((img) => (
                    <Image key={img} source={img} style={styles.reviewImg} contentFit="cover" />
                  ))}
                </View>
              ) : null}
              {r.sellerReply ? (
                <View style={styles.sellerReply}>
                  <Text style={styles.sellerReplyLabel}>Phản hồi của Người bán</Text>
                  <Text style={styles.reviewText}>{r.sellerReply}</Text>
                </View>
              ) : null}
            </View>
          ))}
          {product.reviews.length > 3 ? (
            <Pressable onPress={() => setAllReviews(!allReviews)}>
              <Text style={styles.more}>{allReviews ? 'Thu gọn ▲' : `Xem tất cả ${product.reviews.length} đánh giá ▼`}</Text>
            </Pressable>
          ) : null}
        </View>

        <ProductQA productId={product.id} />

        {/* Tương tự */}
        {similar.length ? (
          <View style={{ marginTop: 10 }}>
            <Text style={[styles.sectionTitle, { paddingHorizontal: 12, marginBottom: 10 }]}>Sản phẩm tương tự</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 10 }}>
              {similar.map((p) => (
                <ProductCard key={p.id} product={p} width={cardW} />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Nút nổi trên cùng */}
      <View style={[styles.topBar, { top: insets.top + 6 }]}>
        <Pressable style={styles.roundBtn} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
          <Ionicons name="arrow-back" size={22} color={colors.white} />
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            style={styles.roundBtn}
            onPress={() =>
              Share.share({
                message: `${product.name} – chỉ từ ${vnd(price)} tại VHFresh 🌱\nhttps://vhfresh.com.vn/san-pham/${product.id}`,
              }).catch(() => {})
            }
          >
            <Ionicons name="share-social-outline" size={20} color={colors.white} />
          </Pressable>
          <Pressable
            style={styles.roundBtn}
            onPress={() => router.push({ pathname: '/qr', params: { target: 'product', id: product.id } })}
            accessibilityLabel="Mã QR của sản phẩm"
          >
            <Ionicons name="qr-code-outline" size={18} color={colors.white} />
          </Pressable>
          <Pressable style={styles.roundBtn} onPress={() => router.push({ pathname: '/report', params: { target: 'product', id: product.id } })}>
            <Ionicons name="flag-outline" size={18} color={colors.white} />
          </Pressable>
          <View style={styles.roundBtn}>
            <CartButton count={cartCount} color={colors.white} />
          </View>
        </View>
      </View>

      {/* Thanh dưới */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom }]}>
        <Pressable style={styles.bottomIcon} onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: shop.id, productId: product.id } })}>
          <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.green700} />
          <Text style={styles.bottomIconText}>Chat ngay</Text>
        </Pressable>
        <View style={styles.divider} />
        <Pressable style={styles.bottomIcon} onPress={() => setSheet('cart')}>
          <Ionicons name="cart-outline" size={22} color={colors.green700} />
          <Text style={styles.bottomIconText}>Thêm vào giỏ</Text>
        </Pressable>
        <Pressable style={styles.buyNow} onPress={() => setSheet('buy')}>
          <Text style={styles.buyNowText}>Mua ngay</Text>
          <Text style={styles.buyNowSub}>{vnd(price)}</Text>
        </Pressable>
      </View>

      <VariantSheet key={sheet ?? 'closed'} product={product} mode={sheet} onClose={() => setSheet(null)} onConfirm={onConfirm} />
      {toast.node}
    </View>
  );
}

function useToast() {
  const [opacity] = useState(() => new Animated.Value(0));
  const [text, setText] = useState('');
  const show = (t: string) => {
    setText(t);
    Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(1200),
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  };
  const node = (
    <Animated.View pointerEvents="none" style={[styles.toast, { opacity }]}>
      <Ionicons name="checkmark-circle" size={40} color={colors.white} />
      <Text style={styles.toastText}>{text}</Text>
    </Animated.View>
  );
  return { show, node };
}

const styles = themed(() =>
  StyleSheet.create({
  imgCount: { position: 'absolute', right: 12, bottom: 12, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  imgCountText: { color: colors.white, fontFamily: fonts.medium, fontSize: 12 },
  flashBar: { backgroundColor: colors.fillHoney, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  flashText: { color: colors.white, fontFamily: fonts.bold, fontSize: 15, fontStyle: 'italic' },
  card: { backgroundColor: colors.surface, marginTop: 8, padding: 12, gap: 6 },
  range: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  name: { fontFamily: fonts.medium, fontSize: 16, color: colors.ink, lineHeight: 22 },
  mall: { backgroundColor: colors.fill700, color: colors.white, fontFamily: fonts.bold, fontSize: 11 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  lineLabel: { width: 92, fontFamily: fonts.regular, fontSize: 13, color: colors.ink3 },
  lineValue: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  shopLogo: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.line },
  shopName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  shopBtn: { borderWidth: 1, borderColor: colors.green700, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 6 },
  shopBtnText: { color: colors.green700, fontFamily: fonts.medium, fontSize: 13 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.green800 },
  desc: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2, lineHeight: 21 },
  more: { color: colors.green700, fontFamily: fonts.medium, fontSize: 13, textAlign: 'center', paddingTop: 6 },
  review: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 10, marginTop: 6, gap: 4 },
  avatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.fill500, alignItems: 'center', justifyContent: 'center' },
  reviewUser: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  reviewText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink, lineHeight: 20 },
  reviewImg: { width: 72, height: 72, borderRadius: 6 },
  sellerReply: { backgroundColor: colors.cream2, borderRadius: 6, padding: 8, marginTop: 4 },
  sellerReplyLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.green800, marginBottom: 2 },
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  roundBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line },
  bottomIcon: { width: 86, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, backgroundColor: colors.green50 },
  bottomIconText: { fontFamily: fonts.regular, fontSize: 10, color: colors.green800, marginTop: 2 },
  divider: { width: 1, backgroundColor: colors.line },
  buyNow: { flex: 1, backgroundColor: colors.fill700, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  buyNowText: { color: colors.white, fontFamily: fonts.bold, fontSize: 15 },
  buyNowSub: { color: colors.onFill, fontFamily: fonts.regular, fontSize: 11 },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    top: '40%',
    backgroundColor: 'rgba(20,61,30,0.85)',
    borderRadius: radius.md,
    padding: 20,
    alignItems: 'center',
    gap: 8,
    minWidth: 180,
  },
  toastText: { color: colors.white, fontFamily: fonts.medium, fontSize: 14 },
}),
);
