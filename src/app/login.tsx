import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { isRemote, sendOtp as requestOtp, verifyOtp } from '../backend/client';
import { Button } from '../components/ui';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { uid } from '../utils/format';
import { goBack } from '../utils/nav';

// Có máy chủ: mã OTP gửi qua SMS (Supabase Auth). Dữ liệu mẫu: mã giả 123456.
export default function LoginScreen() {
  const { dispatch, callServer } = useStore();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const validPhone = /^0\d{9}$/.test(phone.trim());

  const sendOtp = () => {
    if (!validPhone) return setError('Số điện thoại gồm 10 số, bắt đầu bằng 0.');
    setError('');
    if (!isRemote) return setStep('otp');
    setBusy(true);
    requestOtp(phone.trim())
      .then(() => setStep('otp'))
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };

  const verify = () => {
    if (isRemote) {
      setError('');
      setBusy(true);
      verifyOtp(phone.trim(), otp)
        .then(() => {
          if (name.trim()) callServer('update_profile', { p: { name: name.trim() } }).catch(() => {});
          goBack();
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setBusy(false));
      return;
    }
    if (otp !== '123456') return setError('Mã OTP không đúng.');
    dispatch({ type: 'login', user: { id: uid('U'), phone: phone.trim(), name: name.trim() || 'Khách hàng VHFresh' } });
    goBack();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
        <Image source={require('../../assets/brand/logo-mark.png')} style={styles.logo} contentFit="contain" />
        <Image source={require('../../assets/brand/logo-word.png')} style={styles.word} contentFit="contain" tintColor={colors.green800} />
        <Text style={styles.slogan}>Sạch Từ Đất, Lành Từ Tâm</Text>

        {step === 'phone' ? (
          <View style={{ width: '100%', gap: 12, marginTop: 28 }}>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="Số điện thoại"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              maxLength={10}
            />
            <TextInput value={name} onChangeText={setName} placeholder="Họ tên (không bắt buộc)" placeholderTextColor={colors.ink3} style={styles.input} />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Tiếp tục" onPress={sendOtp} disabled={!phone} loading={busy} />
            <Text style={styles.legal}>
              Bằng việc tiếp tục, bạn đồng ý với{' '}
              <Text style={styles.link} onPress={() => router.push('/terms')}>
                Điều khoản sử dụng
              </Text>{' '}
              và{' '}
              <Text style={styles.link} onPress={() => router.push('/privacy')}>
                Chính sách bảo mật
              </Text>
              .
            </Text>
          </View>
        ) : (
          <View style={{ width: '100%', gap: 12, marginTop: 28 }}>
            <Text style={styles.hint}>Nhập mã OTP gửi tới {phone}</Text>
            <TextInput
              value={otp}
              onChangeText={setOtp}
              keyboardType="number-pad"
              placeholder="Mã OTP 6 số"
              placeholderTextColor={colors.ink3}
              style={[styles.input, { textAlign: 'center', letterSpacing: 6, fontSize: 18 }]}
              maxLength={6}
              autoFocus
            />
            {isRemote ? null : <Text style={styles.demo}>Bản demo: nhập 123456</Text>}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Đăng nhập" onPress={verify} disabled={otp.length < 6} loading={busy} />
            <Button title="Đổi số điện thoại" variant="ghost" onPress={() => { setStep('phone'); setOtp(''); setError(''); }} />
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  wrap: { alignItems: 'center', padding: 24, paddingTop: 40 },
  logo: { width: 90, height: 90 },
  word: { width: 180, height: 42, marginTop: 8 },
  slogan: { fontFamily: fonts.serifItalic, fontSize: 15, color: colors.green600, marginTop: 4 },
  input: { height: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 14, backgroundColor: colors.surface, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  error: { color: colors.red, fontFamily: fonts.regular, fontSize: 13 },
  legal: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, textAlign: 'center', lineHeight: 18 },
  link: { color: colors.green700, fontFamily: fonts.medium },
  hint: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2, textAlign: 'center' },
  demo: { fontFamily: fonts.regular, fontSize: 12, color: colors.honey, textAlign: 'center' },
}),
);
