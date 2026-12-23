import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '../store/AppStore';
import { colors, fonts } from '../theme';
import { Badge, CartButton } from './ui';

export function SearchHeader({ placeholder = 'Tìm mật ong, dầu dừa, bột nêm…', showLogo = true }: { placeholder?: string; showLogo?: boolean }) {
  const insets = useSafeAreaInsets();
  const { cartCount, state } = useStore();
  const unreadChats = Object.keys(state.chats).length;
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 8 }]}>
      {showLogo ? <Image source={require('../../assets/brand/logo-mark.png')} style={styles.logo} contentFit="contain" /> : null}
      <Pressable style={styles.search} onPress={() => router.push('/search')}>
        <Ionicons name="search" size={18} color={colors.green700} />
        <Text style={styles.placeholder} numberOfLines={1}>
          {placeholder}
        </Text>
        <Ionicons name="camera-outline" size={20} color={colors.ink3} />
      </Pressable>
      <CartButton count={cartCount} color={colors.white} />
      <Pressable onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId: 'vhfresh' } })} hitSlop={8} style={{ padding: 4 }}>
        <Ionicons name="chatbubble-ellipses-outline" size={25} color={colors.white} />
        {unreadChats > 0 ? <Badge count={unreadChats} /> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.green700, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10, gap: 10 },
  logo: { width: 34, height: 34, backgroundColor: colors.white, borderRadius: 17 },
  search: {
    flex: 1,
    height: 38,
    backgroundColor: colors.white,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  placeholder: { flex: 1, color: colors.honey, fontFamily: fonts.regular, fontSize: 13 },
});
