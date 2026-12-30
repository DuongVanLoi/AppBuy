import { Platform } from 'react-native';

type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function recognitionClass(): (new () => Recognition) | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/**
 * Nghe một câu tiếng Việt. Trả về false nếu máy không có nhận dạng giọng nói trong app:
 * Expo Go không kèm thư viện này, khi đó màn hình tìm kiếm hướng dẫn dùng micro trên bàn phím.
 */
export function listenOnce(cb: { onText: (t: string) => void; onError: (m: string) => void; onEnd: () => void }): boolean {
  const Cls = recognitionClass();
  if (!Cls) return false;
  const r = new Cls();
  r.lang = 'vi-VN';
  r.interimResults = false;
  r.onresult = (e) => cb.onText(e.results[0][0].transcript.replace(/[.?!]+$/, '').trim());
  r.onerror = (e) =>
    cb.onError(e.error === 'not-allowed' ? 'Trình duyệt chưa cho phép dùng micro.' : e.error === 'no-speech' ? 'Chưa nghe thấy gì, bạn thử lại nhé.' : 'Không nhận dạng được giọng nói.');
  r.onend = cb.onEnd;
  try {
    r.start();
  } catch {
    cb.onError('Không bật được micro.');
    cb.onEnd();
  }
  return true;
}
