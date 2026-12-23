import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SmallBtn } from '../components/OrderActions';
import { OrderCard, STATUS_LABEL } from '../components/OrderCard';
import { Empty } from '../components/ui';
import { minPrice, products, shops, totalStock } from '../data/catalog';
import type { OrderStatus } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts } from '../theme';
import { compact, vnd } from '../utils/format';

// Kênh người bán (bản demo): người bán xem đơn của shop mình và cập nhật trạng thái.
// Khi có backend, mỗi tài khoản người bán chỉ thấy shop của chính mình.
export default function SellerScreen() {
  const { state, dispatch } = useStore();
  const [shopId, setShopId] = useState(shops[0].id);
  const [tab, setTab] = useState<'orders' | 'products'>('orders');
  const [filter, setFilter] = useState<OrderStatus>('pending');

  const orders = state.orders.filter((o) => o.shopId === shopId);
  const revenue = orders.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.total, 0);
  const myProducts = products.filter((p) => p.shopId === shopId);
  const list = orders.filter((o) => o.status === filter);

  const next: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
    pending: { to: 'packing', label: 'Xác nhận đơn' },
    packing: { to: 'shipping', label: 'Giao cho vận chuyển' },
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12, gap: 8 }}>
        {shops.map((s) => (
          <Pressable key={s.id} onPress={() => setShopId(s.id)} style={[styles.shopChip, shopId === s.id && styles.shopChipOn]}>
            <Text style={[styles.shopChipText, shopId === s.id && { color: colors.white }]}>{s.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.stats}>
        <Stat label="Chờ xác nhận" value={String(orders.filter((o) => o.status === 'pending').length)} />
        <Stat label="Chờ lấy hàng" value={String(orders.filter((o) => o.status === 'packing').length)} />
        <Stat label="Đang giao" value={String(orders.filter((o) => o.status === 'shipping').length)} />
        <Stat label="Doanh thu" value={vnd(revenue)} />
      </View>

      <View style={styles.tabs}>
        {(
          [
            ['orders', 'Đơn hàng'],
            ['products', `Sản phẩm (${myProducts.length})`],
          ] as const
        ).map(([k, label]) => (
          <Pressable key={k} style={[styles.tab, tab === k && styles.tabOn]} onPress={() => setTab(k)}>
            <Text style={[styles.tabText, tab === k && { color: colors.green700, fontFamily: fonts.semibold }]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'orders' ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 10, gap: 8 }}>
            {(['pending', 'packing', 'shipping', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
              <Pressable key={s} onPress={() => setFilter(s)} style={[styles.filter, filter === s && styles.filterOn]}>
                <Text style={[styles.filterText, filter === s && { color: colors.green700 }]}>{STATUS_LABEL[s]}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {list.length === 0 ? (
            <Empty icon="file-tray-outline" title="Không có đơn nào" subtitle="Đặt thử một đơn từ app để thấy đơn xuất hiện ở đây." />
          ) : (
            list.map((o) => {
              const n = next[o.status];
              return (
                <OrderCard
                  key={o.id}
                  order={o}
                  actions={n ? <SmallBtn primary title={n.label} onPress={() => dispatch({ type: 'orders/status', id: o.id, status: n.to })} /> : undefined}
                />
              );
            })
          )}
        </>
      ) : (
        <View style={{ backgroundColor: colors.white, marginTop: 10 }}>
          {myProducts.map((p) => (
            <View key={p.id} style={styles.pRow}>
              <Image source={p.images[0]} style={styles.pImg} />
              <View style={{ flex: 1 }}>
                <Text style={styles.pName} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={styles.pMeta}>
                  {vnd(minPrice(p))} · Kho {totalStock(p)} · Đã bán {compact(p.sold)}
                </Text>
              </View>
              {totalStock(p) === 0 ? <Text style={{ color: colors.red, fontSize: 12, fontFamily: fonts.medium }}>Hết hàng</Text> : null}
            </View>
          ))}
          <Text style={styles.todo}>Thêm / sửa sản phẩm sẽ có khi nối backend (Supabase).</Text>
        </View>
      )}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shopChip: { borderWidth: 1, borderColor: colors.green700, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.white },
  shopChipOn: { backgroundColor: colors.green700 },
  shopChipText: { fontFamily: fonts.medium, fontSize: 13, color: colors.green700 },
  stats: { flexDirection: 'row', backgroundColor: colors.white, paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statValue: { fontFamily: fonts.bold, fontSize: 16, color: colors.green800 },
  statLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2, textAlign: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: colors.white, marginTop: 10, borderBottomWidth: 1, borderColor: colors.line },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: colors.green700 },
  tabText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2 },
  filter: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.white },
  filterOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  filterText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  pRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderBottomWidth: 1, borderColor: colors.line },
  pImg: { width: 48, height: 48, borderRadius: 6 },
  pName: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  pMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  todo: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, padding: 12, textAlign: 'center' },
});
