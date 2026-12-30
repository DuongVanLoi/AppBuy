import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '../components/ui';

import { useCatalog, useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { vnd } from '../utils/format';

export default function VouchersScreen() {
  const { state, dispatch } = useStore();
  const { getShop, vouchers } = useCatalog();
  const [tab, setTab] = useState<'all' | 'saved'>('all');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const list = tab === 'saved' ? vouchers.filter((v) => state.savedVouchers.includes(v.id)) : vouchers;

  const redeem = () => {
    const v = vouchers.find((x) => x.code.toLowerCase() === code.trim().toLowerCase());
    if (!v) return setMsg({ ok: false, text: 'Mã không hợp lệ hoặc đã hết hạn.' });
    dispatch({ type: 'voucher/save', id: v.id });
    setMsg({ ok: true, text: `Đã lưu mã ${v.code}: ${v.title}` });
    setCode('');
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.redeem}>
        <TextInput value={code} onChangeText={setCode} placeholder="Nhập mã voucher" placeholderTextColor={colors.ink3} autoCapitalize="characters" style={styles.input} />
        <Button title="Lưu" onPress={redeem} disabled={!code.trim()} style={{ height: 40 }} />
      </View>
      {msg ? <Text style={[styles.msg, { color: msg.ok ? colors.green700 : colors.red }]}>{msg.text}</Text> : null}
      <View style={styles.tabs}>
        {(
          [
            ['all', 'Tất cả'],
            ['saved', `Đã lưu (${state.savedVouchers.length})`],
          ] as const
        ).map(([k, label]) => (
          <Pressable key={k} style={[styles.tab, tab === k && styles.tabActive]} onPress={() => setTab(k)}>
            <Text style={[styles.tabText, tab === k && { color: colors.green700, fontFamily: fonts.semibold }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <FlatList
        data={list}
        keyExtractor={(v) => v.id}
        contentContainerStyle={{ padding: 12, gap: 10 }}
        ListEmptyComponent={<Text style={[styles.msg, { color: colors.ink3, textAlign: 'center' }]}>Chưa lưu voucher nào.</Text>}
        renderItem={({ item: v }) => {
          const saved = state.savedVouchers.includes(v.id);
          const shop = v.shopId ? getShop(v.shopId) : null;
          return (
            <View style={styles.card}>
              <View style={[styles.left, { backgroundColor: v.type === 'freeship' ? colors.fill600 : shop ? colors.fill800 : colors.fillHoney }]}>
                <Ionicons name={v.type === 'freeship' ? 'car' : shop ? 'storefront' : 'pricetag'} size={24} color={colors.white} />
                <Text style={styles.leftText} numberOfLines={2}>
                  {v.type === 'freeship' ? 'FREESHIP' : shop ? shop.name.replace(' (demo)', '') : 'VHFresh'}
                </Text>
              </View>
              <View style={styles.body}>
                <Text style={styles.title}>{v.title}</Text>
                <Text style={styles.sub}>Đơn tối thiểu {vnd(v.minOrder)}</Text>
                <Text style={styles.sub}>
                  Mã: <Text style={{ fontFamily: fonts.semibold, color: colors.ink }}>{v.code}</Text> · HSD còn {v.expiresInDays} ngày
                </Text>
              </View>
              <Pressable disabled={saved} onPress={() => dispatch({ type: 'voucher/save', id: v.id })} style={[styles.btn, saved && styles.btnSaved]}>
                <Text style={[styles.btnText, saved && { color: colors.green700 }]}>{saved ? 'Đã lưu' : 'Lưu'}</Text>
              </Pressable>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  redeem: { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: colors.surface },
  input: { flex: 1, height: 40, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, fontFamily: fonts.regular, color: colors.ink },
  msg: { fontFamily: fonts.regular, fontSize: 13, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderColor: 'transparent' },
  tabActive: { borderColor: colors.green700 },
  tabText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  left: { width: 86, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', padding: 6, gap: 4 },
  leftText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 10, textAlign: 'center' },
  body: { flex: 1, padding: 10, gap: 2 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  btn: { backgroundColor: colors.fill700, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 6, marginRight: 10 },
  btnSaved: { backgroundColor: colors.green50 },
  btnText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 12 },
}),
);
