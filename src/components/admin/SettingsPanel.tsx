import React, { useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import type { Settings } from '../../data/types';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { bankError, BankForm, EMPTY_BANK } from '../BankForm';
import { confirm } from '../OrderActions';
import { Button } from '../ui';

type NumKey = 'commissionPercent' | 'freeshipThreshold' | 'orderCoinPercent' | 'maxCoinPercent' | 'referralReward';
const FIELDS: { key: NumKey; label: string; max: number }[] = [
  { key: 'commissionPercent', label: 'Phí sàn thu của shop đối tác (%)', max: 50 },
  { key: 'freeshipThreshold', label: 'Miễn phí ship cho đơn từ (đ)', max: 1_000_000_000 },
  { key: 'orderCoinPercent', label: 'Thưởng Xu theo giá trị đơn (%)', max: 20 },
  { key: 'maxCoinPercent', label: 'Dùng Xu tối đa bao nhiêu % đơn', max: 100 },
  { key: 'referralReward', label: 'Thưởng giới thiệu bạn bè (Xu mỗi người)', max: 1_000_000 },
];
const toNumber = (s: string) => (/^\d+([.,]\d+)?$/.test(s.trim()) ? Number(s.trim().replace(',', '.')) : NaN);

/** Các con số chung của sàn và tài khoản ngân hàng nhận tiền. */
export function SettingsPanel() {
  const { state, submit } = useStore();
  const s = state.settings;
  const [values, setValues] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, String(s[f.key])])) as Record<NumKey, string>);
  const [useBank, setUseBank] = useState(!!s.bank);
  const [bank, setBank] = useState(s.bank ?? EMPTY_BANK);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const save = () => {
    for (const f of FIELDS) {
      const n = toNumber(values[f.key]);
      if (!(n >= 0 && n <= f.max)) return setMessage(`"${f.label}" chưa đúng (từ 0 đến ${f.max.toLocaleString('vi-VN')}).`);
      if (!f.label.includes('%') && !Number.isInteger(n)) return setMessage(`"${f.label}" phải là số nguyên.`);
    }
    const wrong = useBank ? bankError(bank) : null;
    if (wrong) return setMessage(wrong);
    const patch: Partial<Settings> = { ...Object.fromEntries(FIELDS.map((f) => [f.key, toNumber(values[f.key])])), bank: useBank ? { ...bank, holder: bank.holder.trim().toUpperCase() } : null };
    confirm('Lưu cài đặt sàn', useBank ? `Khách sẽ chuyển tiền vào ${bank.name} ${bank.account}. Bạn đã kiểm tra đúng số tài khoản?` : 'Tắt nhận chuyển khoản ngân hàng.', () => {
      setBusy(true);
      setMessage('');
      submit({ type: 'settings/save', patch })
        .then(() => setMessage('Đã lưu. Áp dụng cho các đơn đặt từ bây giờ.'))
        .catch((e: Error) => setMessage(e.message))
        .finally(() => setBusy(false));
    });
  };

  return (
    <>
      <View style={styles.block}>
        <Text style={styles.title}>Phí và ưu đãi</Text>
        {FIELDS.map((f) => (
          <View key={f.key} style={{ gap: 4 }}>
            <Text style={styles.label}>{f.label}</Text>
            <TextInput value={values[f.key]} onChangeText={(t) => setValues({ ...values, [f.key]: t })} keyboardType="decimal-pad" accessibilityLabel={f.label} style={styles.input} />
          </View>
        ))}
      </View>
      <View style={styles.block}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[styles.title, { flex: 1 }]}>Nhận chuyển khoản ngân hàng</Text>
          <Switch value={useBank} onValueChange={setUseBank} trackColor={{ true: colors.fill700, false: colors.line }} thumbColor={colors.white} />
        </View>
        <Text style={styles.label}>Mã QR chuyển tiền của khách được tạo từ tài khoản này. Ai mua hàng cũng nhìn thấy.</Text>
        {useBank ? <BankForm value={bank} onChange={setBank} /> : null}
      </View>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <Button title="Lưu cài đặt" onPress={save} loading={busy} style={{ margin: 12 }} />
    </>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  block: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 10 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  label: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, height: 42, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  message: { fontFamily: fonts.medium, fontSize: 13, color: colors.honey, textAlign: 'center', marginTop: 12, paddingHorizontal: 12 },
}),
);
