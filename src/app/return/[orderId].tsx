import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Empty } from '../../components/ui';
import { isRemote } from '../../backend/client';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { vnd } from '../../utils/format';
import { goBack } from '../../utils/nav';

const REASONS = [
  'Sản phẩm bị lỗi, hư hỏng',
  'Giao sai sản phẩm / sai phân loại',
  'Thiếu hàng',
  'Sản phẩm khác mô tả',
  'Hết hạn sử dụng',
  'Khác',
];

export default function ReturnScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { state, dispatch } = useStore();
  const order = state.orders.find((o) => o.id === orderId);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  if (!order) return <Empty icon="alert-circle-outline" title="Không tìm thấy đơn hàng" />;

  const submit = () => {
    if (!reason) return;
    dispatch({ type: 'return/request', id: order.id, reason, note: note.trim() || undefined });
    goBack('/orders');
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={styles.info}>
        <Ionicons name="shield-checkmark-outline" size={18} color={colors.green700} />
        <Text style={styles.infoText}>Bạn có 7 ngày kể từ khi nhận hàng để yêu cầu trả hàng/hoàn tiền.</Text>
      </View>
      <View style={styles.block}>
        <Text style={styles.title}>Lý do trả hàng</Text>
        {REASONS.map((r) => (
          <Pressable key={r} style={styles.option} onPress={() => setReason(r)}>
            <Ionicons name={reason === r ? 'radio-button-on' : 'radio-button-off'} size={20} color={colors.green700} />
            <Text style={styles.optionText}>{r}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.block}>
        <Text style={styles.title}>Mô tả thêm</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="Mô tả tình trạng sản phẩm để người bán xử lý nhanh hơn"
          placeholderTextColor={colors.ink3}
          style={styles.input}
        />
      </View>
      <View style={[styles.block, { flexDirection: 'row', justifyContent: 'space-between' }]}>
        <Text style={styles.title}>Số tiền hoàn lại</Text>
        <Text style={styles.refund}>{vnd(order.total)}</Text>
      </View>
      {isRemote ? (
        <Text style={[styles.infoText, { paddingHorizontal: 14, paddingTop: 10 }]}>
          {order.payment === 'wallet' ? 'Khi shop đồng ý, tiền được hoàn vào Ví VHFresh Pay.' : 'Đơn COD: khi đồng ý trả hàng, shop hoàn tiền trực tiếp cho bạn. Hãy nhắn shop để thống nhất cách nhận tiền.'}
        </Text>
      ) : null}
      <Button title="Gửi yêu cầu" onPress={submit} disabled={!reason} style={{ margin: 12 }} />
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  info: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.green50, padding: 12 },
  infoText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.green800 },
  block: { backgroundColor: colors.surface, padding: 14, marginTop: 10 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, marginBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  optionText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  input: { minHeight: 90, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, fontFamily: fonts.regular, color: colors.ink, textAlignVertical: 'top' },
  refund: { fontFamily: fonts.bold, fontSize: 16, color: colors.honey },
}),
);
