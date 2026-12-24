import { router, Stack } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, Text, useWindowDimensions } from 'react-native';

import { ProductCard } from '../components/ProductCard';
import { Empty } from '../components/ui';
import { useStore } from '../store/AppStore';
import { colors, fonts } from '../theme';

export default function RecentScreen() {
  const { state, dispatch, catalog } = useStore();
  const { width } = useWindowDimensions();
  const list = state.recentlyViewed.map((id) => catalog.getProduct(id)).filter((p): p is NonNullable<typeof p> => !!p && !p.hidden);
  return (
    <>
      <Stack.Screen
        options={{
          headerRight: list.length
            ? () => (
                <Pressable onPress={() => dispatch({ type: 'viewed/clear' })} hitSlop={10}>
                  <Text style={{ color: colors.green700, fontFamily: fonts.medium }}>Xóa</Text>
                </Pressable>
              )
            : undefined,
        }}
      />
      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 8, paddingHorizontal: 10 }}
        contentContainerStyle={{ gap: 8, paddingVertical: 10 }}
        renderItem={({ item }) => <ProductCard product={item} width={(width - 28) / 2} />}
        ListEmptyComponent={<Empty icon="time-outline" title="Chưa xem sản phẩm nào" action={{ title: 'Khám phá', onPress: () => router.replace('/') }} />}
      />
    </>
  );
}
