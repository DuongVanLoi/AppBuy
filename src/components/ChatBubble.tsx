import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { minPrice } from '../data/catalog';
import type { ChatMessage } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { vnd } from '../utils/format';
import { STATUS_LABEL } from './OrderCard';

export function ChatBubble({ message, mine }: { message: ChatMessage; mine: boolean }) {
  const { state, catalog } = useStore();
  const product = message.productId ? catalog.getProduct(message.productId) : undefined;
  const order = message.orderId ? state.orders.find((o) => o.id === message.orderId) : undefined;
  const time = new Date(message.at);
  const hhmm = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;

  return (
    <View style={[styles.wrap, mine ? styles.right : styles.left]}>
      {product ? (
        <Pressable style={styles.card} onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}>
          <Image source={product.images[0]} style={styles.cardImg} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle} numberOfLines={2}>
              {product.name}
            </Text>
            <Text style={styles.cardPrice}>{vnd(minPrice(product))}</Text>
          </View>
        </Pressable>
      ) : null}
      {order ? (
        <Pressable style={styles.card} onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })}>
          <Image source={order.items[0].image} style={styles.cardImg} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Đơn {order.id}</Text>
            <Text style={styles.cardMeta}>
              {order.items.length} sản phẩm · {STATUS_LABEL[order.status]}
            </Text>
            <Text style={styles.cardPrice}>{vnd(order.total)}</Text>
          </View>
        </Pressable>
      ) : null}
      {message.image ? <Image source={message.image} style={styles.photo} contentFit="cover" /> : null}
      {message.text ? (
        <View style={[styles.bubble, mine ? styles.me : styles.them]}>
          <Text style={[styles.text, mine && { color: colors.white }]}>{message.text}</Text>
        </View>
      ) : null}
      <Text style={[styles.time, mine && { textAlign: 'right' }]}>{hhmm}</Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  wrap: { maxWidth: '80%', gap: 4 },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { padding: 10, borderRadius: 12 },
  me: { backgroundColor: colors.fill700, borderBottomRightRadius: 2 },
  them: { backgroundColor: colors.surface, borderBottomLeftRadius: 2 },
  text: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink, lineHeight: 20 },
  time: { fontFamily: fonts.regular, fontSize: 10, color: colors.ink3, paddingHorizontal: 4 },
  card: { flexDirection: 'row', gap: 8, width: 240, backgroundColor: colors.surface, borderRadius: 10, padding: 8, borderWidth: 1, borderColor: colors.line },
  cardImg: { width: 56, height: 56, borderRadius: 6 },
  cardTitle: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  cardMeta: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2 },
  cardPrice: { fontFamily: fonts.bold, fontSize: 13, color: colors.honey, marginTop: 4 },
  photo: { width: 200, height: 200, borderRadius: 10, backgroundColor: colors.cream2 },
}),
);
