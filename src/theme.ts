import { Appearance } from 'react-native';

export type Scheme = 'light' | 'dark';

// Bảng màu lấy từ vhfresh.com.vn.
// green*, honey, red, ink*: dùng cho chữ, icon, viền. fill*: dùng làm nền phía sau chữ trắng.
// surface: nền thẻ, thanh, ô nhập. white: luôn là trắng (chữ trên nền màu, nền logo).
const light = {
  green50: '#eef6ea',
  green100: '#dcecd3',
  green500: '#4a9d3f',
  green600: '#2f8240',
  green700: '#256a34', // màu chính
  green800: '#1d5229',
  green900: '#143d1e',
  leaf: '#8bc34a',
  honey: '#c98a1b', // điểm nhấn: giá, flash sale, voucher
  honey50: '#fdf3e0',
  cream: '#fbf8f1',
  cream2: '#f4eee0',
  ink: '#1f2a1f',
  ink2: '#4b574b',
  ink3: '#7b857b',
  line: '#e5e1d6',
  red: '#c0392b',
  red50: '#fdecec',
  white: '#ffffff',
  surface: '#ffffff',
  onFill: '#dcecd3', // chữ phụ trên nền xanh đậm
  fill500: '#4a9d3f',
  fill600: '#2f8240',
  fill700: '#256a34',
  fill800: '#1d5229',
  fill900: '#143d1e',
  fillHoney: '#c98a1b',
  fillRed: '#c0392b',
  fillInk: '#1f2a1f',
  fillGray: '#7b857b',
  bg: '#fbf8f1',
};

const dark: typeof light = {
  green50: '#1f3324',
  green100: '#2c4a33',
  green500: '#6cbf60',
  green600: '#63b974',
  green700: '#74c588',
  green800: '#93d5a3',
  green900: '#b8e6c3',
  leaf: '#9ccc65',
  honey: '#e3aa42',
  honey50: '#352b14',
  cream: '#171c17',
  cream2: '#272e27',
  ink: '#e9ede7',
  ink2: '#c0c9be',
  ink3: '#949e92',
  line: '#343c33',
  red: '#f08a7e',
  red50: '#3d211e',
  white: '#ffffff',
  surface: '#1d231d',
  onFill: '#dcecd3',
  fill500: '#3f8a36',
  fill600: '#2f8240',
  fill700: '#2a7239',
  fill800: '#1c4a27',
  fill900: '#143d1e',
  fillHoney: '#b87c14',
  fillRed: '#c0392b',
  fillInk: '#3a443a',
  fillGray: '#59635a',
  bg: '#121612',
};

let scheme: Scheme = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';

/** Màu của chế độ hiện tại. Đọc lúc render, không lưu lại ở cấp module (dùng `themed` cho style). */
export const colors: typeof light = { ...(scheme === 'dark' ? dark : light) };

/** Đổi bảng màu. ThemeGate gọi hàm này rồi dựng lại giao diện để mọi màn hình nhận màu mới. */
export function applyScheme(next: Scheme) {
  if (next === scheme) return;
  scheme = next;
  Object.assign(colors, next === 'dark' ? dark : light);
}

/** Bọc style (hoặc hằng số có màu) ở cấp module, để tính lại khi đổi chế độ sáng/tối. */
export function themed<T extends object>(make: () => T): T {
  const cache: Partial<Record<Scheme, T>> = {};
  return new Proxy({} as T, {
    get: (_, key) => Reflect.get((cache[scheme] ??= make()), key),
  });
}

export const fonts = {
  regular: 'BeVietnamPro_400Regular',
  medium: 'BeVietnamPro_500Medium',
  semibold: 'BeVietnamPro_600SemiBold',
  bold: 'BeVietnamPro_700Bold',
  serif: 'Lora_600SemiBold',
  serifItalic: 'Lora_600SemiBold_Italic',
};

export const radius = { sm: 9, md: 14, pill: 999 };

export const shadow = {
  shadowColor: '#143d1e',
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};
