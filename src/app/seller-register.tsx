import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { isRemote, upload } from '../backend/client';
import { Button, Empty } from '../components/ui';
import { seedShops } from '../data/catalog';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { uid } from '../utils/format';
import { pickImage } from '../utils/media';

const PROVINCES = ['TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ', 'Hải Phòng', 'Đắk Lắk', 'Lâm Đồng', 'Khánh Hòa'];
const DEFAULT_LOGO = seedShops[0].logo;

/** Đăng ký mở shop trên VHFresh; quản trị viên duyệt thì shop mới hiện với người mua. */
export default function SellerRegister() {
  const { state, dispatch, callServer } = useStore();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState(PROVINCES[0]);
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState(state.user?.phone ?? '');
  const [logo, setLogo] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');

  if (!state.user) {
    return (
      <Empty
        icon="storefront-outline"
        title="Đăng nhập để mở shop"
        subtitle="Mỗi tài khoản có thể đăng ký một shop để bán hàng trên VHFresh."
        action={{ title: 'Đăng nhập', onPress: () => router.push('/login') }}
      />
    );
  }
  const mine = state.customShops.find((s) => s.ownerId === state.user!.id);

  // Có máy chủ: chỉ hiện các shop mình được quản lý (quản trị viên có thêm shop của sàn)
  const others = isRemote ? (state.server?.shops ?? []).filter((s) => s.managed && s.id !== mine?.id) : seedShops;

  const submit = () => {
    const n = name.trim();
    if (n.length < 3) return setError('Tên shop cần ít nhất 3 ký tự.');
    if (state.customShops.some((s) => s.name.toLowerCase() === n.toLowerCase()) || others.some((s) => s.name.toLowerCase() === n.toLowerCase()))
      return setError('Tên shop đã tồn tại, vui lòng chọn tên khác.');
    if (!/^0\d{9}$/.test(phone.replace(/\s/g, ''))) return setError('Số điện thoại liên hệ không hợp lệ.');
    if (!agree) return setError('Vui lòng đồng ý với Quy định dành cho người bán.');
    if (isRemote) {
      setError('');
      setBusy(true);
      (async () => {
        const id = await callServer<string>('register_shop', {
          p: { name: n, phone: phone.replace(/\s/g, ''), location, description: description.trim(), logo: await upload(logo ?? DEFAULT_LOGO) },
        });
        dispatch({ type: 'seller/use', shopId: id });
        router.replace('/seller');
      })()
        .catch((e: Error) => setError(e.message))
        .finally(() => setBusy(false));
      return;
    }
    dispatch({
      type: 'shop/register',
      shop: {
        id: uid('S'),
        name: n,
        logo: logo ?? DEFAULT_LOGO,
        isMall: false,
        rating: 5,
        followers: 0,
        responseRate: 100,
        location,
        joinedYears: 0,
        description: description.trim() || `${n} – shop mới trên VHFresh.`,
        ownerId: state.user!.id,
        createdAt: Date.now(),
      },
    });
    router.replace('/seller');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {mine ? (
          <Pressable style={styles.mine} onPress={() => {
              dispatch({ type: 'seller/use', shopId: mine.id });
              router.replace('/seller');
            }}>
            <Image source={mine.logo} style={styles.mineLogo} />
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Shop của bạn: {mine.name}</Text>
              <Text style={styles.muted}>Bấm để vào quản lý</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </Pressable>
        ) : (
          <>
            <View style={styles.hero}>
              <Ionicons name="storefront" size={34} color={colors.white} />
              <Text style={styles.heroTitle}>Bán hàng cùng VHFresh</Text>
              <Text style={styles.heroSub}>Miễn phí mở shop · Tiếp cận khách hàng yêu thực phẩm sạch</Text>
            </View>
            <View style={styles.block}>
              <Text style={styles.label}>Logo shop</Text>
              <Pressable style={styles.logoPick} onPress={async () => setLogo((await pickImage()) ?? logo)}>
                {logo ? <Image source={logo} style={styles.logoImg} /> : <Ionicons name="camera-outline" size={26} color={colors.green700} />}
              </Pressable>
              <Text style={styles.label}>Tên shop</Text>
              <TextInput value={name} onChangeText={setName} placeholder="VD: Nông sản Đà Lạt Xanh" placeholderTextColor={colors.ink3} style={styles.input} maxLength={40} />
              <Text style={styles.label}>Số điện thoại liên hệ</Text>
              <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="09xxxxxxxx" placeholderTextColor={colors.ink3} style={styles.input} />
              <Text style={styles.label}>Kho hàng / nơi gửi hàng</Text>
              <View style={styles.chips}>
                {PROVINCES.map((p) => (
                  <Pressable key={p} onPress={() => setLocation(p)} style={[styles.chip, location === p && styles.chipOn]}>
                    <Text style={[styles.chipText, location === p && { color: colors.green700 }]}>{p}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Giới thiệu shop</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder="Shop bán gì, nguồn gốc sản phẩm…"
                placeholderTextColor={colors.ink3}
                style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              />
              <Pressable style={styles.agree} onPress={() => setAgree(!agree)}>
                <Ionicons name={agree ? 'checkbox' : 'square-outline'} size={20} color={colors.green700} />
                <Text style={styles.muted}>Tôi đồng ý với Quy định dành cho người bán của VHFresh</Text>
              </Pressable>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Đăng ký mở shop" onPress={submit} loading={busy} style={{ margin: 12 }} />
          </>
        )}

        {others.length ? <Text style={styles.section}>{isRemote ? 'Shop bạn quản lý' : 'Hoặc quản lý shop mẫu (demo)'}</Text> : null}
        {others.map((s) => (
          <Pressable
            key={s.id}
            style={styles.demoRow}
            onPress={() => {
              dispatch({ type: 'seller/use', shopId: s.id });
              router.replace('/seller');
            }}
          >
            <Image source={s.logo} style={styles.mineLogo} />
            <Text style={[styles.label, { flex: 1, marginTop: 0 }]}>{s.name}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </Pressable>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hero: { backgroundColor: colors.fill700, padding: 22, alignItems: 'center', gap: 6 },
  heroTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.white },
  heroSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.onFill, textAlign: 'center' },
  block: { backgroundColor: colors.surface, padding: 14, gap: 6 },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, marginTop: 6 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, flex: 1 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 10, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  logoPick: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.green600, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: 72, height: 72 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  agree: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  error: { color: colors.red, fontFamily: fonts.regular, fontSize: 13, paddingHorizontal: 12, paddingTop: 10 },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, padding: 14 },
  mineLogo: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cream2 },
  section: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink3, padding: 14, paddingBottom: 6 },
  demoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line },
}),
);
