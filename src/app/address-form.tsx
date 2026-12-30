import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Button } from '../components/ui';
import { findProvince, provinceMatches, PROVINCES, REGION_LABEL } from '../data/regions';
import type { Address } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { uid } from '../utils/format';
import { goBack } from '../utils/nav';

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
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const set = (k: keyof Address) => (v: string) => setForm({ ...form, [k]: v });

  const save = () => {
    if (!form.name.trim() || !/^0\d{9}$/.test(form.phone.trim()) || !form.detail.trim() || !form.ward.trim() || !findProvince(form.province)) {
      return setError('Vui lòng điền đủ họ tên, số điện thoại (10 số), tỉnh/thành, phường/xã và địa chỉ cụ thể.');
    }
    dispatch({ type: 'address/upsert', address: form });
    goBack('/addresses');
  };

  const contact: [keyof Address, string, string?][] = [
    ['name', 'Họ và tên'],
    ['phone', 'Số điện thoại', 'phone-pad'],
  ];
  // Từ 01/07/2025 địa chỉ chỉ còn 2 cấp: tỉnh/thành → phường/xã. Địa chỉ cũ có quận/huyện vẫn giữ nguyên.
  const place: [keyof Address, string, string?][] = [
    ['ward', 'Phường / Xã'],
    ...(existing?.district ? ([['district', 'Quận / Huyện (địa chỉ cũ)']] as [keyof Address, string][]) : []),
    ['detail', 'Tên đường, tòa nhà, số nhà'],
  ];
  const matched = findProvince(form.province);
  const list = PROVINCES.filter((p) => provinceMatches(query, p.name));
  const input = ([k, label, kb]: [keyof Address, string, string?]) => (
    <TextInput
      key={k}
      value={String(form[k] ?? '')}
      onChangeText={set(k)}
      placeholder={label}
      placeholderTextColor={colors.ink3}
      keyboardType={(kb as never) ?? 'default'}
      style={styles.input}
    />
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.group}>Liên hệ & Địa chỉ</Text>
        {contact.map(input)}
        <Pressable style={[styles.input, styles.select]} onPress={() => setPicking(true)}>
          <Text style={[styles.selectText, !matched && { color: colors.ink3 }]}>{matched ? matched.name : form.province ? `${form.province} (chọn lại)` : 'Tỉnh / Thành phố'}</Text>
          <Ionicons name="chevron-down" size={18} color={colors.ink3} />
        </Pressable>
        {place.map(input)}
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
              goBack('/addresses');
            }}
            style={{ marginHorizontal: 12 }}
          />
        ) : null}
      </ScrollView>
      <Modal visible={picking} animationType={Platform.OS === "web" ? "none" : "slide"} onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: Platform.OS === 'ios' ? 50 : 10 }}>
          <View style={styles.pickHead}>
            <Text style={styles.pickTitle}>Chọn Tỉnh / Thành phố</Text>
            <Pressable onPress={() => setPicking(false)} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
          </View>
          <TextInput style={styles.search} value={query} onChangeText={setQuery} placeholder="Tìm tỉnh / thành" placeholderTextColor={colors.ink3} />
          <ScrollView keyboardShouldPersistTaps="handled">
            {list.map((p, i) => (
              <View key={p.name}>
                {i === 0 || list[i - 1].region !== p.region ? <Text style={styles.region}>{REGION_LABEL[p.region]}</Text> : null}
                <Pressable
                  style={styles.pickRow}
                  onPress={() => {
                    setForm({ ...form, province: p.name });
                    setPicking(false);
                    setQuery('');
                  }}
                >
                  <Text style={styles.pickText}>{p.name}</Text>
                  {matched?.name === p.name ? <Ionicons name="checkmark" size={18} color={colors.green700} /> : null}
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  group: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink3, padding: 12 },
  input: { backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, padding: 14, marginTop: 10 },
  switchText: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  pickHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  pickTitle: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  search: { marginHorizontal: 12, marginBottom: 6, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  region: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink3, backgroundColor: colors.bg, paddingHorizontal: 14, paddingVertical: 6 },
  pickRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 13, borderBottomWidth: 1, borderColor: colors.line },
  pickText: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  error: { color: colors.red, fontFamily: fonts.regular, fontSize: 13, paddingHorizontal: 12, paddingTop: 10 },
}),
);
