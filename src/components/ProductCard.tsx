import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { minOriginal, minPrice } from '../data/catalog';
import type { Product } from '../data/types';
import { colors, fonts, radius, shadow, themed } from '../theme';
import { compact, discountPercent, ratingText } from '../utils/format';
import { Price, Tag } from './ui';

export function ProductCard({ product, width }: { product: Product; width: number }) {
  const price = minPrice(product);
  const original = minOriginal(product);
  const off = discountPercent(price, original);
  const soldOut = product.variants.every((v) => v.stock === 0);

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}
      style={({ pressed }) => [styles.card, { width }, pressed && { opacity: 0.9 }]}
    >
      <View>
        <Image source={product.images[0]} style={{ width, height: width }} contentFit="cover" transition={150} />
        {off > 0 ? (
          <View style={styles.off}>
            <Text style={styles.offText}>-{off}%</Text>
          </View>
        ) : null}
        {soldOut ? (
          <View style={styles.soldOut}>
            <Text style={styles.soldOutText}>Hết hàng</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text numberOfLines={2} style={styles.name}>
          {product.tags?.includes('mall') ? <Text style={styles.mall}> Mall </Text> : null}
          {product.tags?.includes('mall') ? ' ' : ''}
          {product.name}
        </Text>
        <View style={styles.tags}>
          {product.tags?.includes('freeship') ? <Tag text="Freeship" tone="outline" /> : null}
          {product.tags?.includes('bestseller') ? <Tag text="Bán chạy" tone="honey" /> : null}
          {product.tags?.includes('new') ? <Tag text="Mới" tone="honey" /> : null}
        </View>
        <View style={styles.bottom}>
          <Price value={price} size={14} />
          <Text style={styles.sold}>Đã bán {compact(product.sold)}</Text>
        </View>
        <Text style={styles.loc} numberOfLines={1}>
          ★ {ratingText(product.rating)} · {product.location}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.sm, overflow: 'hidden', ...shadow },
  off: { position: 'absolute', top: 0, right: 0, backgroundColor: colors.honey50, paddingHorizontal: 5, paddingVertical: 2, borderBottomLeftRadius: 6 },
  offText: { color: colors.honey, fontFamily: fonts.bold, fontSize: 11 },
  soldOut: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  soldOutText: { color: colors.white, fontFamily: fonts.bold, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
  body: { padding: 8, gap: 4 },
  name: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink, lineHeight: 18, minHeight: 36 },
  mall: { backgroundColor: colors.fill700, color: colors.white, fontFamily: fonts.bold, fontSize: 10 },
  tags: { flexDirection: 'row', gap: 4, minHeight: 16 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sold: { fontSize: 10, color: colors.ink3, fontFamily: fonts.regular },
  loc: { fontSize: 10, color: colors.ink3, fontFamily: fonts.regular },
}),
);
