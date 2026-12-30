import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Empty } from '../../components/ui';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { formatDate } from '../../utils/format';

const ICON = { order: 'cube-outline', promo: 'pricetag-outline', system: 'information-circle-outline', chat: 'chatbubble-outline' } as const;

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { state, dispatch, unreadCount } = useStore();

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>Thông báo</Text>
        {unreadCount > 0 ? (
          <Pressable onPress={() => dispatch({ type: 'notif/readAll' })}>
            <Text style={styles.readAll}>Đánh dấu đã đọc</Text>
          </Pressable>
        ) : null}
      </View>
      <FlatList
        data={state.notifications}
        keyExtractor={(n) => n.id}
        ListEmptyComponent={<Empty icon="notifications-outline" title="Chưa có thông báo" />}
        renderItem={({ item: n }) => (
          <Pressable
            style={[styles.item, !n.read && { backgroundColor: colors.green50 }]}
            onPress={() => {
              dispatch({ type: 'notif/read', id: n.id });
              if (n.orderId) router.push({ pathname: '/order/[id]', params: { id: n.orderId } });
              else if (n.kind === 'promo') router.push('/vouchers');
            }}
          >
            <View style={[styles.icon, { backgroundColor: n.kind === 'promo' ? colors.fillHoney : colors.fill700 }]}>
              <Ionicons name={ICON[n.kind]} size={20} color={colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{n.title}</Text>
              <Text style={styles.body}>{n.body}</Text>
              <Text style={styles.time}>{formatDate(n.at)}</Text>
            </View>
            {!n.read ? <View style={styles.dot} /> : null}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderColor: colors.line },
  title: { fontFamily: fonts.bold, fontSize: 18, color: colors.green800 },
  readAll: { fontFamily: fonts.medium, fontSize: 13, color: colors.green700 },
  item: { flexDirection: 'row', gap: 12, padding: 14, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line },
  icon: { width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2, marginTop: 2, lineHeight: 19 },
  time: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.fillHoney, marginTop: 6 },
}),
);
