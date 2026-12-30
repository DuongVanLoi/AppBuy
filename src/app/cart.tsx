import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Checkbox, Empty, Price, QtyStepper, Tag } from '../components/ui';
import { listPrice, unitPrice } from '../data/catalog';
import { useCartLines, useCatalog, useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { vnd } from '../utils/format';

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const { getShop, vouchers, deals } = useCatalog();
  const { lines, byShop } = useCartLines();
  const [editing, setEditing] = useState(false);

  const selected = lines.filter((l) => l.selected);
  const subtotal = selected.reduce((s, l) => s + unitPrice(l.product, l.variant) * l.qty, 0);
  const saved = selected.reduce((s, l) => s + (listPrice(l.variant) - unitPrice(l.product, l.variant)) * l.qty, 0);
  const allSelected = lines.length > 0 && lines.every((l) => l.selected);

  const removeSelected = () => {
    const keys = selected.map((l) => l.key);
    if (!keys.length) return;
    const doIt = () => dispatch({ type: 'cart/remove', keys });
    if (Platform.OS === 'web') return doIt();
    Alert.alert('Xóa sản phẩm', `Bỏ ${keys.length} sản phẩm khỏi giỏ hàng?`, [
      { text: 'Không', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: doIt },
    ]);
  };

  const checkout = () => {
    if (!selected.length) return;
    if (!state.user) return router.push('/login');
    router.push('/checkout');
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: `Giỏ hàng (${lines.length})`,
          headerRight: () =>
            lines.length ? (
              <Pressable onPress={() => setEditing(!editing)} hitSlop={10}>
                <Text style={{ color: colors.green700, fontFamily: fonts.medium }}>{editing ? 'Xong' : 'Sửa'}</Text>
              </Pressable>
            ) : null,
        }}
      />
      {lines.length === 0 ? (
        <Empty
          icon="cart-outline"
          title="Giỏ hàng của bạn còn trống"
          subtitle="Hãy chọn thêm sản phẩm sạch, lành cho gia đình nhé!"
          action={{ title: 'Mua sắm ngay', onPress: () => router.replace('/') }}
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          {Object.entries(byShop).map(([shopId, items]) => {
            const shop = getShop(shopId)!;
            const shopAll = items.every((l) => l.selected);
            const shopVoucher = vouchers.find((v) => v.shopId === shopId);
            const shopDeals = deals.filter((d) => d.shopId === shopId).sort((a, b) => a.minQty - b.minQty);
            const qty = items.filter((l) => l.selected).reduce((s, l) => s + l.qty, 0);
            const reached = shopDeals.filter((d) => qty >= d.minQty).pop();
            const nextDeal = shopDeals.find((d) => qty < d.minQty);
            return (
              <View key={shopId} style={styles.shop}>
                <View style={styles.shopHead}>
                  <Checkbox checked={shopAll} onPress={() => dispatch({ type: 'cart/selectShop', shopId, value: !shopAll })} />
                  {shop.isMall ? <Tag text="Mall" /> : <Tag text="Yêu thích" tone="honey" />}
                  <Pressable style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: shopId } })}>
                    <Text style={styles.shopName} numberOfLines={1}>
                      {shop.name}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.ink3} />
                  </Pressable>
                </View>
                {items.map((l) => {
                  const price = unitPrice(l.product, l.variant);
                  return (
                    <View key={l.key} style={styles.item}>
                      <Checkbox checked={l.selected} onPress={() => dispatch({ type: 'cart/toggle', key: l.key })} />
                      <Pressable onPress={() => router.push({ pathname: '/product/[id]', params: { id: l.productId } })}>
                        <Image source={l.product.images[0]} style={styles.img} contentFit="cover" />
                      </Pressable>
                      <View style={{ flex: 1, gap: 6 }}>
                        <Text style={styles.name} numberOfLines={2}>
                          {l.product.name}
                        </Text>
                        <View style={styles.variant}>
                          <Text style={styles.variantText}>Phân loại: {l.variant.name}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Price value={price} original={listPrice(l.variant)} size={14} />
                          {editing ? (
                            <Pressable onPress={() => dispatch({ type: 'cart/remove', keys: [l.key] })} hitSlop={8}>
                              <Ionicons name="trash-outline" size={20} color={colors.red} />
                            </Pressable>
                          ) : (
                            <QtyStepper
                              value={l.qty}
                              max={Math.max(1, l.variant.stock)}
                              onChange={(qty) => dispatch({ type: 'cart/qty', key: l.key, qty })}
                            />
                          )}
                        </View>
                        {l.variant.stock === 0 ? <Text style={{ color: colors.red, fontSize: 12 }}>Phân loại này đã hết hàng</Text> : null}
                      </View>
                    </View>
                  );
                })}
                {shopDeals.length ? (
                  <View style={styles.shopVoucher}>
                    <Ionicons name="layers-outline" size={16} color={colors.honey} />
                    <Text style={styles.shopVoucherText}>
                      {reached ? `Đã áp dụng combo giảm ${reached.percent}%. ` : ''}
                      {nextDeal ? `Mua thêm ${nextDeal.minQty - qty} sản phẩm để được giảm ${nextDeal.percent}%` : ''}
                    </Text>
                  </View>
                ) : null}
                {shopVoucher ? (
                  <Pressable style={styles.shopVoucher} onPress={() => router.push('/vouchers')}>
                    <Ionicons name="pricetag-outline" size={16} color={colors.honey} />
                    <Text style={styles.shopVoucherText}>
                      {shopVoucher.title} – đơn từ {vnd(shopVoucher.minOrder)}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.ink3} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      )}

      {lines.length ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 8 }]}>
          <Pressable style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} onPress={() => dispatch({ type: 'cart/selectAll', value: !allSelected })}>
            <Checkbox checked={allSelected} onPress={() => dispatch({ type: 'cart/selectAll', value: !allSelected })} />
            <Text style={styles.allText}>Tất cả</Text>
          </Pressable>
          {editing ? (
            <Button title="Xóa" variant="outline" onPress={removeSelected} disabled={!selected.length} style={{ marginLeft: 'auto', paddingHorizontal: 28 }} />
          ) : (
            <>
              <View style={{ flex: 1, alignItems: 'flex-end', marginRight: 10 }}>
                <Text style={styles.totalLabel}>
                  Tổng thanh toán <Text style={styles.total}>{vnd(subtotal)}</Text>
                </Text>
                {saved > 0 ? <Text style={styles.saved}>Tiết kiệm {vnd(saved)}</Text> : null}
              </View>
              <Button title={`Mua hàng (${selected.length})`} onPress={checkout} disabled={!selected.length} />
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  shop: { backgroundColor: colors.surface, marginTop: 10 },
  shopHead: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderBottomWidth: 1, borderColor: colors.line },
  shopName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, flexShrink: 1 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12 },
  img: { width: 80, height: 80, borderRadius: 6, borderWidth: 1, borderColor: colors.line },
  name: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  variant: { alignSelf: 'flex-start', backgroundColor: colors.cream2, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  variantText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  shopVoucher: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderColor: colors.line },
  shopVoucherText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 8,
  },
  allText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  totalLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink },
  total: { fontFamily: fonts.bold, fontSize: 16, color: colors.honey },
  saved: { fontFamily: fonts.regular, fontSize: 11, color: colors.green700 },
}),
);
