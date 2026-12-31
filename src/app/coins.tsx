import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { SmallLink } from '../components/ui';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { dayKey } from '../utils/day';
import { formatDate } from '../utils/format';

// Điểm danh 7 ngày liên tiếp: ngày 7 nhận nhiều xu nhất. 1 xu = 1đ khi thanh toán.

/** Số ngày điểm danh liên tiếp tính đến hôm qua (chưa tính hôm nay). */
function streakBefore(today: Date, checkins: string[]): number {
  let n = 0;
  const d = new Date(today);
  for (;;) {
    d.setDate(d.getDate() - 1);
    if (!checkins.includes(dayKey(d))) return n;
    n += 1;
  }
}

function todayInfo(checkins: string[], cycle: number) {
  const today = new Date();
  const key = dayKey(today);
  const done = checkins.includes(key);
  const prior = streakBefore(today, checkins) % cycle;
  return { key, done, prior };
}

export default function CoinsScreen() {
  const { state, dispatch } = useStore();
  const rewards = state.settings.checkinRewards;
  const { key, done, prior } = todayInfo(state.checkins, rewards.length);
  // vị trí hôm nay trong chuỗi 7 ngày
  const todayIndex = prior;
  const reward = rewards[todayIndex];

  return (
    <FlatList
      data={state.coinHistory}
      keyExtractor={(c) => c.id}
      ListHeaderComponent={
        <View>
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>VHFresh Xu của bạn</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="logo-bitcoin" size={30} color={colors.honey} />
              <Text style={styles.heroValue}>{state.coins.toLocaleString('vi-VN')}</Text>
            </View>
            <Text style={styles.heroSub}>1 Xu = 1đ · Dùng tối đa {state.settings.maxCoinPercent}% giá trị đơn khi thanh toán</Text>
          </View>

          <View style={styles.block}>
            <Text style={styles.title}>Điểm danh nhận Xu mỗi ngày</Text>
            <View style={styles.days}>
              {rewards.map((r, i) => {
                const claimed = i < todayIndex || (i === todayIndex && done);
                const isToday = i === todayIndex;
                return (
                  <View key={i} style={[styles.day, claimed && styles.dayClaimed, isToday && !done && styles.dayToday]}>
                    <Text style={[styles.dayCoins, claimed && { color: colors.white }]}>+{r}</Text>
                    <Ionicons name={claimed ? 'checkmark-circle' : 'logo-bitcoin'} size={18} color={claimed ? colors.white : colors.honey} />
                    <Text style={[styles.dayLabel, claimed && { color: colors.white }]}>{isToday ? 'Hôm nay' : `Ngày ${i + 1}`}</Text>
                  </View>
                );
              })}
            </View>
            <Pressable
              disabled={done}
              onPress={() => dispatch({ type: 'coins/checkin', date: key, amount: reward })}
              style={[styles.btn, done && { backgroundColor: colors.line }]}
            >
              <Text style={styles.btnText}>{done ? 'Hôm nay đã điểm danh · quay lại ngày mai nhé' : `Điểm danh nhận ${reward} Xu`}</Text>
            </Pressable>
          </View>

          <View style={styles.block}>
            <Text style={styles.title}>Cách nhận thêm Xu</Text>
            <Text style={styles.tip}>• Điểm danh mỗi ngày, ngày thứ 7 liên tiếp nhận 500 Xu</Text>
            <Text style={styles.tip}>• Nhận 1% giá trị đơn sau khi giao hàng thành công</Text>
            <SmallLink title="Quay vòng quay may mắn mỗi ngày ›" onPress={() => router.push('/lucky-wheel')} />
          </View>
          <Text style={styles.historyTitle}>Lịch sử Xu</Text>
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>Chưa có giao dịch Xu nào.</Text>}
      renderItem={({ item }) => (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{item.reason}</Text>
            <Text style={styles.rowTime}>{formatDate(item.at)}</Text>
          </View>
          <Text style={[styles.amount, { color: item.amount > 0 ? colors.green700 : colors.red }]}>
            {item.amount > 0 ? '+' : ''}
            {item.amount.toLocaleString('vi-VN')}
          </Text>
        </View>
      )}
    />
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hero: { backgroundColor: colors.fill800, padding: 20, alignItems: 'center', gap: 6 },
  heroLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.onFill },
  heroValue: { fontFamily: fonts.bold, fontSize: 32, color: colors.white },
  heroSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.onFill },
  block: { backgroundColor: colors.surface, padding: 14, marginTop: 10, gap: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.green800 },
  days: { flexDirection: 'row', gap: 4, marginTop: 4 },
  day: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.honey50, borderWidth: 1, borderColor: colors.honey50 },
  dayClaimed: { backgroundColor: colors.fillHoney, borderColor: colors.honey },
  dayToday: { borderColor: colors.honey },
  dayCoins: { fontFamily: fonts.bold, fontSize: 11, color: colors.honey },
  dayLabel: { fontFamily: fonts.regular, fontSize: 9, color: colors.ink2 },
  btn: { backgroundColor: colors.fillHoney, borderRadius: 8, paddingVertical: 12, alignItems: 'center', marginTop: 6 },
  btnText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 14 },
  tip: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  historyTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, padding: 14, paddingBottom: 6 },
  empty: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3, textAlign: 'center', padding: 20 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, padding: 14, borderBottomWidth: 1, borderColor: colors.line },
  rowTitle: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  rowTime: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2 },
  amount: { fontFamily: fonts.bold, fontSize: 15 },
}),
);
