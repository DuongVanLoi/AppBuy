import { router } from 'expo-router';
import React from 'react';
import { FlatList, useWindowDimensions } from 'react-native';

import { ProductCard } from '../components/ProductCard';
import { Empty } from '../components/ui';
import { useStore } from '../store/AppStore';

export default function FavoritesScreen() {
  const { state, catalog } = useStore();
  const { width } = useWindowDimensions();
  const list = state.favorites.map((id) => catalog.getProduct(id)).filter((p): p is NonNullable<typeof p> => !!p && !p.hidden);
  return (
    <FlatList
      data={list}
      keyExtractor={(p) => p.id}
      numColumns={2}
      columnWrapperStyle={{ gap: 8, paddingHorizontal: 10 }}
      contentContainerStyle={{ gap: 8, paddingVertical: 10 }}
      renderItem={({ item }) => <ProductCard product={item} width={(width - 28) / 2} />}
      ListEmptyComponent={
        <Empty icon="heart-outline" title="Chưa có sản phẩm yêu thích" subtitle="Nhấn ♡ ở trang sản phẩm để lưu lại." action={{ title: 'Khám phá', onPress: () => router.replace('/') }} />
      }
    />
  );
}
