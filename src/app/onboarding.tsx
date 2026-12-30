import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../components/ui';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const SLIDES: { icon: IconName; title: string; body: string; points: string[] }[] = [
  {
    icon: 'leaf',
    title: 'Nông sản sạch từ nhà vườn',
    body: 'Sản phẩm thuần chay, tự nhiên từ VHFresh và các shop đối tác trên cả nước.',
    points: ['Shop Mall chính hãng', 'Đánh giá thật từ người mua', 'Hỏi đáp trực tiếp với shop'],
  },
  {
    icon: 'flash',
    title: 'Săn deal mỗi ngày',
    body: 'Flash Sale 4 khung giờ, voucher shop, combo mua nhiều và Xu thưởng cho mỗi đơn hàng.',
    points: ['Flash Sale 0h · 9h · 12h · 20h', 'Điểm danh, vòng quay nhận Xu', 'Mời bạn bè nhận 10.000 Xu'],
  },
  {
    icon: 'car',
    title: 'Giao tận nhà, yên tâm mua',
    body: 'Theo dõi đơn từng chặng, thanh toán khi nhận hàng hoặc ví VHFresh Pay.',
    points: ['Freeship đơn từ 1.000.000đ', 'Đổi trả trong 7 ngày', 'Hoàn tiền khi trả hàng'],
  },
];

export default function Onboarding() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { dispatch } = useStore();
  const [page, setPage] = useState(0);
  const [height, setHeight] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const last = page === SLIDES.length - 1;

  const finish = (to: '/' | '/login') => {
    dispatch({ type: 'onboarding/done' });
    router.replace('/');
    if (to === '/login') router.push('/login');
  };
  const goTo = (i: number) => {
    scroller.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.top}>
        <Image source={require('../../assets/brand/logo-word.png')} style={{ width: 120, height: 36 }} contentFit="contain" tintColor={colors.green800} />
        {!last ? (
          <Pressable onPress={() => finish('/')} hitSlop={10}>
            <Text style={styles.skip}>Bỏ qua</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {SLIDES.map((s) => (
          <View key={s.title} style={[styles.slide, { width, minHeight: height }]}>
            <View style={styles.circle}>
              <Ionicons name={s.icon} size={72} color={colors.green700} />
            </View>
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.body}>{s.body}</Text>
            <View style={styles.points}>
              {s.points.map((p) => (
                <View key={p} style={styles.point}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.honey} />
                  <Text style={styles.pointText}>{p}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {SLIDES.map((s, i) => (
          <Pressable key={s.title} onPress={() => goTo(i)} hitSlop={6}>
            <View style={[styles.dot, i === page && styles.dotOn]} />
          </Pressable>
        ))}
      </View>
      <View style={{ paddingHorizontal: 20, gap: 10 }}>
        {last ? (
          <>
            <Button title="Bắt đầu mua sắm" onPress={() => finish('/')} />
            <Button title="Đăng nhập / Đăng ký" variant="outline" onPress={() => finish('/login')} />
          </>
        ) : (
          <Button title="Tiếp tục" onPress={() => goTo(page + 1)} />
        )}
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, height: 44 },
  skip: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink3 },
  slide: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 14 },
  circle: { width: 160, height: 160, borderRadius: 80, backgroundColor: colors.green50, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontFamily: fonts.serif, fontSize: 24, color: colors.green800, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink2, textAlign: 'center', lineHeight: 22 },
  points: { alignSelf: 'stretch', gap: 8, marginTop: 6, paddingHorizontal: 16 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointText: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 18 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.line },
  dotOn: { width: 24, backgroundColor: colors.fill700 },
}),
);
