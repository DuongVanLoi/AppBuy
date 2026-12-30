import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Button } from '../components/ui';
import { categories } from '../data/catalog';
import type { Product } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { uid } from '../utils/format';
import { pickImage, pickVideo } from '../utils/media';
import { goBack } from '../utils/nav';

type VariantDraft = { id: string; name: string; price: string; originalPrice: string; stock: string };

const toDraft = (p?: Product): VariantDraft[] =>
  p
    ? p.variants.map((v) => ({
        id: v.id,
        name: v.name,
        price: String(v.price),
        originalPrice: v.originalPrice ? String(v.originalPrice) : '',
        stock: String(v.stock),
      }))
    : [{ id: 'v1', name: '', price: '', originalPrice: '', stock: '' }];

const num = (s: string) => Number(s.replace(/[^\d]/g, ''));

export default function SellerProductForm() {
  const { shopId, id } = useLocalSearchParams<{ shopId: string; id?: string }>();
  const { dispatch, catalog } = useStore();
  const { getShop } = catalog;
  const existing = id ? catalog.getProduct(id) : undefined;
  const shop = getShop(existing?.shopId ?? shopId);

  const [name, setName] = useState(existing?.name ?? '');
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? categories[0].id);
  const [description, setDescription] = useState(existing?.description ?? '');
  const [images, setImages] = useState<string[]>(existing?.images ?? []);
  const [video, setVideo] = useState<string | undefined>(existing?.video);
  const [variants, setVariants] = useState<VariantDraft[]>(toDraft(existing));
  const [freeship, setFreeship] = useState(existing?.tags?.includes('freeship') ?? false);
  const [error, setError] = useState('');

  const setVariant = (i: number, patch: Partial<VariantDraft>) => setVariants(variants.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  const addImage = async () => {
    const uri = await pickImage();
    if (uri) setImages([...images, uri]);
  };

  const save = () => {
    if (!name.trim()) return setError('Vui lòng nhập tên sản phẩm.');
    if (!images.length) return setError('Vui lòng thêm ít nhất 1 ảnh.');
    if (variants.some((v) => !v.name.trim() || !num(v.price))) return setError('Mỗi phân loại cần có tên và giá bán.');
    if (variants.some((v) => v.originalPrice && num(v.originalPrice) <= num(v.price))) return setError('Giá gốc phải lớn hơn giá bán.');

    const tags = new Set(existing?.tags ?? (shop?.isMall ? ['mall', 'new'] : ['new']));
    if (freeship) tags.add('freeship');
    else tags.delete('freeship');

    const product: Product = {
      ...(existing ?? {
        id: uid('P'),
        shopId: shop?.id ?? shopId,
        rating: 0,
        ratingCount: 0,
        sold: 0,
        reviews: [],
        location: shop?.location ?? 'Việt Nam',
        createdAt: Date.now(),
      }),
      name: name.trim(),
      categoryId,
      description: description.trim(),
      images,
      video,
      tags: [...tags],
      variants: variants.map((v, i) => ({
        id: v.id || `v${i + 1}`,
        name: v.name.trim(),
        price: num(v.price),
        originalPrice: v.originalPrice ? num(v.originalPrice) : undefined,
        stock: num(v.stock),
      })),
    };
    dispatch({ type: 'product/upsert', product });
    goBack('/seller');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.shop}>
          {existing ? 'Sửa sản phẩm' : 'Thêm sản phẩm'} · {shop?.name}
        </Text>

        <View style={styles.block}>
          <Text style={styles.label}>Hình ảnh ({images.length}/9)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {images.map((uri, i) => (
              <View key={uri + i}>
                <Image source={uri} style={styles.img} contentFit="cover" />
                <Pressable style={styles.imgRemove} onPress={() => setImages(images.filter((_, j) => j !== i))} hitSlop={6}>
                  <Ionicons name="close" size={14} color={colors.white} />
                </Pressable>
                {i === 0 ? <Text style={styles.cover}>Ảnh bìa</Text> : null}
              </View>
            ))}
            {images.length < 9 ? (
              <Pressable style={styles.addImg} onPress={addImage}>
                <Ionicons name="camera-outline" size={26} color={colors.green700} />
                <Text style={styles.addImgText}>Thêm ảnh</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>

        <View style={[styles.block, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
          <Ionicons name="videocam-outline" size={22} color={colors.green700} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { marginTop: 0 }]}>Video sản phẩm</Text>
            <Text style={styles.hint}>{video ? 'Đã có video – hiện ở đầu bộ ảnh' : 'Không bắt buộc · tối đa 60 giây'}</Text>
          </View>
          {video ? (
            <Pressable onPress={() => setVideo(undefined)} hitSlop={8}>
              <Text style={[styles.hint, { color: colors.red }]}>Xóa</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={async () => setVideo((await pickVideo()) ?? video)} hitSlop={8}>
            <Text style={[styles.hint, { color: colors.green700, fontFamily: fonts.semibold }]}>{video ? 'Đổi' : 'Chọn video'}</Text>
          </Pressable>
        </View>

        <View style={styles.block}>
          <Text style={styles.label}>Tên sản phẩm</Text>
          <TextInput value={name} onChangeText={setName} placeholder="VD: Mật ong rừng nguyên chất" placeholderTextColor={colors.ink3} style={styles.input} maxLength={120} />
          <Text style={styles.label}>Mô tả</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Công dụng, thành phần, cách dùng, bảo quản…"
            placeholderTextColor={colors.ink3}
            style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]}
            multiline
          />
          <Text style={styles.label}>Danh mục</Text>
          <View style={styles.chips}>
            {categories.map((c) => (
              <Pressable key={c.id} onPress={() => setCategoryId(c.id)} style={[styles.chip, categoryId === c.id && styles.chipOn]}>
                <Text style={[styles.chipText, categoryId === c.id && { color: colors.green700 }]}>{c.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.block}>
          <Text style={styles.label}>Phân loại hàng · giá · kho</Text>
          {variants.map((v, i) => (
            <View key={i} style={styles.variant}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  value={v.name}
                  onChangeText={(t) => setVariant(i, { name: t })}
                  placeholder="Tên phân loại (VD: Chai 500ml)"
                  placeholderTextColor={colors.ink3}
                  style={[styles.input, { flex: 1, minWidth: 0 }]}
                />
                {variants.length > 1 ? (
                  <Pressable onPress={() => setVariants(variants.filter((_, j) => j !== i))} hitSlop={8}>
                    <Ionicons name="trash-outline" size={20} color={colors.red} />
                  </Pressable>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput value={v.price} onChangeText={(t) => setVariant(i, { price: t })} placeholder="Giá bán" keyboardType="number-pad" placeholderTextColor={colors.ink3} style={[styles.input, { flex: 1, minWidth: 0 }]} />
                <TextInput value={v.originalPrice} onChangeText={(t) => setVariant(i, { originalPrice: t })} placeholder="Giá gốc (nếu giảm)" keyboardType="number-pad" placeholderTextColor={colors.ink3} style={[styles.input, { flex: 1, minWidth: 0 }]} />
                <TextInput value={v.stock} onChangeText={(t) => setVariant(i, { stock: t })} placeholder="Kho" keyboardType="number-pad" placeholderTextColor={colors.ink3} style={[styles.input, { width: 64, minWidth: 0 }]} />
              </View>
            </View>
          ))}
          <Button
            title="Thêm phân loại"
            variant="ghost"
            icon="add"
            onPress={() => setVariants([...variants, { id: `v${Date.now()}`, name: '', price: '', originalPrice: '', stock: '' }])}
          />
        </View>

        <View style={[styles.block, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
          <Text style={[styles.label, { marginTop: 0 }]}>Gắn nhãn Freeship</Text>
          <Switch value={freeship} onValueChange={setFreeship} trackColor={{ true: colors.green600, false: colors.line }} thumbColor={colors.white} />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title={existing ? 'Lưu thay đổi' : 'Đăng bán'} onPress={save} style={{ margin: 12 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  shop: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink3, padding: 12 },
  block: { backgroundColor: colors.surface, padding: 12, marginBottom: 10, gap: 6 },
  hint: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, marginTop: 6 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 10, fontFamily: fonts.regular, fontSize: 14, color: colors.ink, backgroundColor: colors.surface },
  img: { width: 84, height: 84, borderRadius: 8 },
  imgRemove: { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, padding: 2 },
  cover: { position: 'absolute', bottom: 0, left: 0, right: 0, textAlign: 'center', backgroundColor: 'rgba(37,106,52,0.85)', color: colors.white, fontSize: 10, fontFamily: fonts.medium, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 },
  addImg: { width: 84, height: 84, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.green600, alignItems: 'center', justifyContent: 'center', gap: 2 },
  addImgText: { fontFamily: fonts.regular, fontSize: 11, color: colors.green700 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  variant: { gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line },
  error: { color: colors.red, fontFamily: fonts.regular, fontSize: 13, paddingHorizontal: 12 },
}),
);
