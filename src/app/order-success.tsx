import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { registerPush } from '../backend/push';
import { Button } from '../components/ui';
import { paymentName } from '../data/payments';
import type { PaymentMethod } from '../data/types';
import { colors, fonts, themed } from '../theme';
import { vnd } from '../utils/format';

export default function OrderSuccess() {
  const { total, count, payment } = useLocalSearchParams<{ total: string; count: string; payment: PaymentMethod }>();
  // Lúc người mua muốn biết tin về đơn nhất, nên xin quyền thông báo ở đây
  useEffect(() => {
    registerPush(true);
  }, []);
  return (
    <View style={styles.wrap}>
      <View style={styles.circle}>
        <Ionicons name="checkmark" size={56} color={colors.white} />
      </View>
      <Text style={styles.title}>Đặt hàng thành công!</Text>
      <Text style={styles.sub}>
        {Number(count) > 1 ? `Đơn của bạn được tách thành ${count} đơn theo từng shop.\n` : ''}
        Tổng thanh toán {vnd(Number(total))} · {paymentName(payment)}
      </Text>
      <Text style={styles.slogan}>Sạch Từ Đất, Lành Từ Tâm 🌱</Text>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 28, alignSelf: 'stretch' }}>
        <Button title="Trang chủ" variant="outline" onPress={() => router.replace('/')} style={{ flex: 1 }} />
        <Button
          title="Đơn mua"
          onPress={() => {
            router.replace('/');
            router.push('/orders');
          }}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg },
  circle: { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.fill700, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.serif, fontSize: 24, color: colors.green800, marginTop: 20 },
  sub: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2, textAlign: 'center', marginTop: 10, lineHeight: 21 },
  slogan: { fontFamily: fonts.serifItalic, fontSize: 16, color: colors.green600, marginTop: 14 },
}),
);
