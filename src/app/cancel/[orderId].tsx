import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Empty } from '../../components/ui';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { vnd } from '../../utils/format';
import { goBack } from '../../utils/nav';

const BUYER_REASONS = [
  'Muốn thay đổi địa chỉ giao hàng',
  'Muốn thay đổi sản phẩm / số lượng',
  'Tìm thấy giá rẻ hơn ở chỗ khác',
  'Đổi ý, không muốn mua nữa',
  'Thủ tục thanh toán rắc rối',
  'Khác',
];
const SELLER_REASONS = ['Hết hàng', 'Không liên lạc được người mua', 'Địa chỉ giao hàng không hợp lệ', 'Người mua yêu cầu hủy', 'Khác'];

export default function CancelScreen() {
  const { orderId, as } = useLocalSearchParams<{ orderId: string; as?: string }>();
  const asSeller = as === 'seller';
  const { state, dispatch } = useStore();
  const order = state.orders.find((o) => o.id === orderId);
  const [reason, setReason] = useState<string | null>(null);
  const [other, setOther] = useState('');
  if (!order) return <Empty icon="alert-circle-outline" title="Không tìm thấy đơn hàng" />;
  const reasons = asSeller ? SELLER_REASONS : BUYER_REASONS;
  const prepaid = order.payment !== 'cod';
  const finalReason = reason === 'Khác' ? other.trim() || 'Khác' : reason;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={styles.info}>
        <Ionicons name="information-circle-outline" size={18} color={colors.honey} />
        <Text style={styles.infoText}>
          {prepaid
            ? `Đơn đã thanh toán trước: ${vnd(order.total)} sẽ được hoàn ngay vào Ví VHFresh Pay của người mua.`
            : 'Đơn thanh toán khi nhận hàng (COD) nên không phát sinh hoàn tiền.'}
          {order.coinsUsed ? ` ${order.coinsUsed} Xu đã dùng cũng được hoàn lại.` : ''}
        </Text>
      </View>
      <View style={styles.block}>
        <Text style={styles.title}>{asSeller ? 'Lý do người bán hủy đơn' : 'Chọn lý do hủy'}</Text>
        {reasons.map((r) => (
          <Pressable key={r} style={styles.option} onPress={() => setReason(r)}>
            <Ionicons name={reason === r ? 'radio-button-on' : 'radio-button-off'} size={20} color={colors.green700} />
            <Text style={styles.optionText}>{r}</Text>
          </Pressable>
        ))}
        {reason === 'Khác' ? (
          <TextInput value={other} onChangeText={setOther} placeholder="Nhập lý do" placeholderTextColor={colors.ink3} style={styles.input} />
        ) : null}
      </View>
      <Button
        title="Xác nhận hủy đơn"
        disabled={!finalReason}
        onPress={() => {
          if (!finalReason) return;
          dispatch({ type: 'orders/cancel', id: order.id, by: asSeller ? 'seller' : 'buyer', reason: finalReason });
          goBack('/orders');
        }}
        style={{ margin: 12 }}
      />
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  info: { flexDirection: 'row', gap: 8, backgroundColor: colors.honey50, padding: 12 },
  infoText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  block: { backgroundColor: colors.surface, padding: 14, marginTop: 10 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, marginBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  optionText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, fontFamily: fonts.regular, color: colors.ink },
}),
);
