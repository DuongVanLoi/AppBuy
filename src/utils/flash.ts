// Khung giờ Flash Sale trong ngày (giờ địa phương). Mỗi khung kéo dài tới khi khung sau bắt đầu.
export const SLOT_HOURS = [0, 9, 12, 20] as const;

export type Slot = { key: string; start: number; end: number; label: string; live: boolean };

const pad = (n: number) => String(n).padStart(2, '0');

/** Khóa của khung giờ, dạng YYYY-MM-DD-HH. */
export function slotKey(start: number): string {
  const d = new Date(start);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}`;
}

export function slotStart(key: string): number {
  const [y, m, d, h] = key.split('-').map(Number);
  return new Date(y, m - 1, d, h).getTime();
}

function startsOfDay(dayStart: number): number[] {
  return SLOT_HOURS.map((h) => {
    const d = new Date(dayStart);
    d.setHours(h, 0, 0, 0);
    return d.getTime();
  });
}

/** Khung đang diễn ra và `count - 1` khung sắp tới (có thể sang ngày hôm sau). */
export function slotsFrom(now: number, count = 4): Slot[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayAfter = new Date(tomorrow);
  dayAfter.setDate(dayAfter.getDate() + 1);
  const starts = [...startsOfDay(today.getTime()), ...startsOfDay(tomorrow.getTime()), dayAfter.getTime()];
  const i = starts.findIndex((s, k) => s <= now && now < starts[k + 1]);
  const out: Slot[] = [];
  for (let k = i; k < i + count && k + 1 < starts.length; k++) {
    const start = starts[k];
    const d = new Date(start);
    const sameDay = d.getDate() === today.getDate();
    out.push({
      key: slotKey(start),
      start,
      end: starts[k + 1],
      live: k === i,
      label: `${pad(d.getHours())}:00${sameDay ? '' : ' mai'}`,
    });
  }
  return out;
}

/** Khung chứa thời điểm `at` đang diễn ra không. */
export function isLive(key: string, now: number): boolean {
  const s = slotStart(key);
  const next = slotsFrom(s, 2)[1]?.start ?? s;
  return s <= now && now < next;
}

/** Lúc khung đang diễn ra kết thúc (dùng cho đồng hồ đếm ngược). */
export function currentSlotEnd(now: number): number {
  return slotsFrom(now, 1)[0].end;
}
