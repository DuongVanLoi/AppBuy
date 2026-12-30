import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { isRemote } from '../backend/client';
import { Button, Empty } from '../components/ui';
import { REFERRAL_REWARD, referralCodeOf, useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { formatDate, vnd } from '../utils/format';

const DEMO_FRIENDS = ['Minh Anh', 'Quốc Bảo', 'Thu Hà', 'Gia Huy', 'Ngọc Lan', 'Đức Thịnh'];

export default function ReferralScreen() {
  const { state, dispatch, callServer } = useStore();
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  if (!state.user)
    return <Empty icon="gift-outline" title="Đăng nhập để mời bạn bè" action={{ title: 'Đăng nhập', onPress: () => router.push('/login') }} />;

  const code = referralCodeOf(state.user);
  const hasOrdered = state.orders.length > 0;
  const earned = state.invited.length * REFERRAL_REWARD + (state.referralRewarded ? REFERRAL_REWARD : 0);
  const message = `Mua nông sản sạch trên VHFresh! Nhập mã ${code} khi đăng ký để nhận ${REFERRAL_REWARD.toLocaleString('vi-VN')} Xu cho đơn đầu tiên 🌱`;

  const apply = () => {
    const c = input.trim().toUpperCase();
    if (!/^VH[A-Z0-9]{6}$/.test(c)) return setError('Mã giới thiệu gồm VH và 6 ký tự, ví dụ VH1A2B3C.');
    if (c === code) return setError('Bạn không thể nhập mã của chính mình.');
    setError('');
    if (isRemote) callServer('apply_referral', { p_code: c }).catch((e: Error) => setError(e.message));
    else dispatch({ type: 'referral/apply', code: c });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={styles.hero}>
        <Ionicons name="gift" size={36} color={colors.honey} />
        <Text style={styles.heroTitle}>Mời bạn, cùng nhận {REFERRAL_REWARD.toLocaleString('vi-VN')} Xu</Text>
        <Text style={styles.heroSub}>Bạn bè nhập mã của bạn và nhận hàng đơn đầu tiên: cả hai cùng nhận Xu, dùng để giảm giá khi thanh toán (1 Xu = 1đ).</Text>
        <View style={styles.codeBox}>
          <Text style={styles.code}>{code}</Text>
          <Pressable
            onPress={async () => {
              await Clipboard.setStringAsync(code);
              setCopied(true);
            }}
            hitSlop={8}
          >
            <Text style={styles.copy}>{copied ? 'Đã chép' : 'Sao chép'}</Text>
          </Pressable>
        </View>
        <Button title="Chia sẻ mã mời" icon="share-social-outline" variant="honey" onPress={() => Share.share({ message }).catch(() => {})} style={{ alignSelf: 'stretch' }} />
      </View>

      <View style={styles.card}>
        <View style={styles.stats}>
          <Stat value={String(state.invited.length)} label="Bạn đã mời" />
          <Stat value={vnd(earned).replace('đ', '')} label="Xu đã nhận" />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Bạn được ai giới thiệu?</Text>
        {state.referredBy ? (
          <Text style={styles.muted}>
            Đã nhập mã <Text style={{ fontFamily: fonts.semibold, color: colors.ink }}>{state.referredBy}</Text>.{' '}
            {state.referralRewarded ? `Bạn đã nhận ${REFERRAL_REWARD.toLocaleString('vi-VN')} Xu.` : 'Bạn sẽ nhận Xu khi nhận hàng đơn đầu tiên.'}
          </Text>
        ) : hasOrdered ? (
          <Text style={styles.muted}>Mã giới thiệu chỉ áp dụng cho tài khoản chưa đặt đơn nào.</Text>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={styles.input}
                value={input}
                onChangeText={setInput}
                autoCapitalize="characters"
                placeholder="Nhập mã giới thiệu"
                maxLength={8}
              />
              <Button title="Áp dụng" onPress={apply} disabled={!input.trim()} />
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Bạn bè đã tham gia</Text>
        {state.invited.length === 0 ? <Text style={styles.muted}>Chưa có ai. Hãy chia sẻ mã của bạn!</Text> : null}
        {state.invited.map((f, i) => (
          <View key={`${f.name}-${i}`} style={styles.friend}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{f.name[0]}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{f.name}</Text>
              <Text style={styles.muted}>Đặt đơn đầu tiên · {formatDate(f.at)}</Text>
            </View>
            <Text style={styles.reward}>+{REFERRAL_REWARD.toLocaleString('vi-VN')} Xu</Text>
          </View>
        ))}
        {isRemote ? null : (
          <Button
            title="Giả lập: một bạn dùng mã của bạn (demo)"
            variant="ghost"
            onPress={() => dispatch({ type: 'referral/simulate', name: DEMO_FRIENDS[state.invited.length % DEMO_FRIENDS.length] })}
          />
        )}
      </View>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hero: { backgroundColor: colors.fill800, padding: 20, alignItems: 'center', gap: 10 },
  heroTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.white, textAlign: 'center' },
  heroSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.onFill, textAlign: 'center', lineHeight: 19 },
  codeBox: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.honey },
  code: { fontFamily: fonts.bold, fontSize: 22, letterSpacing: 2, color: colors.green800 },
  copy: { fontFamily: fonts.semibold, fontSize: 13, color: colors.honey },
  card: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 10 },
  stats: { flexDirection: 'row' },
  statValue: { fontFamily: fonts.bold, fontSize: 20, color: colors.ink },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, lineHeight: 18 },
  input: { flex: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, letterSpacing: 1 },
  error: { fontFamily: fonts.regular, fontSize: 12, color: colors.red },
  friend: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.green50, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 15, color: colors.green700 },
  name: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  reward: { fontFamily: fonts.semibold, fontSize: 13, color: colors.honey },
}),
);
