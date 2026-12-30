import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '../components/ui';
import { useCatalog } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { parseQr } from '../utils/qr';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const { getProduct, getShop } = useCatalog();
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');

  const handle = (raw: string) => {
    if (done) return;
    const t = parseQr(raw);
    if (!t) return setError('Mã này không phải mã QR của VHFresh.');
    if (!(t.target === 'shop' ? getShop(t.id) : getProduct(t.id))) return setError('Sản phẩm hoặc shop này không còn trên VHFresh.');
    setDone(true); // camera báo liên tục, chỉ mở một lần
    if (t.target === 'shop') router.replace({ pathname: '/shop/[id]', params: { id: t.id } });
    else router.replace({ pathname: '/product/[id]', params: { id: t.id } });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      {permission?.granted ? (
        <View style={styles.cameraBox}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={done ? undefined : ({ data }) => handle(data)}
          />
          <View style={styles.frame} pointerEvents="none" />
        </View>
      ) : (
        <View style={styles.ask}>
          <Text style={styles.text}>Cho phép dùng camera để quét mã QR của sản phẩm hoặc shop.</Text>
          {permission && !permission.canAskAgain ? (
            <Button title="Mở cài đặt" icon="settings-outline" onPress={() => Linking.openSettings()} />
          ) : (
            <Button title="Bật camera" icon="camera-outline" onPress={requestPermission} />
          )}
        </View>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.text}>Hoặc dán link sản phẩm:</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          value={manual}
          onChangeText={setManual}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://vhfresh.com.vn/san-pham/…"
          placeholderTextColor={colors.ink3}
          onSubmitEditing={() => handle(manual)}
          style={styles.input}
        />
        <Button title="Mở" onPress={() => handle(manual)} disabled={!manual.trim()} />
      </View>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  cameraBox: { width: '100%', maxWidth: 420, alignSelf: 'center', aspectRatio: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  frame: { width: '64%', aspectRatio: 1, borderWidth: 3, borderColor: colors.honey, borderRadius: 14 },
  ask: { backgroundColor: colors.surface, borderRadius: 14, padding: 20, gap: 14 },
  text: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2, lineHeight: 20 },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.red },
  input: { flex: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, backgroundColor: colors.surface, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
}),
);
