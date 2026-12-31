import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { isRemote } from '../backend/client';
import { PayoutBox } from '../components/PayoutBox';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { formatDate, vnd } from '../utils/format';

export default function WalletScreen() {
  const { state, dispatch } = useStore();
  return (
    <FlatList
      data={state.walletHistory}
      keyExtractor={(w) => w.id}
      ListHeaderComponent={
        <View>
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>Số dư Ví VHFresh Pay</Text>
            <Text style={styles.heroValue}>{vnd(state.wallet)}</Text>
            <Text style={styles.heroSub}>Nhận tiền hoàn khi hủy đơn / trả hàng · Dùng để thanh toán đơn mới</Text>
          </View>
          {isRemote ? null : (
          <>
          <View style={styles.actions}>
            {[100000, 500000].map((a) => (
              <Pressable key={a} style={styles.action} onPress={() => dispatch({ type: 'wallet/topup', amount: a })}>
                <Ionicons name="add-circle-outline" size={22} color={colors.green700} />
                <Text style={styles.actionText}>Nạp {vnd(a)}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.demo}>Bản demo: nạp tiền chỉ cộng số dư giả lập, không trừ tiền thật.</Text>
          </>
          )}
          {state.user ? <PayoutBox shopId={null} balance={state.wallet} /> : null}
          <Text style={styles.historyTitle}>Lịch sử giao dịch</Text>
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>Chưa có giao dịch nào.</Text>}
      renderItem={({ item }) => (
        <Pressable
          style={styles.row}
          disabled={!item.orderId}
          onPress={() => item.orderId && router.push({ pathname: '/order/[id]', params: { id: item.orderId } })}
        >
          <View style={[styles.icon, { backgroundColor: item.amount > 0 ? colors.green50 : colors.honey50 }]}>
            <Ionicons name={item.amount > 0 ? 'arrow-down' : 'arrow-up'} size={16} color={item.amount > 0 ? colors.green700 : colors.honey} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{item.reason}</Text>
            <Text style={styles.rowTime}>{formatDate(item.at)}</Text>
          </View>
          <Text style={[styles.amount, { color: item.amount > 0 ? colors.green700 : colors.ink }]}>
            {item.amount > 0 ? '+' : '-'}
            {vnd(Math.abs(item.amount))}
          </Text>
        </Pressable>
      )}
    />
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hero: { backgroundColor: colors.fill800, padding: 22, alignItems: 'center', gap: 6 },
  heroLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.onFill },
  heroValue: { fontFamily: fonts.bold, fontSize: 30, color: colors.white },
  heroSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.onFill, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, padding: 12, backgroundColor: colors.surface },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: colors.green700, borderRadius: 8, paddingVertical: 10 },
  actionText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.green700 },
  demo: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, textAlign: 'center', backgroundColor: colors.surface, paddingBottom: 10 },
  historyTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, padding: 14, paddingBottom: 6 },
  empty: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3, textAlign: 'center', padding: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, padding: 14, borderBottomWidth: 1, borderColor: colors.line },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  rowTime: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2 },
  amount: { fontFamily: fonts.bold, fontSize: 14 },
}),
);
