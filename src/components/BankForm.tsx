import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BANKS } from '../data/banks';
import type { BankAccount } from '../data/types';
import { colors, fonts, themed } from '../theme';

export const EMPTY_BANK: BankAccount = { bin: '', name: '', account: '', holder: '' };

export function bankError(b: BankAccount): string | null {
  if (!b.bin) return 'Vui lòng chọn ngân hàng.';
  if (!/^[0-9A-Za-z]{4,19}$/.test(b.account)) return 'Số tài khoản không hợp lệ.';
  if (b.holder.trim().length < 2) return 'Vui lòng nhập tên chủ tài khoản.';
  return null;
}

/** Chọn ngân hàng, nhập số tài khoản và tên chủ tài khoản. */
export function BankForm({ value, onChange }: { value: BankAccount; onChange: (b: BankAccount) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const found = BANKS.filter((b) => b.name.toLowerCase().replace(/\s/g, '').includes(q.toLowerCase().replace(/\s/g, '')));
  return (
    <View style={{ gap: 8 }}>
      <Pressable style={styles.select} onPress={() => setOpen(!open)}>
        <Text style={[styles.selectText, !value.bin && { color: colors.ink3 }]}>{value.name || 'Chọn ngân hàng'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.ink3} />
      </Pressable>
      {open ? (
        <View style={styles.list}>
          <TextInput value={q} onChangeText={setQ} placeholder="Tìm ngân hàng" placeholderTextColor={colors.ink3} style={styles.input} />
          <View style={styles.chips}>
            {found.map((b) => (
              <Pressable
                key={b.bin}
                style={[styles.chip, value.bin === b.bin && styles.chipOn]}
                onPress={() => {
                  onChange({ ...value, ...b });
                  setOpen(false);
                }}
              >
                <Text style={[styles.chipText, value.bin === b.bin && { color: colors.green700 }]}>{b.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <TextInput
        value={value.account}
        onChangeText={(t) => onChange({ ...value, account: t.replace(/\s/g, '') })}
        placeholder="Số tài khoản"
        placeholderTextColor={colors.ink3}
        keyboardType="number-pad"
        maxLength={19}
        style={styles.input}
      />
      <TextInput
        value={value.holder}
        onChangeText={(t) => onChange({ ...value, holder: t.toUpperCase() })}
        placeholder="Tên chủ tài khoản (không dấu)"
        placeholderTextColor={colors.ink3}
        autoCapitalize="characters"
        maxLength={60}
        style={styles.input}
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  select: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, height: 42 },
  selectText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  list: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, height: 42, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
}),
);
