import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { SearchHeader } from '../../components/HomeHeader';
import { ProductCard } from '../../components/ProductCard';
import { useCatalog } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';

export default function MallScreen() {
  const { width } = useWindowDimensions();
  const { products } = useCatalog();
  const mall = products.filter((p) => p.tags?.includes('mall'));
  return (
    <View style={{ flex: 1 }}>
      <SearchHeader placeholder="Tìm trong VHFresh Mall" />
      <FlatList
        data={mall}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 8, paddingHorizontal: 10 }}
        contentContainerStyle={{ gap: 8, paddingBottom: 24 }}
        renderItem={({ item }) => <ProductCard product={item} width={(width - 28) / 2} />}
        ListHeaderComponent={
          <View>
            <View style={styles.hero}>
              <Text style={styles.heroTitle}>VHFresh Mall</Text>
              <Text style={styles.heroSub}>Hàng chính hãng từ thương hiệu</Text>
            </View>
            <View style={styles.promises}>
              {[
                ['shield-checkmark-outline', '100% chính hãng'],
                ['refresh-outline', 'Đổi trả 7 ngày'],
                ['car-outline', 'Giao toàn quốc'],
              ].map(([icon, label]) => (
                <View key={label} style={styles.promise}>
                  <Ionicons name={icon as never} size={22} color={colors.green700} />
                  <Text style={styles.promiseText}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
        }
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  hero: { backgroundColor: colors.fill800, padding: 18, alignItems: 'center' },
  heroTitle: { fontFamily: fonts.serif, fontSize: 24, color: colors.white },
  heroSub: { fontFamily: fonts.serifItalic, fontSize: 14, color: colors.onFill, marginTop: 2 },
  promises: { flexDirection: 'row', backgroundColor: colors.surface, paddingVertical: 12, marginBottom: 8 },
  promise: { flex: 1, alignItems: 'center', gap: 4 },
  promiseText: { fontFamily: fonts.medium, fontSize: 11, color: colors.ink2 },
}),
);
