import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OrderActions } from '../components/OrderActions';
import { OrderCard, STATUS_LABEL } from '../components/OrderCard';
import { Empty } from '../components/ui';
import type { OrderStatus } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';

const TABS: (OrderStatus | 'all')[] = ['all', 'pending', 'packing', 'shipping', 'delivered', 'returned', 'cancelled'];

export default function OrdersScreen() {
  const params = useLocalSearchParams<{ status?: OrderStatus }>();
  const [tab, setTab] = useState<OrderStatus | 'all'>(params.status ?? 'all');
  const { state } = useStore();
  const list = state.orders.filter((o) => tab === 'all' || o.status === tab);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: colors.surface }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {TABS.map((t) => {
            const n = t === 'all' ? 0 : state.orders.filter((o) => o.status === t).length;
            return (
              <Pressable key={t} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabActive]}>
                <Text style={[styles.tabText, tab === t && { color: colors.green700, fontFamily: fonts.semibold }]}>
                  {t === 'all' ? 'Tất cả' : STATUS_LABEL[t]}
                  {n > 0 && t !== 'delivered' && t !== 'cancelled' && t !== 'returned' ? ` (${n})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <FlatList
        data={list}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ paddingBottom: 24 }}
        renderItem={({ item }) => <OrderCard order={item} actions={<OrderActions order={item} />} />}
        ListEmptyComponent={
          <Empty icon="receipt-outline" title="Chưa có đơn hàng" action={{ title: 'Mua sắm ngay', onPress: () => router.replace('/') }} />
        }
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  tab: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 2, borderColor: 'transparent' },
  tabActive: { borderColor: colors.green700 },
  tabText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
}),
);
