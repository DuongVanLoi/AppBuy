// 34 tỉnh, thành phố theo đơn vị hành chính mới (từ 01/07/2025: bỏ cấp huyện, địa chỉ gồm tỉnh/thành → phường/xã).
// Kiểm tra lại với danh mục chính thức trước khi phát hành.

export type Region = 'bac' | 'trung' | 'nam';

export const PROVINCES: { name: string; region: Region }[] = [
  ...['Hà Nội', 'Hải Phòng', 'Tuyên Quang', 'Cao Bằng', 'Lai Châu', 'Lào Cai', 'Thái Nguyên', 'Điện Biên', 'Lạng Sơn', 'Sơn La', 'Phú Thọ', 'Bắc Ninh', 'Quảng Ninh', 'Hưng Yên', 'Ninh Bình'].map(
    (name) => ({ name, region: 'bac' as const }),
  ),
  ...['Thanh Hóa', 'Nghệ An', 'Hà Tĩnh', 'Quảng Trị', 'Huế', 'Đà Nẵng', 'Quảng Ngãi', 'Gia Lai', 'Khánh Hòa', 'Lâm Đồng', 'Đắk Lắk'].map((name) => ({
    name,
    region: 'trung' as const,
  })),
  ...['TP. Hồ Chí Minh', 'Đồng Nai', 'Tây Ninh', 'Vĩnh Long', 'Đồng Tháp', 'Cà Mau', 'An Giang', 'Cần Thơ'].map((name) => ({ name, region: 'nam' as const })),
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/^(tp\.?|thanh pho|tinh)\s*/, '')
    .replace(/[^a-z0-9]/g, '');

const byKey = new Map(PROVINCES.map((p) => [norm(p.name), p]));

/** Tìm tỉnh không phân biệt dấu: "can tho" khớp "Cần Thơ". */
export function provinceMatches(query: string, name: string): boolean {
  const q = norm(query);
  return !q || norm(name).includes(q);
}

export function findProvince(name: string) {
  return byKey.get(norm(name));
}

export const REGION_LABEL: Record<Region, string> = { bac: 'Miền Bắc', trung: 'Miền Trung', nam: 'Miền Nam' };

/** Phí ship theo vùng: cùng tỉnh rẻ hơn, khác miền đắt hơn. Không nhận ra tỉnh thì giữ phí gốc. */
export function zoneFee(baseFee: number, from: string, to: string): { fee: number; zone: 'noi-tinh' | 'noi-mien' | 'lien-mien' | 'khac' } {
  const a = findProvince(from);
  const b = findProvince(to);
  if (!a || !b) return { fee: baseFee, zone: 'khac' };
  if (a.name === b.name) return { fee: Math.max(15000, baseFee - 10000), zone: 'noi-tinh' };
  if (a.region === b.region) return { fee: baseFee, zone: 'noi-mien' };
  return { fee: baseFee + 10000, zone: 'lien-mien' };
}

export const ZONE_LABEL = { 'noi-tinh': 'Nội tỉnh', 'noi-mien': 'Nội miền', 'lien-mien': 'Liên miền', khac: '' } as const;

/** Địa chỉ hiển thị trên một dòng, bỏ phần trống (địa chỉ mới không còn quận/huyện). */
export function addressLine(a: { detail: string; ward: string; district?: string; province: string }): string {
  return [a.detail, a.ward, a.district, a.province].filter((x) => x && x.trim()).join(', ');
}
