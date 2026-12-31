import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isRemote } from '../../backend/client';
import type { Shop } from '../../data/types';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { shopFinanceOf } from '../../utils/finance';
import { formatDate, vnd } from '../../utils/format';
import { PayoutBox } from '../PayoutBox';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '-' : ''}${vnd(Math.abs(n))}`;

/** Số dư của shop, tiền chờ đối soát, rút tiền và lịch sử. */
export function FinancePanel({ shop }: { shop: Shop }) {
  const { state, dispatch } = useStore();
  const { commissionPercent, returnDays } = state.settings;
  if (isRemote && !shop.ownerId) return <Text style={styles.note}>Đây là shop của sàn nên không cần đối soát: tiền trả trước đã nằm trong tài khoản của VHFresh.</Text>;
  const f = shopFinanceOf(state, shop.id);

  return (
    <>
      <View style={styles.tiles}>
        <View style={styles.tile}>
          <Text style={styles.muted}>Số dư</Text>
          <Text style={[styles.value, f.balance < 0 && { color: colors.red }]}>{f.balance < 0 ? signed(f.balance) : vnd(f.balance)}</Text>
        </View>
        <View style={styles.tile}>
          <Text style={styles.muted}>Chờ đối soát</Text>
          <Text style={styles.value}>{f.pending < 0 ? signed(f.pending) : vnd(f.pending)}</Text>
        </View>
      </View>
      {f.balance < 0 ? (
        <Text style={styles.debt}>Shop đang nợ sàn {vnd(-f.balance)} phí của các đơn COD. Khoản này được trừ dần vào các đơn trả trước, hoặc liên hệ VHFresh để nộp.</Text>
      ) : null}
      <Text style={styles.note}>
        Đơn được đối soát sau khi hết hạn trả hàng {returnDays} ngày. Đơn trả trước: shop nhận tiền hàng và phí ship, trừ phí sàn {commissionPercent}%. Đơn COD: shop đã thu tiền của khách nên chỉ trừ phí sàn. Voucher VHFresh và Xu khách dùng được sàn bù lại cho shop.
      </Text>
      {!isRemote && f.pending !== 0 ? (
        <Pressable style={styles.demo} onPress={() => dispatch({ type: 'finance/settleNow', shopId: shop.id })}>
          <Text style={styles.demoText}>Bản demo: đối soát ngay, không chờ {returnDays} ngày</Text>
        </Pressable>
      ) : null}
      <PayoutBox shopId={shop.id} balance={f.balance} />
      <View style={styles.block}>
        <Text style={styles.title}>Lịch sử số dư</Text>
        {f.entries.length === 0 ? <Text style={styles.muted}>Chưa có giao dịch nào.</Text> : null}
        {f.entries.map((e) => (
          <Pressable key={e.id} style={styles.row} disabled={!e.orderId} onPress={() => router.push({ pathname: '/order/[id]', params: { id: e.orderId! } })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.text}>{e.reason}</Text>
              <Text style={styles.muted}>{formatDate(e.at)}</Text>
            </View>
            <Text style={[styles.amount, { color: e.amount < 0 ? colors.red : colors.green700 }]}>{signed(e.amount)}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 8, padding: 10 },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: 8, padding: 12, gap: 4 },
  value: { fontFamily: fonts.bold, fontSize: 18, color: colors.green800 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2, lineHeight: 18, paddingHorizontal: 12, paddingVertical: 6 },
  debt: { fontFamily: fonts.medium, fontSize: 13, color: colors.red, backgroundColor: colors.red50, padding: 12, lineHeight: 19 },
  demo: { margin: 10, padding: 10, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.honey, alignItems: 'center' },
  demoText: { fontFamily: fonts.medium, fontSize: 13, color: colors.honey },
  block: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  text: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  amount: { fontFamily: fonts.bold, fontSize: 14 },
}),
);
