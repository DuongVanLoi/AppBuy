import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import type { Invoice } from '../data/types';
import { colors, fonts, themed } from '../theme';

export const EMPTY_INVOICE: Invoice = { company: '', taxCode: '', address: '', email: '' };

/** Lỗi đầu tiên của thông tin hóa đơn, hoặc null nếu hợp lệ. */
export function invoiceError(v: Invoice): string | null {
  if (!v.company.trim()) return 'Nhập tên công ty.';
  if (!/^\d{10}(-\d{3})?$/.test(v.taxCode.trim())) return 'Mã số thuế gồm 10 số, hoặc 10 số kèm "-" và 3 số chi nhánh.';
  if (!v.address.trim()) return 'Nhập địa chỉ công ty.';
  if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) return 'Email nhận hóa đơn chưa đúng.';
  return null;
}

/** Khối "Xuất hóa đơn VAT" ở trang thanh toán. */
export function InvoiceForm({
  enabled,
  onToggle,
  value,
  onChange,
  showError,
}: {
  enabled: boolean;
  onToggle: (v: boolean) => void;
  value: Invoice;
  onChange: (v: Invoice) => void;
  showError: boolean;
}) {
  const err = enabled && showError ? invoiceError(value) : null;
  const field = (k: keyof Invoice, placeholder: string, kb?: 'email-address') => (
    <TextInput
      value={value[k]}
      onChangeText={(t) => onChange({ ...value, [k]: t })}
      placeholder={placeholder}
      placeholderTextColor={colors.ink3}
      keyboardType={kb ?? 'default'}
      autoCapitalize={kb === 'email-address' ? 'none' : 'sentences'}
      style={styles.input}
    />
  );
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Ionicons name="receipt-outline" size={20} color={colors.green700} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Xuất hóa đơn VAT</Text>
          <Text style={styles.sub}>Hóa đơn điện tử gửi qua email sau khi giao hàng thành công</Text>
        </View>
        <Switch value={enabled} onValueChange={onToggle} trackColor={{ true: colors.green600, false: colors.line }} thumbColor={colors.white} />
      </View>
      {enabled ? (
        <View style={{ gap: 8, marginTop: 10 }}>
          {field('company', 'Tên công ty')}
          {field('taxCode', 'Mã số thuế')}
          {field('address', 'Địa chỉ công ty (theo đăng ký kinh doanh)')}
          {field('email', 'Email nhận hóa đơn', 'email-address')}
          {err ? <Text style={styles.error}>{err}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  block: { backgroundColor: colors.surface, marginTop: 10, padding: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  sub: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  error: { fontFamily: fonts.regular, fontSize: 12, color: colors.red },
}),
);
