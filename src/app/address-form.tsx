import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Button } from '../components/ui';
import type { Address } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts } from '../theme';
import { uid } from '../utils/format';

export default function AddressForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { state, dispatch } = useStore();
  const existing = state.addresses.find((a) => a.id === id);
  const [form, setForm] = useState<Address>(
    existing ?? {
      id: uid('A'),
      name: state.user?.name ?? '',
      phone: state.user?.phone ?? '',
      detail: '',
      ward: '',
      district: '',
      province: '',
      isDefault: state.addresses.length === 0,
    },
  );
  const [error, setError] = useState('');
  const set = (k: keyof Address) => (v: string) => setForm({ ...form, [k]: v });

  const save = () => {
    if (!form.name.trim() || !/^0\d{9}$/.test(form.phone.trim()) || !form.detail.trim() || !form.district.trim() || !form.province.trim()) {
      return setError('Vui lòng điền đủ họ tên, số điện thoại (10 số), địa chỉ, quận/huyện, tỉnh/thành.');
    }
    dispatch({ type: 'address/upsert', address: form });
    router.back();
  };

  const fields: [keyof Address, string, string?][] = [
    ['name', 'Họ và tên'],
    ['phone', 'Số điện thoại', 'phone-pad'],
    ['province', 'Tỉnh / Thành phố'],
    ['district', 'Quận / Huyện'],
    ['ward', 'Phường / Xã'],
    ['detail', 'Tên đường, tòa nhà, số nhà'],
  ];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.group}>Liên hệ & Địa chỉ</Text>
        {fields.map(([k, label, kb]) => (
          <TextInput
            key={k}
            value={String(form[k] ?? '')}
            onChangeText={set(k)}
            placeholder={label}
            placeholderTextColor={colors.ink3}
            keyboardType={(kb as never) ?? 'default'}
            style={styles.input}
          />
        ))}
        <View style={styles.switchRow}>
          <Text style={styles.switchText}>Đặt làm địa chỉ mặc định</Text>
          <Switch
            value={form.isDefault}
            onValueChange={(v) => setForm({ ...form, isDefault: v })}
            trackColor={{ true: colors.green600, false: colors.line }}
            thumbColor={colors.white}
          />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Hoàn thành" onPress={save} style={{ margin: 12 }} />
        {existing ? (
          <Button
            title="Xóa địa chỉ"
            variant="outline"
            onPress={() => {
              dispatch({ type: 'address/remove', id: existing.id });
              router.back();
            }}
            style={{ marginHorizontal: 12 }}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  group: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink3, padding: 12 },
  input: { backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.white, padding: 14, marginTop: 10 },
  switchText: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  error: { color: colors.red, fontFamily: fonts.regular, fontSize: 13, paddingHorizontal: 12, paddingTop: 10 },
});
