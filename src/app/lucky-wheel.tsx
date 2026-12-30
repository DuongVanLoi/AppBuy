import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import { isRemote } from '../backend/client';
import { Button, Empty } from '../components/ui';
import type { Voucher } from '../data/types';
import { type SpinPrize, useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { dayKey } from '../utils/day';
import { formatDate, uid } from '../utils/format';

type Segment = { short: string; label: string; weight: number; coins?: number; voucher?: Pick<Voucher, 'title' | 'type' | 'value' | 'minOrder'> };

// Tổng trọng số = 100, nên trọng số cũng là tỉ lệ trúng (%), hiển thị công khai bên dưới vòng quay.
const SEGMENTS: Segment[] = [
  { short: '100 Xu', label: '100 Xu', weight: 30, coins: 100 },
  { short: 'Giảm 10k', label: 'Voucher giảm 10.000đ', weight: 10, voucher: { title: 'Giảm 10k đơn từ 100k', type: 'amount', value: 10000, minOrder: 100000 } },
  { short: '200 Xu', label: '200 Xu', weight: 20, coins: 200 },
  { short: 'May mắn', label: 'Chúc bạn may mắn lần sau', weight: 12 },
  { short: '500 Xu', label: '500 Xu', weight: 10, coins: 500 },
  { short: 'Freeship', label: 'Voucher giảm 20.000đ phí ship', weight: 12, voucher: { title: 'Giảm 20k phí vận chuyển', type: 'freeship', value: 20000, minOrder: 0 } },
  { short: '2.000 Xu', label: '2.000 Xu', weight: 2, coins: 2000 },
  { short: 'Giảm 20k', label: 'Voucher giảm 20.000đ', weight: 4, voucher: { title: 'Giảm 20k đơn từ 200k', type: 'amount', value: 20000, minOrder: 200000 } },
];
const STEP = 360 / SEGMENTS.length;
const R = 100;

function pickSegment(): number {
  let x = Math.random() * SEGMENTS.reduce((s, g) => s + g.weight, 0);
  for (let i = 0; i < SEGMENTS.length; i++) {
    x -= SEGMENTS[i].weight;
    if (x < 0) return i;
  }
  return 0;
}

function toPrize(seg: Segment): SpinPrize {
  if (!seg.voucher) return { label: seg.label, coins: seg.coins };
  const id = uid('W');
  return { label: seg.label, voucher: { id, code: `QUAY${id.slice(-4)}`, expiresInDays: 7, createdAt: Date.now(), ...seg.voucher } };
}

const point = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
};

export default function LuckyWheelScreen() {
  const { state, dispatch, callServer, catalog } = useStore();
  const { width } = useWindowDimensions();
  const size = Math.min(width - 40, 340);
  const [angle] = useState(() => new Animated.Value(0));
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState('');

  if (!state.user)
    return <Empty icon="gift-outline" title="Đăng nhập để quay thưởng" action={{ title: 'Đăng nhập', onPress: () => router.push('/login') }} />;

  const done = state.lastSpinDay === dayKey(new Date(catalog.now));
  // Đang quay thì chưa hiện kết quả mới nhất trong lịch sử
  const history = spinning && done ? state.spins.slice(1) : state.spins;

  const spin = () => {
    setSpinning(true);
    setResult(null);
    setError('');
    if (isRemote) {
      // Máy chủ quay và cộng thưởng; vòng quay chỉ dừng đúng ô máy chủ trả về
      callServer<number>('spin_wheel')
        .then(animate)
        .catch((e: Error) => {
          setSpinning(false);
          setError(e.message);
        });
      return;
    }
    const i = pickSegment();
    // Ghi thưởng ngay, nên thoát trang giữa chừng cũng không mất lượt
    dispatch({ type: 'spin/result', day: dayKey(new Date()), prize: toPrize(SEGMENTS[i]) });
    animate(i);
  };

  const animate = (i: number) => {
    angle.setValue(0);
    Animated.timing(angle, {
      toValue: 360 * 5 - (i + 0.5) * STEP,
      duration: 4200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setSpinning(false);
      setResult(SEGMENTS[i].label);
    });
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Vòng quay may mắn</Text>
        <Text style={styles.heroSub}>Mỗi ngày 1 lượt miễn phí · Trúng Xu và voucher</Text>
        <View style={{ width: size, height: size + 14, alignItems: 'center', justifyContent: 'flex-end' }}>
          <Animated.View style={{ width: size, height: size, transform: [{ rotate: angle.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] }) }] }}>
            <Svg width={size} height={size} viewBox="-106 -106 212 212">
              <Circle r={105} fill={colors.honey} />
              {SEGMENTS.map((s, i) => (
                <G key={s.short}>
                  <Path d={`M0 0 L${point(i * STEP, R)} A${R} ${R} 0 0 1 ${point((i + 1) * STEP, R)} Z`} fill={i % 2 ? '#256a34' : '#fdf3e0'} />
                  <G rotation={(i + 0.5) * STEP}>
                    <SvgText y={-70} textAnchor="middle" fontSize={12} fontFamily={fonts.bold} fill={i % 2 ? '#ffffff' : '#1d5229'}>
                      {s.short}
                    </SvgText>
                  </G>
                </G>
              ))}
              <Circle r={14} fill="#ffffff" />
              <Circle r={8} fill={colors.honey} />
            </Svg>
          </Animated.View>
          <Ionicons name="caret-down" size={40} color={colors.red} style={styles.pointer} />
        </View>
        {result ? (
          <View style={styles.result} accessibilityLiveRegion="polite">
            <Text style={styles.resultText}>{result.startsWith('Chúc') ? result : `Bạn trúng ${result}!`}</Text>
          </View>
        ) : null}
        {error ? <Text style={styles.heroSub}>{error}</Text> : null}
        <Button
          title={spinning ? 'Đang quay…' : done ? 'Hết lượt hôm nay · quay lại ngày mai' : 'Quay ngay'}
          variant="honey"
          disabled={spinning || done}
          onPress={spin}
          style={{ alignSelf: 'stretch' }}
        />
      </View>

      <View style={styles.block}>
        <Text style={styles.title}>Lịch sử quay</Text>
        {history.length === 0 ? <Text style={styles.muted}>Chưa có lượt quay nào.</Text> : null}
        {history.map((h) => (
          <View key={h.at} style={styles.row}>
            <Text style={styles.text}>{h.prize}</Text>
            <Text style={styles.muted}>{formatDate(h.at)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.block}>
        <Text style={styles.title}>Tỉ lệ trúng</Text>
        {SEGMENTS.map((s) => (
          <View key={s.label} style={styles.row}>
            <Text style={styles.text}>{s.label}</Text>
            <Text style={styles.muted}>{s.weight}%</Text>
          </View>
        ))}
        <Text style={styles.muted}>Xu cộng ngay vào tài khoản. Voucher nằm trong Kho voucher.</Text>
      </View>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hero: { backgroundColor: colors.fill800, padding: 20, alignItems: 'center', gap: 12 },
  heroTitle: { fontFamily: fonts.serif, fontSize: 24, color: colors.white },
  heroSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.white, opacity: 0.85, textAlign: 'center' },
  pointer: { position: 'absolute', top: -8 },
  result: { backgroundColor: colors.surface, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  resultText: { fontFamily: fonts.bold, fontSize: 16, color: colors.green800, textAlign: 'center' },
  block: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  text: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
}),
);
