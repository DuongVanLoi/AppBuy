import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Kết nối máy chủ. Chưa khai báo hai biến trong `.env.local` thì là null và app chạy dữ liệu mẫu.
 * Khóa ở đây là khóa CÔNG KHAI; tuyệt đối không đặt khóa secret / service_role vào app.
 */
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          // Lúc dựng trang web tĩnh không có bộ nhớ trình duyệt
          storage: typeof window === 'undefined' ? undefined : AsyncStorage,
          persistSession: typeof window !== 'undefined',
          autoRefreshToken: typeof window !== 'undefined',
          detectSessionInUrl: false,
        },
      })
    : null;

export const isRemote = supabase !== null;

/** Lỗi đã có câu tiếng Việt để hiện cho người dùng. */
export class ServerError extends Error {}

function toMessage(e: { message?: string; code?: string }): string {
  // P0001 / P0409: câu báo lỗi do chính các hàm của ta viết
  if (e.code === 'P0001' || e.code === 'P0409') return e.message ?? 'Có lỗi xảy ra.';
  if (e.code === '42501' || e.code === 'PGRST301') return 'Vui lòng đăng nhập để tiếp tục.';
  if (/fetch|network/i.test(e.message ?? '')) return 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng.';
  return 'Máy chủ gặp lỗi, vui lòng thử lại.';
}

/** Gọi một hàm trên máy chủ (supabase/migrations). */
export async function call<T = void>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new ServerError('App đang chạy dữ liệu mẫu.');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    if (__DEV__) console.warn(`[backend] ${fn}: ${error.code} ${error.message}`);
    throw new ServerError(toMessage(error));
  }
  return data as T;
}

/** 0901234567 → +84901234567 */
const e164 = (phone: string) => `+84${phone.replace(/\D/g, '').replace(/^0/, '')}`;

export async function sendOtp(phone: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithOtp({ phone: e164(phone) });
  if (!error) return;
  if (__DEV__) console.warn(`[backend] sendOtp: ${error.code} ${error.message}`);
  throw new ServerError(error.status === 429 ? 'Bạn yêu cầu mã quá nhiều lần, vui lòng chờ ít phút.' : 'Chưa gửi được mã OTP, vui lòng thử lại.');
}

export async function verifyOtp(phone: string, token: string): Promise<void> {
  const { error } = await supabase!.auth.verifyOtp({ phone: e164(phone), token, type: 'sms' });
  if (error) throw new ServerError('Mã OTP không đúng hoặc đã hết hạn.');
}

/** Xóa tài khoản trên máy chủ, rồi dọn ảnh đã tải lên (phiên đăng nhập còn hiệu lực đến khi hết giờ) và đăng xuất. */
export async function deleteAccount(): Promise<void> {
  const { data } = await supabase!.auth.getSession();
  const uid = data.session?.user.id;
  await call('delete_account');
  const media = supabase!.storage.from('media');
  for (let i = 0; uid && i < 50; i++) {
    const { data: files } = await media.list(uid, { limit: 100 });
    if (!files?.length) break;
    const { error } = await media.remove(files.map((f) => `${uid}/${f.name}`));
    if (error) break;
  }
  await supabase!.auth.signOut({ scope: 'local' });
}

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
};
const TYPE: Record<string, string> = { ...Object.fromEntries(Object.entries(EXT).map(([t, x]) => [x, t])), jpeg: 'image/jpeg' };

/** Tải ảnh/video trên máy lên kho và trả về địa chỉ https. Địa chỉ có sẵn trên mạng thì giữ nguyên. */
export async function upload(uri: string): Promise<string> {
  if (/^https:\/\//.test(uri)) return uri;
  const { data } = await supabase!.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) throw new ServerError('Vui lòng đăng nhập để tiếp tục.');
  const res = await fetch(uri);
  const body = await res.arrayBuffer();
  const header = res.headers.get('content-type')?.split(';')[0] ?? '';
  const type = EXT[header] ? header : (TYPE[uri.split(/[?#]/)[0].split('.').pop()?.toLowerCase() ?? ''] ?? 'image/jpeg');
  const path = `${uid}/${uuid()}.${EXT[type]}`;
  const { error } = await supabase!.storage.from('media').upload(path, body, { contentType: type });
  if (error) {
    if (__DEV__) console.warn(`[backend] upload: ${error.message}`);
    throw new ServerError(/size|large/i.test(error.message) ? 'Ảnh hoặc video quá lớn (tối đa 50 MB).' : 'Không tải được ảnh lên, vui lòng thử lại.');
  }
  return supabase!.storage.from('media').getPublicUrl(path).data.publicUrl;
}

export const uploadAll = (uris: string[] = []) => Promise.all(uris.map(upload));

/** UUID v4 để đánh dấu yêu cầu và đặt tên tệp (không dùng làm bí mật). */
export function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}
