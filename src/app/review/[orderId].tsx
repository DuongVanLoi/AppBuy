import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Empty } from '../../components/ui';
import { useStore } from '../../store/AppStore';
import { colors, fonts } from '../../theme';

const LABELS = ['', 'Tệ', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Tuyệt vời'];

export default function ReviewScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { state, dispatch } = useStore();
  const order = state.orders.find((o) => o.id === orderId);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  if (!order) return <Empty icon="alert-circle-outline" title="Không tìm thấy đơn hàng" />;

  const submit = () => {
    // TODO backend: gửi đánh giá lên server
    dispatch({ type: 'orders/reviewed', id: order.id });
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      {order.items.map((i) => {
        const k = i.productId + i.variantId;
        const r = ratings[k] ?? 5;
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
          </View>
        );
      })}
      <Button title="Gửi đánh giá" onPress={submit} style={{ margin: 12 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: colors.white, padding: 14, marginTop: 10 },
  name: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14 },
  label: { textAlign: 'center', fontFamily: fonts.semibold, color: colors.honey, marginTop: 6 },
  input: { marginTop: 12, minHeight: 90, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, fontFamily: fonts.regular, color: colors.ink, textAlignVertical: 'top' },
});
