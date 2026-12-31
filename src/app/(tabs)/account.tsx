import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, CartButton, Row } from '../../components/ui';
import type { OrderStatus } from '../../data/types';
import { isRemote } from '../../backend/client';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';

const ORDER_SHORTCUTS: { status: OrderStatus; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { status: 'pending', label: 'Chờ xác nhận', icon: 'wallet-outline' },
  { status: 'packing', label: 'Chờ lấy hàng', icon: 'cube-outline' },
  { status: 'shipping', label: 'Chờ giao hàng', icon: 'car-outline' },
  { status: 'delivered', label: 'Đánh giá', icon: 'star-outline' },
];

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { state, dispatch, cartCount, chatUnread } = useStore();
  const user = state.user;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        <View style={styles.heroTop}>
          <Pressable onPress={() => router.push('/seller')} style={styles.sellerBtn}>
            <Ionicons name="storefront-outline" size={14} color={colors.green800} />
            <Text style={styles.sellerText}>Kênh người bán</Text>
          </Pressable>
          <CartButton count={cartCount} color={colors.white} />
        </View>
        <View style={styles.userRow}>
          <Pressable style={styles.avatar} onPress={() => router.push(user ? '/profile' : '/login')}>
            {user?.avatar ? (
              <Image source={user.avatar} style={{ width: 60, height: 60, borderRadius: 30 }} />
            ) : user ? (
              <Text style={styles.avatarText}>{user.name.charAt(0).toUpperCase()}</Text>
            ) : (
              <Image source={require('../../../assets/brand/logo-mark.png')} style={{ width: 44, height: 44 }} />
            )}
          </Pressable>
          {user ? (
            <Pressable style={{ flex: 1 }} onPress={() => router.push('/profile')}>
              <Text style={styles.name}>{user.name}</Text>
              <Text style={styles.sub}>
                {user.phone} · Sửa hồ sơ ›
              </Text>
            </Pressable>
          ) : (
            <View style={{ flex: 1, flexDirection: 'row', gap: 8 }}>
              <Pressable style={styles.loginBtn} onPress={() => router.push('/login')}>
                <Text style={styles.loginText}>Đăng nhập</Text>
              </Pressable>
              <Pressable style={[styles.loginBtn, { backgroundColor: 'transparent', borderColor: colors.white }]} onPress={() => router.push('/login')}>
                <Text style={[styles.loginText, { color: colors.white }]}>Đăng ký</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>

      <View style={styles.block}>
        <Pressable style={styles.blockHead} onPress={() => router.push('/orders')}>
          <Text style={styles.blockTitle}>Đơn mua</Text>
          <Text style={styles.blockMore}>Xem lịch sử mua hàng ›</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', paddingVertical: 12 }}>
          {ORDER_SHORTCUTS.map((s) => {
            const n = state.orders.filter((o) => o.status === s.status && (s.status !== 'delivered' || !o.reviewed)).length;
            return (
              <Pressable key={s.status} style={styles.shortcut} onPress={() => router.push({ pathname: '/orders', params: { status: s.status } })}>
                <View>
                  <Ionicons name={s.icon} size={26} color={colors.green700} />
                  {n > 0 ? <Badge count={n} style={{ right: -10 }} /> : null}
                </View>
                <Text style={styles.shortcutText}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.block}>
        <Row icon="wallet-outline" label="Ví VHFresh Pay" value={state.wallet.toLocaleString('vi-VN') + 'đ'} onPress={() => router.push('/wallet')} />
        <Row icon="logo-bitcoin" label="VHFresh Xu · Điểm danh" value={`${state.coins.toLocaleString('vi-VN')} Xu`} onPress={() => router.push('/coins')} />
        <Row icon="heart-outline" label="Đã thích" value={String(state.favorites.length)} onPress={() => router.push('/favorites')} />
        <Row icon="storefront-outline" label="Shop đang theo dõi" value={String(state.followedShops.length)} onPress={() => router.push('/following')} />
        <Row icon="repeat" label="Mua định kỳ" value={String(state.subscriptions.length)} onPress={() => router.push('/subscriptions')} />
        <Row icon="notifications-outline" label="Theo dõi giá" value={String(state.priceWatch.length)} onPress={() => router.push('/price-watch')} />
        <Row icon="gift-outline" label="Mời bạn bè nhận Xu" onPress={() => router.push('/referral')} />
        <Row icon="time-outline" label="Đã xem gần đây" value={String(state.recentlyViewed.length)} onPress={() => router.push('/recent')} />
        <Row icon="ticket-outline" label="Kho voucher" value={String(state.savedVouchers.length)} onPress={() => router.push('/vouchers')} />
        <Row icon="location-outline" label="Địa chỉ nhận hàng" onPress={() => router.push(state.user ? '/addresses' : '/login')} />
        <Row icon="chatbubbles-outline" label="Tin nhắn" value={chatUnread ? `${chatUnread} chưa đọc` : undefined} onPress={() => router.push('/chats')} />
      </View>

      <View style={styles.block}>
        <Row
          icon="moon-outline"
          label="Giao diện"
          value={{ system: 'Theo máy', light: 'Sáng', dark: 'Tối' }[state.themeMode]}
          onPress={() => router.push('/appearance')}
        />
        {!isRemote || user?.isAdmin ? (
          <Row icon="shield-checkmark-outline" label={isRemote ? 'Quản trị sàn' : 'Quản trị sàn (demo)'} onPress={() => router.push('/admin')} />
        ) : null}
        <Row icon="call-outline" label="Hotline 0936 658 231" onPress={() => Linking.openURL('tel:0936658231')} />
        <Row icon="globe-outline" label="Website vhfresh.com.vn" onPress={() => Linking.openURL('https://vhfresh.com.vn')} />
        <Row icon="document-text-outline" label="Điều khoản sử dụng" onPress={() => router.push('/terms')} />
        <Row icon="lock-closed-outline" label="Chính sách bảo mật" onPress={() => router.push('/privacy')} />
        {user ? <Row icon="trash-outline" label="Xóa tài khoản" onPress={() => router.push('/delete-account')} /> : null}
        {user ? <Row icon="log-out-outline" label="Đăng xuất" danger onPress={() => dispatch({ type: 'logout' })} /> : null}
      </View>
      <Text style={styles.version}>VHFresh · phiên bản 1.0.0{isRemote ? '' : ' (demo)'}</Text>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hero: { backgroundColor: colors.fill700, paddingHorizontal: 16, paddingBottom: 20 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sellerBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.green50, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  sellerText: { fontFamily: fonts.medium, fontSize: 12, color: colors.green800 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.green100 },
  avatarText: { fontFamily: fonts.bold, fontSize: 26, color: colors.green700 },
  name: { fontFamily: fonts.bold, fontSize: 18, color: colors.white },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.onFill, marginTop: 2 },
  loginBtn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 8 },
  loginText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.green700 },
  block: { backgroundColor: colors.surface, marginTop: 10 },
  blockHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderBottomWidth: 1, borderColor: colors.line },
  blockTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  blockMore: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  shortcut: { flex: 1, alignItems: 'center', gap: 6 },
  shortcutText: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink2 },
  version: { textAlign: 'center', fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 18 },
}),
);
