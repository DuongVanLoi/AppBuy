import {
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
  useFonts,
} from '@expo-google-fonts/be-vietnam-pro';
import { Lora_600SemiBold, Lora_600SemiBold_Italic } from '@expo-google-fonts/lora';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AppStoreProvider } from '../store/AppStore';
import { colors, fonts } from '../theme';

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
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.green800,
          headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
          headerStyle: { backgroundColor: colors.white },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="product/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="shop/[id]" options={{ title: 'Shop' }} />
        <Stack.Screen name="search" options={{ headerShown: false }} />
        <Stack.Screen name="cart" options={{ title: 'Giỏ hàng' }} />
        <Stack.Screen name="checkout" options={{ title: 'Thanh toán' }} />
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
        <Stack.Screen name="review/[orderId]" options={{ title: 'Đánh giá sản phẩm', presentation: 'modal' }} />
      </Stack>
    </AppStoreProvider>
  );
}
