import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Voucher } from '../../data/types';
import { isRemote } from '../../backend/client';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { uid, vnd } from '../../utils/format';
import { Button } from '../ui';

const k = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}đ`);
const num = (s: string) => Number(s.replace(/[^\d]/g, ''));

export function voucherTitle(v: Pick<Voucher, 'type' | 'value' | 'maxDiscount' | 'minOrder'>): string {
  if (v.type === 'freeship') return `Giảm ${k(v.value)} phí vận chuyển`;
  if (v.type === 'percent') return `Giảm ${v.value}%${v.maxDiscount ? ` tối đa ${k(v.maxDiscount)}` : ''}`;
  return `Giảm ${k(v.value)}${v.minOrder ? ` đơn từ ${k(v.minOrder)}` : ''}`;
}

/** Khuyến mãi của shop: voucher + combo "mua nhiều giảm giá". Không có shopId: voucher toàn sàn (quản trị viên). */
export function PromosPanel({ shopId }: { shopId?: string }) {
  const { dispatch, catalog } = useStore();
  const vouchers = catalog.vouchers.filter((v) => v.shopId === shopId);
  const deals = catalog.deals.filter((d) => d.shopId === shopId).sort((a, b) => a.minQty - b.minQty);

  const [open, setOpen] = useState(false);
  const [type, setType] = useState<Voucher['type']>('amount');
  const [code, setCode] = useState('');
  const [value, setValue] = useState('');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [minOrder, setMinOrder] = useState('');
  const [days, setDays] = useState('7');
  const [error, setError] = useState('');

  const [dealQty, setDealQty] = useState(2);
  const [dealPct, setDealPct] = useState('');

  const createVoucher = () => {
    const c = code.trim().toUpperCase();
    const v = num(value);
    if (!/^[A-Z0-9]{4,15}$/.test(c)) return setError('Mã gồm 4–15 chữ in hoa hoặc số, không dấu.');
    if (catalog.vouchers.some((x) => x.code === c)) return setError('Mã này đã tồn tại.');
    if (!v) return setError('Nhập mức giảm.');
    if (type === 'percent' && (v < 1 || v > 50)) return setError('Giảm theo % chỉ từ 1 đến 50%.');
    const voucher: Voucher = {
      id: uid('V'),
      code: c,
      type,
      value: v,
      maxDiscount: type === 'percent' && num(maxDiscount) ? num(maxDiscount) : undefined,
      minOrder: num(minOrder),
      shopId,
      expiresInDays: Math.max(1, num(days) || 7),
      createdAt: Date.now(),
      title: '',
    };
    voucher.title = voucherTitle(voucher);
    dispatch({ type: 'voucher/create', voucher });
    setOpen(false);
    setCode('');
    setValue('');
    setMaxDiscount('');
    setMinOrder('');
    setError('');
  };

  return (
    <View>
      <View style={styles.block}>
        <View style={styles.head}>
          <Text style={styles.title}>{shopId ? 'Mã giảm giá của shop' : 'Voucher toàn sàn'}</Text>
          <Pressable onPress={() => setOpen(!open)} hitSlop={8}>
            <Text style={styles.link}>{open ? 'Đóng' : '+ Tạo mã'}</Text>
          </Pressable>
        </View>

        {shopId ? null : <Text style={styles.muted}>Dùng được ở mọi shop. Số tiền giảm do sàn chịu và được bù lại cho shop khi đối soát. Mỗi khách dùng một lần.</Text>}
        {open ? (
          <View style={styles.form}>
            <View style={styles.chips}>
              {(
                [
                  ['amount', 'Giảm tiền'],
                  ['percent', 'Giảm %'],
                  ['freeship', 'Freeship'],
                ] as const
              ).map(([t, label]) => (
                <Pressable key={t} onPress={() => setType(t)} style={[styles.chip, type === t && styles.chipOn]}>
                  <Text style={[styles.chipText, type === t && { color: colors.green700 }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="Mã voucher (VD: SHOPMOI20)" placeholderTextColor={colors.ink3} style={styles.input} />
            <View style={styles.row2}>
              <TextInput
                value={value}
                onChangeText={setValue}
                keyboardType="number-pad"
                placeholder={type === 'percent' ? 'Mức giảm (%)' : 'Số tiền giảm (đ)'}
                placeholderTextColor={colors.ink3}
                style={[styles.input, styles.flex]}
              />
              {type === 'percent' ? (
                <TextInput value={maxDiscount} onChangeText={setMaxDiscount} keyboardType="number-pad" placeholder="Giảm tối đa (đ)" placeholderTextColor={colors.ink3} style={[styles.input, styles.flex]} />
              ) : null}
            </View>
            <View style={styles.row2}>
              <TextInput value={minOrder} onChangeText={setMinOrder} keyboardType="number-pad" placeholder="Đơn tối thiểu (đ)" placeholderTextColor={colors.ink3} style={[styles.input, styles.flex]} />
              <TextInput value={days} onChangeText={setDays} keyboardType="number-pad" placeholder="Số ngày" placeholderTextColor={colors.ink3} style={[styles.input, { width: 90, minWidth: 0 }]} />
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Tạo voucher" onPress={createVoucher} />
          </View>
        ) : null}

        {vouchers.length === 0 ? <Text style={styles.muted}>Chưa có mã giảm giá nào.</Text> : null}
        {vouchers.map((v) => (
          <View key={v.id} style={styles.voucher}>
            <View style={styles.vLeft}>
              <Ionicons name="ticket" size={20} color={colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.vCode}>{v.code}</Text>
              <Text style={styles.vText}>{v.title}</Text>
              <Text style={styles.muted}>
                Đơn từ {vnd(v.minOrder)} · HSD {v.expiresInDays} ngày{v.createdAt || isRemote ? '' : ' · Mã mẫu'}
              </Text>
            </View>
            {v.createdAt || isRemote ? (
              <Pressable onPress={() => dispatch({ type: 'voucher/delete', id: v.id })} hitSlop={8}>
                <Ionicons name="trash-outline" size={20} color={colors.red} />
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>

      {shopId ? (
      <View style={styles.block}>
        <Text style={styles.title}>Combo mua nhiều giảm giá</Text>
        <Text style={styles.muted}>Áp dụng cho mọi sản phẩm của shop trong cùng một đơn. Hệ thống tự chọn mức giảm cao nhất khách đạt được.</Text>
        {deals.map((d) => (
          <View key={d.id} style={styles.deal}>
            <Ionicons name="layers-outline" size={18} color={colors.honey} />
            <Text style={[styles.vText, { flex: 1 }]}>
              Mua từ {d.minQty} sản phẩm giảm {d.percent}%
            </Text>
            <Pressable onPress={() => dispatch({ type: 'deal/delete', id: d.id })} hitSlop={8}>
              <Ionicons name="trash-outline" size={20} color={colors.red} />
            </Pressable>
          </View>
        ))}
        <View style={[styles.row2, { alignItems: 'center', marginTop: 8 }]}>
          <Text style={styles.vText}>Mua từ</Text>
          {[2, 3, 4, 5].map((q) => (
            <Pressable key={q} onPress={() => setDealQty(q)} style={[styles.chip, dealQty === q && styles.chipOn]}>
              <Text style={[styles.chipText, dealQty === q && { color: colors.green700 }]}>{q}</Text>
            </Pressable>
          ))}
          <TextInput value={dealPct} onChangeText={setDealPct} keyboardType="number-pad" placeholder="% giảm" placeholderTextColor={colors.ink3} style={[styles.input, { width: 72, minWidth: 0 }]} />
        </View>
        <Button
          title="Thêm combo"
          variant="outline"
          disabled={!num(dealPct) || num(dealPct) > 50 || deals.some((d) => d.minQty === dealQty)}
          onPress={() => {
            dispatch({ type: 'deal/create', deal: { id: uid('D'), shopId, minQty: dealQty, percent: num(dealPct) } });
            setDealPct('');
          }}
          style={{ marginTop: 8 }}
        />
      </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  block: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.green800 },
  link: { fontFamily: fonts.semibold, fontSize: 13, color: colors.green700 },
  form: { gap: 8, backgroundColor: colors.cream, padding: 10, borderRadius: 8 },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  row2: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontFamily: fonts.regular, fontSize: 14, color: colors.ink, backgroundColor: colors.surface },
  error: { color: colors.red, fontFamily: fonts.regular, fontSize: 12 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  voucher: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 8, overflow: 'hidden', paddingRight: 10 },
  vLeft: { width: 48, alignSelf: 'stretch', backgroundColor: colors.fillHoney, alignItems: 'center', justifyContent: 'center' },
  vCode: { fontFamily: fonts.bold, fontSize: 13, color: colors.ink, marginTop: 8 },
  vText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  deal: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line },
}),
);
