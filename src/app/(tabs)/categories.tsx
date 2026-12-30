import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SearchHeader } from '../../components/HomeHeader';
import { Price } from '../../components/ui';
import { categories, minPrice } from '../../data/catalog';
import { useCatalog } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';

export default function CategoriesScreen() {
  const { products } = useCatalog();
  const [active, setActive] = useState(categories[0].id);
  const items = products.filter((p) => p.categoryId === active);
  const cat = categories.find((c) => c.id === active)!;

  return (
    <View style={{ flex: 1 }}>
      <SearchHeader />
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <ScrollView style={styles.side}>
          {categories.map((c) => (
            <Pressable key={c.id} onPress={() => setActive(c.id)} style={[styles.sideItem, active === c.id && styles.sideActive]}>
              <Ionicons name={c.icon as never} size={22} color={active === c.id ? colors.green700 : colors.ink3} />
              <Text style={[styles.sideText, active === c.id && { color: colors.green700, fontFamily: fonts.semibold }]}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 10 }}>
          <Pressable style={styles.head} onPress={() => router.push({ pathname: '/search', params: { category: active } })}>
            <Text style={styles.headText}>{cat.name}</Text>
            <Text style={styles.all}>Xem tất cả ›</Text>
          </Pressable>
          {items.length === 0 ? <Text style={styles.empty}>Danh mục đang được cập nhật.</Text> : null}
          <View style={styles.grid}>
            {items.map((p) => (
              <Pressable key={p.id} style={styles.cell} onPress={() => router.push({ pathname: '/product/[id]', params: { id: p.id } })}>
                <Image source={p.images[0]} style={styles.img} contentFit="cover" />
                <Text style={styles.name} numberOfLines={2}>
                  {p.name}
                </Text>
                <Price value={minPrice(p)} size={12} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  side: { width: 92, flexGrow: 0, backgroundColor: colors.cream2 },
  sideItem: { alignItems: 'center', paddingVertical: 14, paddingHorizontal: 4, gap: 4, borderLeftWidth: 3, borderColor: 'transparent' },
  sideActive: { backgroundColor: colors.surface, borderColor: colors.green700 },
  sideText: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink2, textAlign: 'center' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  headText: { fontFamily: fonts.bold, fontSize: 15, color: colors.green800 },
  all: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  empty: { fontFamily: fonts.regular, color: colors.ink3, textAlign: 'center', marginTop: 30 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '47%', backgroundColor: colors.surface, borderRadius: 8, padding: 6, gap: 4 },
  img: { width: '100%', aspectRatio: 1, borderRadius: 6 },
  name: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink, minHeight: 32 },
}),
);
