import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { flashPriceFor, listPrice } from '../../data/catalog';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { slotsFrom, slotStart } from '../../utils/flash';
import { uid, vnd } from '../../utils/format';
import { Button } from '../ui';

const PERCENTS = [10, 15, 20, 30];

/** Người bán đăng ký sản phẩm vào các khung giờ Flash Sale sắp tới. */
export function FlashPanel({ shopId }: { shopId: string }) {
  const { state, dispatch, catalog } = useStore();
  const slots = useMemo(() => slotsFrom(catalog.now, 4).filter((s) => !s.live), [catalog.now]);
  const mine = catalog.all.filter((p) => p.shopId === shopId && !p.hidden && !p.banned && (!p.review || p.review === 'approved'));
  const entries = state.flashEntries
    .filter((e) => mine.some((p) => p.id === e.productId) && slotStart(e.slot) + 24 * 3600_000 > catalog.now)
    .sort((a, b) => a.slot.localeCompare(b.slot));

  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [percent, setPercent] = useState(15);
  const [qty, setQty] = useState('20');
  const [error, setError] = useState('');

  const product = mine.find((p) => p.id === productId);
  const label = (key: string) => slotsFrom(slotStart(key), 1)[0].label;

  const submit = () => {
    const total = Number(qty.replace(/[^\d]/g, ''));
    if (!slot || !product) return setError('Chọn khung giờ và sản phẩm.');
    if (product.flashSale && !state.flashEntries.some((e) => e.productId === product.id)) return setError('Sản phẩm này đang trong chương trình Flash Sale của sàn.');
    if (state.flashEntries.some((e) => e.slot === slot && e.productId === product.id)) return setError('Sản phẩm đã đăng ký khung giờ này.');
    const stock = product.variants.reduce((s, v) => s + v.stock, 0);
    if (!total || total > stock) return setError(`Số lượng phải từ 1 đến ${stock} (tồn kho).`);
    dispatch({ type: 'flash/register', entry: { id: uid('F'), productId: product.id, slot, price: flashPriceFor(product, percent), total, sold: 0 } });
    setOpen(false);
    setProductId(null);
    setError('');
  };

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Text style={styles.title}>
          <Ionicons name="flash" size={15} color={colors.honey} /> Flash Sale của shop
        </Text>
        <Pressable onPress={() => setOpen((o) => !o)}>
          <Text style={styles.link}>{open ? 'Đóng' : '+ Đăng ký'}</Text>
        </Pressable>
      </View>
      {open ? (
        <View style={styles.form}>
          <Text style={styles.label}>Khung giờ</Text>
          <View style={styles.chips}>
            {slots.map((s) => (
              <Pressable key={s.key} style={[styles.chip, slot === s.key && styles.chipOn]} onPress={() => setSlot(s.key)}>
                <Text style={styles.chipText}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Sản phẩm</Text>
          {mine.length === 0 ? <Text style={styles.muted}>Shop chưa có sản phẩm đang bán (đã được duyệt).</Text> : null}
          <View style={styles.chips}>
            {mine.map((p) => (
              <Pressable key={p.id} style={[styles.chip, productId === p.id && styles.chipOn]} onPress={() => setProductId(p.id)}>
                <Text style={styles.chipText} numberOfLines={1}>
                  {p.name.length > 24 ? `${p.name.slice(0, 24)}…` : p.name}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Mức giảm</Text>
          <View style={styles.chips}>
            {PERCENTS.map((x) => (
              <Pressable key={x} style={[styles.chip, percent === x && styles.chipOn]} onPress={() => setPercent(x)}>
                <Text style={styles.chipText}>-{x}%</Text>
              </Pressable>
            ))}
          </View>
          {product ? (
            <Text style={styles.muted}>
              Giá Flash Sale: {vnd(flashPriceFor(product, percent))} (gốc {vnd(listPrice(product.variants[0]))})
            </Text>
          ) : null}
          <TextInput style={styles.input} value={qty} onChangeText={setQty} keyboardType="number-pad" placeholder="Số lượng bán Flash Sale" />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Đăng ký Flash Sale" onPress={submit} />
        </View>
      ) : null}
      {entries.length === 0 ? <Text style={styles.muted}>Chưa đăng ký khung giờ nào. Flash Sale giúp sản phẩm lên trang chủ và trang Flash Sale.</Text> : null}
      {entries.map((e) => {
        const p = mine.find((x) => x.id === e.productId);
        const ended = slotsFrom(slotStart(e.slot), 2)[1].start <= catalog.now;
        const live = !ended && slotStart(e.slot) <= catalog.now;
        return (
          <View key={e.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {p?.name}
              </Text>
              <Text style={styles.muted}>
                {label(e.slot)} · {vnd(e.price)} · {e.total} sp · {ended ? 'Đã kết thúc' : live ? 'Đang diễn ra' : 'Sắp diễn ra'}
              </Text>
            </View>
            {!live && !ended ? (
              <Pressable onPress={() => dispatch({ type: 'flash/unregister', id: e.id })} hitSlop={8}>
                <Ionicons name="trash-outline" size={18} color={colors.red} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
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
  label: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontFamily: fonts.regular, fontSize: 14, color: colors.ink, backgroundColor: colors.surface },
  error: { color: colors.red, fontFamily: fonts.regular, fontSize: 12 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderColor: colors.line },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
}),
);
