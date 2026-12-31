import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { isRemote } from '../../backend/client';
import { registerPush } from '../../backend/push';
import { Button, Empty } from '../../components/ui';
import { DEMO_BANK } from '../../data/settings';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { isUnpaid } from '../../utils/finance';
import { formatDate, vnd } from '../../utils/format';
import { vietQr } from '../../utils/vietqr';

/** Hướng dẫn chuyển khoản cho một lần đặt hàng (có thể gồm nhiều đơn của nhiều shop). */
export default function PayScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { state } = useStore();
  const [copied, setCopied] = useState('');
  useEffect(() => {
    registerPush(true);
  }, []);
  const orders = state.orders.filter((o) => o.payCode === code);
  const { bank, bankExpireHours } = state.settings;
  const goOrders = () => {
    router.replace('/');
    router.push('/orders');
  };

  if (!orders.length) return <Empty icon="receipt-outline" title="Không tìm thấy khoản thanh toán" subtitle="Nếu bạn vừa đặt hàng, hãy chờ vài giây để đơn được tải về." action={{ title: 'Đơn mua', onPress: goOrders }} />;
  const waiting = orders.filter((o) => isUnpaid(o) && o.status === 'pending');
  if (!waiting.length) {
    const paid = orders.some((o) => o.paidAt);
    return (
      <Empty
        icon={paid ? 'checkmark-circle-outline' : 'close-circle-outline'}
        title={paid ? 'VHFresh đã nhận được tiền' : 'Đơn đã bị hủy'}
        subtitle={paid ? 'Người bán sẽ xác nhận và chuẩn bị hàng cho bạn.' : 'Nếu bạn đã lỡ chuyển khoản, số tiền sẽ được cộng vào Ví VHFresh Pay sau khi VHFresh đối chiếu.'}
        action={{ title: 'Xem đơn mua', onPress: goOrders }}
      />
    );
  }
  if (!bank) return <Empty icon="business-outline" title="Tạm ngừng nhận chuyển khoản" subtitle="Hãy hủy đơn và đặt lại bằng phương thức khác, hoặc gọi hotline 0936 658 231." />;

  const due = waiting.reduce((s, o) => s + o.total, 0);
  const demo = !isRemote && bank.account === DEMO_BANK.account;
  const copy = async (label: string, value: string) => {
    await Clipboard.setStringAsync(value);
    setCopied(label);
  };
  const lines: [string, string, string?][] = [
    ['Ngân hàng', bank.name],
    ['Số tài khoản', bank.account, bank.account],
    ['Chủ tài khoản', bank.holder],
    ['Số tiền', vnd(due), String(due)],
    ['Nội dung', code, code],
  ];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Số tiền cần chuyển</Text>
        <Text style={styles.heroValue}>{vnd(due)}</Text>
        <Text style={styles.heroLabel}>Trước {formatDate(waiting[0].createdAt + bankExpireHours * 3600_000)}, sau đó đơn sẽ tự hủy</Text>
      </View>
      {demo ? <Text style={styles.demo}>Bản demo: đây không phải mã chuyển tiền thật. Vào Quản trị sàn › Tiền để giả lập việc đã nhận tiền.</Text> : null}
      <View style={styles.block}>
        <View style={styles.qr}>
          <QRCode value={demo ? 'VHFresh demo - khong chuyen tien' : vietQr(bank, due, code)} size={220} color="#143d1e" backgroundColor="#ffffff" ecl="M" />
        </View>
        <Text style={styles.muted}>Mở app ngân hàng, chọn quét QR. Số tiền và nội dung được điền sẵn.</Text>
      </View>
      <View style={styles.block}>
        {lines.map(([label, value, raw]) => (
          <View key={label} style={styles.line}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value} selectable>
              {value}
            </Text>
            {raw ? (
              <Pressable onPress={() => copy(label, raw)} hitSlop={8} accessibilityLabel={`Sao chép ${label}`}>
                <Ionicons name={copied === label ? 'checkmark' : 'copy-outline'} size={18} color={colors.green700} />
              </Pressable>
            ) : (
              <View style={{ width: 18 }} />
            )}
          </View>
        ))}
      </View>
      <View style={styles.note}>
        <Ionicons name="alert-circle-outline" size={18} color={colors.honey} />
        <Text style={styles.noteText}>
          Giữ nguyên nội dung {code} để VHFresh nhận ra khoản tiền của bạn. Đơn được chuyển cho người bán sau khi VHFresh đối chiếu tài khoản ngân hàng, thường trong giờ làm việc.
        </Text>
      </View>
      <Button title="Tôi đã chuyển khoản" onPress={goOrders} style={{ margin: 12 }} />
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hero: { backgroundColor: colors.fill800, padding: 20, alignItems: 'center', gap: 6 },
  heroLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.onFill, textAlign: 'center' },
  heroValue: { fontFamily: fonts.bold, fontSize: 28, color: colors.white },
  demo: { fontFamily: fonts.medium, fontSize: 13, color: colors.honey, backgroundColor: colors.honey50, padding: 12, textAlign: 'center', lineHeight: 19 },
  block: { backgroundColor: colors.surface, marginTop: 10, padding: 14, gap: 12 },
  qr: { alignSelf: 'center', backgroundColor: '#ffffff', padding: 14, borderRadius: 12 }, // QR luôn cần nền trắng để máy đọc được
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3, textAlign: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { width: 110, fontFamily: fonts.regular, fontSize: 13, color: colors.ink3 },
  value: { flex: 1, textAlign: 'right', fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  note: { flexDirection: 'row', gap: 8, backgroundColor: colors.honey50, padding: 12, marginTop: 10 },
  noteText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.ink2, lineHeight: 19 },
}),
);
