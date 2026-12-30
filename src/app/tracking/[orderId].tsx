import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Empty } from '../../components/ui';
import { isRemote } from '../../backend/client';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { formatDate } from '../../utils/format';
import { trackingEvents } from '../../utils/tracking';

export default function TrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { findOrder, catalog } = useStore();
  const [now] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const order = findOrder(orderId);
  if (!order) return <Empty icon="alert-circle-outline" title="Không tìm thấy đơn hàng" />;
  const events = trackingEvents(order, catalog.getShop(order.shopId)?.location ?? '', now);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={styles.head}>
        <Ionicons name="car-outline" size={26} color={colors.green700} />
        <View style={{ flex: 1 }}>
          <Text style={styles.carrier}>{order.tracking?.carrier ?? 'Chưa giao cho đơn vị vận chuyển'}</Text>
          <Text style={styles.muted}>{order.shippingMethod}</Text>
        </View>
        {order.tracking ? (
          <Pressable
            style={styles.code}
            onPress={async () => {
              await Clipboard.setStringAsync(order.tracking!.code);
              setCopied(true);
            }}
          >
            <Text style={styles.codeText}>{order.tracking.code}</Text>
            <Text style={styles.copy}>{copied ? 'Đã sao chép' : 'Sao chép'}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.block}>
        {events.map((e, i) => (
          <View key={`${e.at}-${i}`} style={styles.event}>
            <View style={styles.rail}>
              <View style={[styles.dot, i === 0 && styles.dotNow]} />
              {i < events.length - 1 ? <View style={styles.line} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: 18 }}>
              <Text style={[styles.title, i === 0 && { color: colors.green700 }]}>{e.title}</Text>
              {e.detail ? <Text style={styles.detail}>{e.detail}</Text> : null}
              <Text style={styles.muted}>{formatDate(e.at)}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text style={styles.note}>
        {isRemote
          ? order.tracking
            ? 'Dùng mã vận đơn ở trên để tra hành trình chi tiết trên trang của hãng vận chuyển.'
            : 'Hành trình được cập nhật khi người bán xử lý đơn.'
          : 'Bản demo: hành trình được giả lập theo thời gian. Khi nối API GHN/GHTK sẽ hiển thị hành trình thật.'}
      </Text>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, padding: 14 },
  carrier: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  code: { alignItems: 'flex-end' },
  codeText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  copy: { fontFamily: fonts.medium, fontSize: 12, color: colors.green700, marginTop: 2 },
  block: { backgroundColor: colors.surface, marginTop: 10, padding: 16 },
  event: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 14 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.line, marginTop: 4 },
  dotNow: { backgroundColor: colors.fill700, width: 14, height: 14, borderRadius: 7, marginTop: 2 },
  line: { flex: 1, width: 2, backgroundColor: colors.line, marginTop: 2 },
  title: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  detail: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2, marginTop: 2 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, padding: 14, textAlign: 'center' },
}),
);
