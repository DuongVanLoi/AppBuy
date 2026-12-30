import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Badge, Empty, Tag } from '../components/ui';

import { unreadIn, useCatalog, useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { previewText, timeLabel } from '../utils/chat';

export default function ChatsScreen() {
  const { state } = useStore();
  const { getShop, shops } = useCatalog();
  const [q, setQ] = useState('');

  const rows = useMemo(
    () =>
      Object.entries(state.chats)
        .filter(([key, msgs]) => msgs.length && !key.includes('~')) // khóa có "~" là hội thoại phía shop
        .map(([shopId, msgs]) => ({ shopId, last: msgs[msgs.length - 1], unread: unreadIn(state, shopId, 'buyer') }))
        .filter((r) => !q || getShop(r.shopId)?.name.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.last.at - a.last.at),
    [state, q, getShop],
  );

  const noChat = shops.filter((s) => !state.chats[s.id]?.length);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={16} color={colors.ink3} />
        <TextInput value={q} onChangeText={setQ} placeholder="Tìm theo tên shop" placeholderTextColor={colors.ink3} style={styles.search} />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.shopId}
        ListEmptyComponent={<Empty icon="chatbubbles-outline" title="Chưa có tin nhắn" subtitle="Nhắn tin với shop để được tư vấn sản phẩm." />}
        renderItem={({ item }) => {
          const shop = getShop(item.shopId);
          return (
            <Pressable style={styles.row} onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: item.shopId } })}>
              <View>
                <Image source={shop?.logo} style={styles.avatar} contentFit="contain" />
                {item.unread > 0 ? <Badge count={item.unread} style={{ top: -2, right: -2 }} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.line}>
                  {shop?.isMall ? <Tag text="Mall" /> : null}
                  <Text style={[styles.name, item.unread > 0 && { fontFamily: fonts.bold }]} numberOfLines={1}>
                    {shop?.name}
                  </Text>
                  <Text style={styles.time}>{timeLabel(item.last.at)}</Text>
                </View>
                <Text style={[styles.preview, item.unread > 0 && { color: colors.ink, fontFamily: fonts.medium }]} numberOfLines={1}>
                  {previewText(item.last, item.last.from === 'me')}
                </Text>
              </View>
            </Pressable>
          );
        }}
        ListFooterComponent={
          noChat.length ? (
            <View style={{ padding: 14 }}>
              <Text style={styles.suggestTitle}>Bắt đầu trò chuyện</Text>
              {noChat.map((s) => (
                <Pressable key={s.id} style={styles.suggest} onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: s.id } })}>
                  <Image source={s.logo} style={{ width: 32, height: 32, borderRadius: 16 }} />
                  <Text style={[styles.name, { flex: 1 }]}>{s.name}</Text>
                  <Ionicons name="chatbubble-outline" size={18} color={colors.green700} />
                </Pressable>
              ))}
            </View>
          ) : undefined
        }
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, margin: 12, paddingHorizontal: 12, height: 40, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  search: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink, paddingVertical: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line },
  avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  time: { marginLeft: 'auto', fontFamily: fonts.regular, fontSize: 11, color: colors.ink3 },
  preview: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3, marginTop: 3 },
  suggestTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink3, marginBottom: 6 },
  suggest: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
}),
);
