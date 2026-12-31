import {
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
  useFonts,
} from '@expo-google-fonts/be-vietnam-pro';
import { Lora_600SemiBold, Lora_600SemiBold_Italic } from '@expo-google-fonts/lora';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';

import { listenPush } from '../backend/push';
import { AppStoreProvider, useStore } from '../store/AppStore';
import { applyScheme, colors, fonts, type Scheme } from '../theme';

export default function RootLayout() {
  const [loaded] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    Lora_600SemiBold,
    Lora_600SemiBold_Italic,
  });

  if (!loaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.green700} />
      </View>
    );
  }

  return (
    <AppStoreProvider>
      <ThemeGate />
    </AppStoreProvider>
  );
}

/**
 * Áp bảng màu sáng/tối. Màu được đọc lúc render nên khi đổi chế độ phải dựng lại toàn bộ giao diện (đổi `key`);
 * dữ liệu nằm ở AppStoreProvider phía ngoài nên không mất.
 */
function ThemeGate() {
  const { state } = useStore();
  const system = useColorScheme();
  const scheme: Scheme = state.themeMode === 'system' ? (system === 'dark' ? 'dark' : 'light') : state.themeMode;
  applyScheme(scheme);
  return <AppStack key={scheme} scheme={scheme} />;
}

function AppStack({ scheme }: { scheme: Scheme }) {
  useEffect(() => listenPush((to) => router.push(to)), []);
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: colors.bg, card: colors.surface, text: colors.ink, border: colors.line, primary: colors.green700 } }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerTintColor: colors.green800,
          headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
          headerStyle: { backgroundColor: colors.surface },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="product/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="shop/[id]" options={{ title: 'Shop' }} />
        <Stack.Screen name="search" options={{ headerShown: false }} />
        <Stack.Screen name="cart" options={{ title: 'Giỏ hàng' }} />
        <Stack.Screen name="checkout" options={{ title: 'Thanh toán' }} />
        <Stack.Screen name="pay/[code]" options={{ title: 'Chuyển khoản' }} />
        <Stack.Screen name="terms" options={{ title: 'Điều khoản sử dụng' }} />
        <Stack.Screen name="privacy" options={{ title: 'Chính sách bảo mật' }} />
        <Stack.Screen name="delete-account" options={{ title: 'Xóa tài khoản' }} />
        <Stack.Screen name="order-success" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="orders" options={{ title: 'Đơn mua' }} />
        <Stack.Screen name="order/[id]" options={{ title: 'Thông tin đơn hàng' }} />
        <Stack.Screen name="vouchers" options={{ title: 'Kho voucher' }} />
        <Stack.Screen name="favorites" options={{ title: 'Đã thích' }} />
        <Stack.Screen name="addresses" options={{ title: 'Địa chỉ của tôi' }} />
        <Stack.Screen name="address-form" options={{ title: 'Địa chỉ', presentation: 'modal' }} />
        <Stack.Screen name="login" options={{ title: 'Đăng nhập', presentation: 'modal' }} />
        <Stack.Screen name="chat/[shopId]" options={{ title: 'Chat' }} />
        <Stack.Screen name="chats" options={{ title: 'Tin nhắn' }} />
        <Stack.Screen name="seller-product" options={{ title: 'Sản phẩm', presentation: 'modal' }} />
        <Stack.Screen name="return/[orderId]" options={{ title: 'Trả hàng / Hoàn tiền', presentation: 'modal' }} />
        <Stack.Screen name="recent" options={{ title: 'Đã xem gần đây' }} />
        <Stack.Screen name="coins" options={{ title: 'VHFresh Xu' }} />
        <Stack.Screen name="seller" options={{ title: 'Kênh người bán' }} />
        <Stack.Screen name="seller-decor" options={{ title: 'Trang trí shop' }} />
        <Stack.Screen name="lucky-wheel" options={{ title: 'Vòng quay may mắn' }} />
        <Stack.Screen name="qr" options={{ title: 'Mã QR', presentation: 'modal' }} />
        <Stack.Screen name="scan" options={{ title: 'Quét mã QR' }} />
        <Stack.Screen name="appearance" options={{ title: 'Giao diện' }} />
        <Stack.Screen name="flash-sale" options={{ title: 'Flash Sale' }} />
        <Stack.Screen name="referral" options={{ title: 'Mời bạn bè' }} />
        <Stack.Screen name="subscribe/[productId]" options={{ title: 'Mua định kỳ' }} />
        <Stack.Screen name="subscriptions" options={{ title: 'Gói mua định kỳ' }} />
        <Stack.Screen name="price-watch" options={{ title: 'Theo dõi giá' }} />
        <Stack.Screen name="admin" options={{ title: 'Quản trị sàn' }} />
        <Stack.Screen name="wallet" options={{ title: 'Ví VHFresh Pay' }} />
        <Stack.Screen name="tracking/[orderId]" options={{ title: 'Theo dõi đơn hàng' }} />
        <Stack.Screen name="cancel/[orderId]" options={{ title: 'Hủy đơn hàng', presentation: 'modal' }} />
        <Stack.Screen name="seller-register" options={{ title: 'Đăng ký bán hàng' }} />
        <Stack.Screen name="profile" options={{ title: 'Hồ sơ của tôi' }} />
        <Stack.Screen name="following" options={{ title: 'Shop đang theo dõi' }} />
        <Stack.Screen name="report" options={{ title: 'Báo cáo vi phạm', presentation: 'modal' }} />
        <Stack.Screen name="review/[orderId]" options={{ title: 'Đánh giá sản phẩm', presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}
