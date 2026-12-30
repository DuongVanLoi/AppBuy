import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProductCard } from '../components/ProductCard';
import { Button, CartButton, Empty } from '../components/ui';
import { categories, minPrice, totalStock } from '../data/catalog';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { goBack } from '../utils/nav';
import { listenOnce } from '../utils/voice';

type Sort = 'relevant' | 'newest' | 'best' | 'price-asc' | 'price-desc';

type Filters = { price?: [number, number]; minRating?: number; mall?: boolean; freeship?: boolean; inStock?: boolean; location?: string };

const PRICE_RANGES: { label: string; range: [number, number] }[] = [
  { label: 'Dưới 100k', range: [0, 100000] },
  { label: '100k - 200k', range: [100000, 200000] },
  { label: '200k - 500k', range: [200000, 500000] },
  { label: 'Trên 500k', range: [500000, Infinity] },
];
const countFilters = (f: Filters) => Object.values(f).filter((v) => v !== undefined && v !== false).length;

/** Bỏ dấu tiếng Việt để tìm "mat ong" ra "mật ong". */
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string; category?: string; tag?: string; sort?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { state, dispatch, cartCount, catalog } = useStore();
  const LOCATIONS = [...new Set(catalog.shops.map((s) => s.location))];
  const products = catalog.products;
  const [input, setInput] = useState(params.q ?? '');
  const [query, setQuery] = useState(params.q ?? '');
  const [category, setCategory] = useState<string | undefined>(params.category);
  const [sort, setSort] = useState<Sort>(params.sort === 'flash' ? 'best' : 'relevant');
  const [onlyFlash] = useState(params.sort === 'flash');
  const [tag] = useState(params.tag);
  const [filters, setFilters] = useState<Filters>({});
  const [draft, setDraft] = useState<Filters>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState('');
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const activeFilters = countFilters(filters);
  const showResults = !!(query || category || tag || onlyFlash);

  const results = useMemo(() => {
    const q = norm(query.trim());
    let list = products.filter((p) => {
      if (category && p.categoryId !== category) return false;
      if (tag && !p.tags?.includes(tag)) return false;
      if (onlyFlash && !p.flashSale) return false;
      const price = minPrice(p);
      if (filters.price && (price < filters.price[0] || price >= filters.price[1])) return false;
      if (filters.minRating && p.rating < filters.minRating) return false;
      if (filters.mall && !p.tags?.includes('mall')) return false;
      if (filters.freeship && !p.tags?.includes('freeship')) return false;
      if (filters.inStock && totalStock(p) === 0) return false;
      if (filters.location && p.location !== filters.location) return false;
      if (q) {
        const hay = norm(`${p.name} ${p.description} ${categories.find((c) => c.id === p.categoryId)?.name}`);
        return q.split(/\s+/).every((w) => hay.includes(w));
      }
      return true;
    });
    if (sort === 'best') list = [...list].sort((a, b) => b.sold - a.sold);
    if (sort === 'newest') list = [...list].sort((a, b) => Number(!!b.tags?.includes('new')) - Number(!!a.tags?.includes('new')));
    if (sort === 'price-asc') list = [...list].sort((a, b) => minPrice(a) - minPrice(b));
    if (sort === 'price-desc') list = [...list].sort((a, b) => minPrice(b) - minPrice(a));
    return list;
  }, [query, category, sort, tag, onlyFlash, products, filters]);

  const submit = (q = input) => {
    setInput(q);
    setQuery(q);
    dispatch({ type: 'search/add', q });
  };

  const speak = () => {
    setVoiceMsg('');
    const ok = listenOnce({
      onText: (t) => t && submit(t),
      onError: setVoiceMsg,
      onEnd: () => setListening(false),
    });
    if (ok) return setListening(true);
    // Máy không có nhận dạng giọng nói trong app: dùng micro có sẵn trên bàn phím
    inputRef.current?.focus();
    setVoiceMsg('Bấm biểu tượng micro trên bàn phím rồi nói tên sản phẩm.');
  };

  const cardW = (width - 28) / 2;
  const title = onlyFlash ? 'Flash Sale' : tag === 'freeship' ? 'Freeship' : category ? categories.find((c) => c.id === category)?.name : undefined;
  const suggestions = ['mật ong', 'dầu dừa', 'bột nêm chay', 'nước mắm chay', 'đường mía', 'dầu gội bồ kết'];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => goBack()} hitSlop={10}>
          <Ionicons name="arrow-back" size={24} color={colors.green700} />
        </Pressable>
        <View style={styles.inputWrap}>
          <Ionicons name="search" size={18} color={colors.ink3} />
          <TextInput
            ref={inputRef}
            autoFocus={!showResults}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => submit()}
            returnKeyType="search"
            placeholder={title ? `Tìm trong ${title}` : 'Tìm sản phẩm…'}
            placeholderTextColor={colors.ink3}
            style={styles.input}
          />
          {input ? (
            <Pressable onPress={() => setInput('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.ink3} />
            </Pressable>
          ) : null}
          <Pressable onPress={speak} disabled={listening} hitSlop={8} accessibilityLabel="Tìm bằng giọng nói">
            <Ionicons name={listening ? 'mic' : 'mic-outline'} size={19} color={listening ? colors.red : colors.green700} />
          </Pressable>
        </View>
        <Pressable style={styles.searchBtn} onPress={() => submit()}>
          <Text style={styles.searchBtnText}>Tìm</Text>
        </Pressable>
        <CartButton count={cartCount} />
      </View>

      {listening || voiceMsg ? <Text style={styles.voice}>{listening ? 'Đang nghe… hãy nói tên sản phẩm' : voiceMsg}</Text> : null}

      {!showResults ? (
        <View style={{ padding: 14 }}>
          {state.recentSearches.length ? (
            <>
              <View style={styles.rowHead}>
                <Text style={styles.head}>Lịch sử tìm kiếm</Text>
                <Pressable onPress={() => dispatch({ type: 'search/clear' })}>
                  <Text style={styles.clear}>Xóa</Text>
                </Pressable>
              </View>
              {state.recentSearches.map((s) => (
                <Pressable key={s} style={styles.recent} onPress={() => submit(s)}>
                  <Ionicons name="time-outline" size={16} color={colors.ink3} />
                  <Text style={styles.recentText}>{s}</Text>
                </Pressable>
              ))}
            </>
          ) : null}
          <Text style={[styles.head, { marginTop: 16 }]}>Gợi ý tìm kiếm</Text>
          <View style={styles.chips}>
            {suggestions.map((s) => (
              <Pressable key={s} style={styles.chip} onPress={() => submit(s)}>
                <Text style={styles.chipText}>{s}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.head, { marginTop: 16 }]}>Danh mục</Text>
          <View style={styles.chips}>
            {categories.map((c) => (
              <Pressable key={c.id} style={styles.chip} onPress={() => setCategory(c.id)}>
                <Text style={styles.chipText}>{c.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <>
          <View style={styles.sortBar}>
            {(
              [
                ['relevant', 'Liên quan'],
                ['newest', 'Mới nhất'],
                ['best', 'Bán chạy'],
              ] as const
            ).map(([k, label]) => (
              <Pressable key={k} style={styles.sortItem} onPress={() => setSort(k)}>
                <Text style={[styles.sortText, sort === k && styles.sortActive]}>{label}</Text>
              </Pressable>
            ))}
            <Pressable style={[styles.sortItem, { flexDirection: 'row', justifyContent: 'center' }]} onPress={() => setSort(sort === 'price-asc' ? 'price-desc' : 'price-asc')}>
              <Text style={[styles.sortText, sort.startsWith('price') && styles.sortActive]}>Giá </Text>
              <Ionicons
                name={sort === 'price-asc' ? 'arrow-up' : sort === 'price-desc' ? 'arrow-down' : 'swap-vertical'}
                size={14}
                color={sort.startsWith('price') ? colors.green700 : colors.ink2}
              />
            </Pressable>
            <Pressable
              style={[styles.sortItem, { flexDirection: 'row', justifyContent: 'center', gap: 2 }]}
              onPress={() => {
                setDraft(filters);
                setFilterOpen(true);
              }}
            >
              <Ionicons name="funnel-outline" size={14} color={activeFilters ? colors.green700 : colors.ink2} />
              <Text style={[styles.sortText, activeFilters > 0 && styles.sortActive]}>Lọc{activeFilters ? ` (${activeFilters})` : ''}</Text>
            </Pressable>
          </View>
          {category ? (
            <View style={styles.filterRow}>
              <Pressable style={styles.filterChip} onPress={() => setCategory(undefined)}>
                <Text style={styles.filterText}>{categories.find((c) => c.id === category)?.name}</Text>
                <Ionicons name="close" size={14} color={colors.green700} />
              </Pressable>
            </View>
          ) : null}
          <FlatList
            data={results}
            keyExtractor={(p) => p.id}
            numColumns={2}
            columnWrapperStyle={{ gap: 8, paddingHorizontal: 10 }}
            contentContainerStyle={{ gap: 8, paddingVertical: 10 }}
            renderItem={({ item }) => <ProductCard product={item} width={cardW} />}
            ListEmptyComponent={<Empty icon="search-outline" title="Không tìm thấy sản phẩm" subtitle="Thử từ khóa khác hoặc bỏ bớt bộ lọc nhé." />}
          />
        </>
      )}

      <Modal visible={filterOpen} transparent animationType="fade" onRequestClose={() => setFilterOpen(false)}>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setFilterOpen(false)} />
          <View style={[styles.panel, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
            <Text style={styles.panelTitle}>Bộ lọc tìm kiếm</Text>
            <ScrollView contentContainerStyle={{ gap: 4 }}>
              <Text style={styles.group}>Khoảng giá</Text>
              <View style={styles.chips}>
                {PRICE_RANGES.map((r) => {
                  const on = draft.price?.[0] === r.range[0];
                  return (
                    <Pressable key={r.label} style={[styles.fChip, on && styles.fChipOn]} onPress={() => setDraft({ ...draft, price: on ? undefined : r.range })}>
                      <Text style={[styles.fChipText, on && { color: colors.green700 }]}>{r.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.group}>Đánh giá</Text>
              <View style={styles.chips}>
                {[4.8, 4.5, 4].map((r) => {
                  const on = draft.minRating === r;
                  return (
                    <Pressable key={r} style={[styles.fChip, on && styles.fChipOn]} onPress={() => setDraft({ ...draft, minRating: on ? undefined : r })}>
                      <Text style={[styles.fChipText, on && { color: colors.green700 }]}>Từ {r} ★</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.group}>Dịch vụ & khuyến mãi</Text>
              <View style={styles.chips}>
                {(
                  [
                    ['mall', 'VHFresh Mall'],
                    ['freeship', 'Freeship'],
                    ['inStock', 'Còn hàng'],
                  ] as const
                ).map(([k, label]) => {
                  const on = !!draft[k];
                  return (
                    <Pressable key={k} style={[styles.fChip, on && styles.fChipOn]} onPress={() => setDraft({ ...draft, [k]: on ? undefined : true })}>
                      <Text style={[styles.fChipText, on && { color: colors.green700 }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.group}>Nơi bán</Text>
              <View style={styles.chips}>
                {LOCATIONS.map((l) => {
                  const on = draft.location === l;
                  return (
                    <Pressable key={l} style={[styles.fChip, on && styles.fChipOn]} onPress={() => setDraft({ ...draft, location: on ? undefined : l })}>
                      <Text style={[styles.fChipText, on && { color: colors.green700 }]}>{l}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Thiết lập lại" variant="outline" onPress={() => setDraft({})} style={{ flex: 1, paddingHorizontal: 6 }} />
              <Button
                title="Áp dụng"
                onPress={() => {
                  setFilters(draft);
                  setFilterOpen(false);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  panel: { width: '82%', maxWidth: 360, backgroundColor: colors.surface, paddingHorizontal: 14, gap: 10 },
  panelTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.green800 },
  group: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink, marginTop: 10, marginBottom: 4 },
  fChip: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.cream, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 7 },
  fChipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  fChipText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 10, backgroundColor: colors.surface },
  voice: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.honey50, fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  inputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, borderRadius: 8, borderWidth: 1, borderColor: colors.green600, paddingHorizontal: 10 },
  input: { flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 14, color: colors.ink, paddingVertical: 0 },
  searchBtn: { backgroundColor: colors.fill700, borderRadius: 8, paddingHorizontal: 12, height: 38, justifyContent: 'center' },
  searchBtnText: { color: colors.white, fontFamily: fonts.semibold },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  head: { fontFamily: fonts.semibold, fontSize: 14, color: colors.green800, marginBottom: 8 },
  clear: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3 },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line },
  recentText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  sortBar: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line },
  sortItem: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  sortText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  sortActive: { color: colors.green700, fontFamily: fonts.semibold },
  filterRow: { flexDirection: 'row', paddingHorizontal: 10, paddingTop: 10 },
  filterChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.green50, borderColor: colors.green600, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  filterText: { fontFamily: fonts.medium, fontSize: 12, color: colors.green700 },
}),
);
