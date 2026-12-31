import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { isRemote } from '../backend/client';
import { Button, Empty } from '../components/ui';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { vnd } from '../utils/format';

const WORD = 'XOA';

export default function DeleteAccountScreen() {
  const { state, submit } = useStore();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!state.user) return <Empty icon="person-outline" title="Bạn chưa đăng nhập" />;

  // Máy chủ kiểm tra lại các điều kiện này; báo trước ở đây để người dùng biết việc cần làm
  const openOrders = state.orders.filter((o) => ['pending', 'packing', 'shipping'].includes(o.status)).length;
  const blockers = [
    openOrders ? `Còn ${openOrders} đơn hàng chưa hoàn tất. Hãy nhận hoặc hủy đơn trước.` : '',
    state.wallet > 0 ? `Ví còn ${vnd(state.wallet)}. Hãy rút hết tiền trước.` : '',
    state.payouts.some((p) => p.status === 'pending') ? 'Còn yêu cầu rút tiền đang chờ xử lý.' : '',
  ].filter(Boolean);

  const remove = () => {
    setBusy(true);
    setError('');
    submit({ type: 'account/delete' })
      .then(() => router.replace('/account'))
      .catch((e: Error) => {
        setError(e.message);
        setBusy(false);
      });
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
      <View style={styles.block}>
        <Text style={styles.title}>Xóa tài khoản {state.user.phone}</Text>
        <Text style={styles.body}>
          {isRemote
            ? 'Hồ sơ, địa chỉ, tin nhắn, ảnh đã tải lên, voucher và Xu của bạn bị xóa ngay và không khôi phục được. Đơn hàng cũ được giữ cho sổ sách nhưng bỏ thông tin cá nhân.'
            : 'Bản demo: mọi dữ liệu của app trên máy này bị xóa, gồm cả đơn hàng, shop và cài đặt đã thử.'}
        </Text>
        {state.coins ? <Text style={styles.body}>Bạn sẽ mất {state.coins.toLocaleString('vi-VN')} Xu.</Text> : null}
        {state.customShops.some((s) => s.ownerId === state.user?.id) ? <Text style={styles.body}>Shop của bạn sẽ đóng cửa và mọi sản phẩm bị gỡ.</Text> : null}
      </View>
      {blockers.length ? (
        <View style={styles.block}>
          {blockers.map((b) => (
            <View key={b} style={{ flexDirection: 'row', gap: 8 }}>
              <Ionicons name="alert-circle-outline" size={18} color={colors.red} />
              <Text style={[styles.body, { flex: 1 }]}>{b}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.block}>
          <Text style={styles.body}>Gõ {WORD} để xác nhận.</Text>
          <TextInput value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} placeholder={WORD} placeholderTextColor={colors.ink3} style={styles.input} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Xóa vĩnh viễn" onPress={remove} loading={busy} disabled={typed.trim().toUpperCase() !== WORD} style={{ backgroundColor: colors.fillRed }} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  block: { backgroundColor: colors.surface, marginTop: 10, padding: 14, gap: 10 },
  title: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2, lineHeight: 21 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, height: 44, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  error: { fontFamily: fonts.regular, fontSize: 13, color: colors.red },
}),
);
