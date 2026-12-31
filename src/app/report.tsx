import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '../components/ui';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { uid } from '../utils/format';
import { goBack } from '../utils/nav';

const PRODUCT_REASONS = ['Hàng giả, hàng nhái', 'Sản phẩm cấm buôn bán', 'Hình ảnh / mô tả sai sự thật', 'Giá bất thường', 'Nội dung phản cảm', 'Khác'];
const SHOP_REASONS = ['Shop lừa đảo', 'Shop bán hàng giả', 'Thái độ không tốt', 'Giao sai / không giao hàng', 'Khác'];
const REVIEW_REASONS = ['Xúc phạm, công kích', 'Nội dung phản cảm', 'Quảng cáo, spam', 'Đánh giá giả', 'Lộ thông tin cá nhân', 'Khác'];

export default function ReportScreen() {
  const { target, id, name: shown } = useLocalSearchParams<{ target: 'product' | 'shop' | 'review'; id: string; name?: string }>();
  const { state, dispatch, catalog } = useStore();
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const name = target === 'review' ? shown : target === 'shop' ? catalog.getShop(id)?.name : catalog.getProduct(id)?.name;
  const already = state.reports.some((r) => r.target === target && r.targetId === id);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={styles.head}>
        <Ionicons name="flag-outline" size={18} color={colors.red} />
        <Text style={styles.headText} numberOfLines={2}>
          Báo cáo {target === 'shop' ? 'shop' : target === 'review' ? 'đánh giá' : 'sản phẩm'}: {name}
        </Text>
      </View>
      {already ? <Text style={styles.notice}>Bạn đã báo cáo mục này. VHFresh đang xem xét.</Text> : null}
      <View style={styles.block}>
        {(target === 'shop' ? SHOP_REASONS : target === 'review' ? REVIEW_REASONS : PRODUCT_REASONS).map((r) => (
          <Pressable key={r} style={styles.option} onPress={() => setReason(r)}>
            <Ionicons name={reason === r ? 'radio-button-on' : 'radio-button-off'} size={20} color={colors.green700} />
            <Text style={styles.optionText}>{r}</Text>
          </Pressable>
        ))}
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="Mô tả thêm (không bắt buộc)"
          placeholderTextColor={colors.ink3}
          style={styles.input}
        />
      </View>
      <Button
        title="Gửi báo cáo"
        disabled={!reason}
        onPress={() => {
          if (!reason) return;
          dispatch({ type: 'report/add', report: { id: uid('R'), target, targetId: id, reason, note: note.trim() || undefined, at: Date.now() } });
          goBack();
        }}
        style={{ margin: 12 }}
      />
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, padding: 14 },
  headText: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  notice: { fontFamily: fonts.regular, fontSize: 13, color: colors.honey, backgroundColor: colors.honey50, padding: 12 },
  block: { backgroundColor: colors.surface, padding: 14, marginTop: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  optionText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  input: { minHeight: 80, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, marginTop: 8, fontFamily: fonts.regular, color: colors.ink, textAlignVertical: 'top' },
}),
);
