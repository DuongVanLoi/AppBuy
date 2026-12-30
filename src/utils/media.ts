import * as ImagePicker from 'expo-image-picker';

/** Mở thư viện ảnh, trả về đường dẫn ảnh đã chọn (hoặc null nếu bỏ qua). */
export async function pickImage(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: false });
  if (result.canceled || !result.assets?.length) return null;
  return result.assets[0].uri;
}

/** Mở thư viện chọn một video ngắn (tối đa 60 giây) cho sản phẩm. */
export async function pickVideo(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: 60 });
  if (result.canceled || !result.assets?.length) return null;
  return result.assets[0].uri;
}
