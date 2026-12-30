import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Empty } from '../components/ui';
import { minPrice } from '../data/catalog';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { vnd } from '../utils/format';
import { pickImage } from '../utils/media';
import { goBack } from '../utils/nav';

const MAX_BANNERS = 3;
const MAX_FEATURED = 6;

/** Người bán trang trí trang shop: ảnh bìa, banner, nhóm sản phẩm nổi bật. */
export default function SellerDecorScreen() {
  const { state, dispatch, catalog } = useStore();
  const shop = state.sellerShopId ? catalog.getShop(state.sellerShopId) : undefined;
  const [cover, setCover] = useState(shop?.cover);
  const [banners, setBanners] = useState(shop?.banners ?? []);
  const [featured, setFeatured] = useState(shop?.featured ?? []);
  const [title, setTitle] = useState(shop?.featuredTitle ?? '');

  if (!shop) return <Empty icon="storefront-outline" title="Bạn chưa có shop" action={{ title: 'Mở shop', onPress: () => router.replace('/seller-register') }} />;

  const products = catalog.products.filter((p) => p.shopId === shop.id);
  const samples = [...new Set(products.map((p) => p.images[0]))].slice(0, 8);
  const addBanner = (uri: string | null) => {
    if (uri && !banners.includes(uri) && banners.length < MAX_BANNERS) setBanners([...banners, uri]);
  };
  const toggle = (id: string) =>
    setFeatured(featured.includes(id) ? featured.filter((x) => x !== id) : featured.length < MAX_FEATURED ? [...featured, id] : featured);

  const save = () => {
    dispatch({
      type: 'shop/decorate',
      id: shop.id,
      patch: { cover, banners, featured, featuredTitle: title.trim() || undefined },
    });
    goBack('/seller');
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
      <View style={styles.block}>
        <Text style={styles.title}>Ảnh bìa</Text>
        {cover ? <Image source={cover} style={styles.cover} contentFit="cover" /> : <Text style={styles.muted}>Ảnh ngang hiển thị trên cùng trang shop.</Text>}
        <View style={styles.actions}>
          <Button
            title={cover ? 'Đổi ảnh bìa' : 'Chọn từ thư viện'}
            icon="image-outline"
            variant="outline"
            style={{ flex: 1 }}
            onPress={async () => {
              const uri = await pickImage();
              if (uri) setCover(uri);
            }}
          />
          {cover ? <Button title="Xóa" variant="ghost" onPress={() => setCover(undefined)} /> : null}
        </View>
        <Samples images={samples} onPick={setCover} />
      </View>

      <View style={styles.block}>
        <Text style={styles.title}>
          Banner ({banners.length}/{MAX_BANNERS})
        </Text>
        {banners.map((b) => (
          <View key={b}>
            <Image source={b} style={styles.cover} contentFit="cover" />
            <Pressable style={styles.remove} onPress={() => setBanners(banners.filter((x) => x !== b))} hitSlop={8}>
              <Ionicons name="close" size={16} color={colors.white} />
            </Pressable>
          </View>
        ))}
        {banners.length < MAX_BANNERS ? (
          <>
            <Button title="Thêm banner" icon="add" variant="outline" onPress={async () => addBanner(await pickImage())} />
            <Samples images={samples.filter((s) => !banners.includes(s))} onPick={addBanner} />
          </>
        ) : null}
      </View>

      <View style={styles.block}>
        <Text style={styles.title}>
          Sản phẩm nổi bật ({featured.length}/{MAX_FEATURED})
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={40}
          placeholder="Tên nhóm, ví dụ: Quà Tết 2027"
          placeholderTextColor={colors.ink3}
          style={styles.input}
        />
        {products.length === 0 ? <Text style={styles.muted}>Shop chưa có sản phẩm đang bán.</Text> : null}
        {products.map((p) => {
          const at = featured.indexOf(p.id);
          return (
            <Pressable key={p.id} style={styles.row} onPress={() => toggle(p.id)}>
              <Image source={p.images[0]} style={styles.thumb} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={styles.muted}>{vnd(minPrice(p))}</Text>
              </View>
              <Ionicons name={at >= 0 ? 'checkbox' : 'square-outline'} size={22} color={at >= 0 ? colors.green700 : colors.ink3} />
            </Pressable>
          );
        })}
      </View>
      <Button title="Lưu trang trí" onPress={save} style={{ margin: 12 }} />
    </ScrollView>
  );
}

function Samples({ images, onPick }: { images: string[]; onPick: (uri: string) => void }) {
  if (!images.length) return null;
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.muted}>Hoặc dùng ảnh sản phẩm:</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {images.map((u) => (
          <Pressable key={u} onPress={() => onPick(u)} accessibilityLabel="Dùng ảnh sản phẩm này">
            <Image source={u} style={styles.thumb} contentFit="cover" />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  block: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 10 },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  cover: { width: '100%', aspectRatio: 2.6, borderRadius: 8 },
  actions: { flexDirection: 'row', gap: 8 },
  remove: { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 12, padding: 4 },
  thumb: { width: 48, height: 48, borderRadius: 6 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
}),
);
