import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Empty } from '../../components/ui';
import type { ShopRating } from '../../data/types';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { maskName } from '../../utils/format';
import { pickImage } from '../../utils/media';
import { goBack } from '../../utils/nav';

const LABELS = ['', 'Tệ', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Tuyệt vời'];

const makeRating = (r: Omit<ShopRating, 'at'>): ShopRating => ({ ...r, at: Date.now() });

export default function ReviewScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { state, dispatch } = useStore();
  const order = state.orders.find((o) => o.id === orderId);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, string[]>>({});
  const [shopStars, setShopStars] = useState({ shipping: 5, packing: 5, service: 5 });
  if (!order) return <Empty icon="alert-circle-outline" title="Không tìm thấy đơn hàng" />;

  const submit = () => {
    const user = maskName(state.user?.name ?? 'khách');
    order.items.forEach((i, idx) => {
      const k = i.productId + i.variantId;
      dispatch({
        type: 'review/add',
        productId: i.productId,
        orderId: order.id,
        variantId: i.variantId,
        review: {
          user,
          rating: ratings[k] ?? 5,
          text: (texts[k] ?? '').trim(),
          variant: i.variantName,
          daysAgo: 0,
          at: Date.now() + idx, // `at` dùng làm khóa của đánh giá
          images: photos[k]?.length ? photos[k] : undefined,
        },
      });
    });
    if (!order.shopRated)
      dispatch({ type: 'shop/rate', shopId: order.shopId, rating: makeRating({ orderId: order.id, user, ...shopStars }) });
    dispatch({ type: 'orders/reviewed', id: order.id });
    goBack('/orders');
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <Text style={styles.hint}>Đánh giá giúp người mua khác chọn được sản phẩm tốt hơn 💚</Text>
      {order.items.map((i) => {
        const k = i.productId + i.variantId;
        const r = ratings[k] ?? 5;
        const imgs = photos[k] ?? [];
        return (
          <View key={k} style={styles.block}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Image source={i.image} style={{ width: 48, height: 48, borderRadius: 6 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {i.name}
                </Text>
                <Text style={styles.muted}>Phân loại: {i.variantName}</Text>
              </View>
            </View>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => setRatings({ ...ratings, [k]: n })} hitSlop={6}>
                  <Ionicons name={n <= r ? 'star' : 'star-outline'} size={34} color={colors.honey} />
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>{LABELS[r]}</Text>
            <TextInput
              multiline
              value={texts[k] ?? ''}
              onChangeText={(t) => setTexts({ ...texts, [k]: t })}
              placeholder="Hãy chia sẻ cảm nhận về sản phẩm để giúp người mua khác nhé!"
              placeholderTextColor={colors.ink3}
              style={styles.input}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              {imgs.map((u) => (
                <Image key={u} source={u} style={styles.photo} />
              ))}
              {imgs.length < 3 ? (
                <Pressable
                  style={styles.addPhoto}
                  onPress={async () => {
                    const uri = await pickImage();
                    if (uri) setPhotos({ ...photos, [k]: [...imgs, uri] });
                  }}
                >
                  <Ionicons name="camera-outline" size={22} color={colors.green700} />
                  <Text style={styles.addPhotoText}>Thêm ảnh</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
      {!order.shopRated ? (
        <View style={styles.block}>
          <Text style={styles.name}>Đánh giá shop</Text>
          {(
            [
              ['shipping', 'Tốc độ giao hàng'],
              ['packing', 'Đóng gói sản phẩm'],
              ['service', 'Thái độ phục vụ'],
            ] as const
          ).map(([k, label]) => (
            <View key={k} style={styles.shopRow}>
              <Text style={styles.shopLabel}>{label}</Text>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} onPress={() => setShopStars({ ...shopStars, [k]: n })} hitSlop={4}>
                    <Ionicons name={n <= shopStars[k] ? 'star' : 'star-outline'} size={24} color={colors.honey} />
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}
      <Button title="Gửi đánh giá" onPress={submit} style={{ margin: 12 }} />
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hint: { fontFamily: fonts.regular, fontSize: 13, color: colors.green700, backgroundColor: colors.green50, padding: 12 },
  block: { backgroundColor: colors.surface, padding: 14, marginTop: 10 },
  name: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14 },
  label: { textAlign: 'center', fontFamily: fonts.semibold, color: colors.honey, marginTop: 6 },
  input: { marginTop: 12, minHeight: 90, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, fontFamily: fonts.regular, color: colors.ink, textAlignVertical: 'top' },
  shopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  shopLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2 },
  photo: { width: 72, height: 72, borderRadius: 6 },
  addPhoto: { width: 72, height: 72, borderRadius: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.green600, alignItems: 'center', justifyContent: 'center' },
  addPhotoText: { fontFamily: fonts.regular, fontSize: 10, color: colors.green700 },
}),
);
