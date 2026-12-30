import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Empty } from '../components/ui';
import { useCatalog } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { qrValue } from '../utils/qr';

/** Mã QR của một sản phẩm hoặc shop để người khác quét bằng app. */
export default function QrScreen() {
  const { target, id } = useLocalSearchParams<{ target: 'product' | 'shop'; id: string }>();
  const { getProduct, getShop } = useCatalog();
  const name = target === 'shop' ? getShop(id)?.name : getProduct(id)?.name;
  if (!name) return <Empty icon="qr-code-outline" title="Không tìm thấy nội dung" />;
  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <QRCode value={qrValue({ target, id })} size={220} color="#143d1e" backgroundColor="#ffffff" />
      </View>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.muted}>Mở VHFresh, bấm biểu tượng quét mã ở trang chủ rồi đưa camera vào mã này.</Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  root: { flex: 1, alignItems: 'center', padding: 24, gap: 14 },
  card: { backgroundColor: '#ffffff', padding: 20, borderRadius: 14, marginTop: 20 }, // QR luôn cần nền trắng để máy đọc được
  name: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink, textAlign: 'center' },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3, textAlign: 'center', lineHeight: 19 },
}),
);
