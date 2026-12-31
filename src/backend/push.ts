import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import type { Href } from 'expo-router';
import { Platform } from 'react-native';

import { call, isRemote } from './client';

// Thông báo đẩy cần: có máy chủ, máy thật, và bản app tự build bằng EAS (Expo Go không nhận được).
// Thiếu một trong các điều kiện đó thì mọi hàm ở đây lặng lẽ không làm gì; app vẫn có thông báo bên trong.
const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
const supported = isRemote && Platform.OS !== 'web' && Device.isDevice && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && !!projectId;
const TOKEN_KEY = 'vhfresh-push-token';

// Nạp khi cần, vì chỉ riêng việc nạp thư viện này trong Expo Go trên Android đã báo lỗi
const load = () => import('expo-notifications');

/** Đăng ký máy này nhận thông báo. `ask` = được phép hiện hộp thoại xin quyền. */
export async function registerPush(ask: boolean): Promise<void> {
  if (!supported) return;
  try {
    const N = await load();
    if (Platform.OS === 'android') await N.setNotificationChannelAsync('default', { name: 'Đơn hàng và tin nhắn', importance: N.AndroidImportance.HIGH });
    let { granted } = await N.getPermissionsAsync();
    if (!granted && ask) ({ granted } = await N.requestPermissionsAsync());
    if (!granted) return;
    const { data: token } = await N.getExpoPushTokenAsync({ projectId });
    await call('register_push', { p_token: token, p_platform: Platform.OS });
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch (e) {
    if (__DEV__) console.warn('[push]', e);
  }
}

/** Gỡ máy này trước khi đăng xuất; mất mạng thì bỏ qua sau 3 giây để không chặn đăng xuất. */
export async function unregisterPush(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
  if (!token) return;
  await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
  await Promise.race([call('unregister_push', { p_token: token }).catch(() => {}), new Promise((done) => setTimeout(done, 3000))]);
}

function target(data: Record<string, unknown> | undefined): Href {
  const s = (k: string) => (typeof data?.[k] === 'string' ? (data[k] as string) : undefined);
  const chat = s('chatShopId');
  const buyer = s('chatBuyerId');
  const order = s('orderId');
  if (chat) return { pathname: '/chat/[shopId]', params: { shopId: chat, ...(buyer ? { as: 'seller', buyerId: buyer } : {}) } };
  if (order) return { pathname: '/order/[id]', params: { id: order } };
  return '/notifications';
}

/** Mở đúng màn hình khi người dùng bấm vào thông báo. Trả về hàm hủy. */
export function listenPush(open: (to: Href) => void): () => void {
  if (!supported) return () => {};
  let stop = () => {};
  let ended = false;
  load()
    .then((N) => {
      if (ended) return;
      N.setNotificationHandler({ handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }) });
      const go = (r: { notification: { request: { content: { data?: Record<string, unknown> } } } }) => {
        open(target(r.notification.request.content.data));
        N.clearLastNotificationResponse();
      };
      const first = N.getLastNotificationResponse(); // app được mở từ chính thông báo này
      if (first) go(first);
      const sub = N.addNotificationResponseReceivedListener(go);
      stop = () => sub.remove();
    })
    .catch(() => {});
  return () => {
    ended = true;
    stop();
  };
}
