import { router, type Href } from 'expo-router';

/** Quay lại màn hình trước; nếu mở thẳng (không có lịch sử) thì chuyển tới `fallback`. */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
