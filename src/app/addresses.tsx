import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Empty, Tag } from '../components/ui';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { goBack } from '../utils/nav';

export default function AddressesScreen() {
  const { pick } = useLocalSearchParams<{ pick?: string }>();
  const { state, dispatch } = useStore();

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={state.addresses}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ paddingBottom: 100 }}
        ListEmptyComponent={<Empty icon="location-outline" title="Bạn chưa có địa chỉ nào" />}
        renderItem={({ item: a }) => (
          <Pressable
            style={styles.card}
            onPress={() => {
              if (pick) {
                dispatch({ type: 'address/upsert', address: { ...a, isDefault: true } });
                goBack();
              } else {
                router.push({ pathname: '/address-form', params: { id: a.id } });
              }
            }}
          >
            {pick ? <Ionicons name={a.isDefault ? 'radio-button-on' : 'radio-button-off'} size={20} color={colors.green700} /> : null}
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.name}>
                {a.name} <Text style={styles.phone}>| {a.phone}</Text>
              </Text>
              <Text style={styles.text}>{a.detail}</Text>
              <Text style={styles.text}>
                {[a.ward, a.district, a.province].filter(Boolean).join(', ')}
              </Text>
              {a.isDefault ? (
                <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                  <Tag text="Mặc định" tone="outline" />
                </View>
              ) : null}
            </View>
            <Pressable onPress={() => router.push({ pathname: '/address-form', params: { id: a.id } })} hitSlop={8}>
              <Text style={styles.edit}>Sửa</Text>
            </Pressable>
          </Pressable>
        )}
      />
      <View style={styles.bottom}>
        <Button title="Thêm địa chỉ mới" icon="add-circle-outline" variant="outline" onPress={() => router.push('/address-form')} />
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: colors.surface, padding: 14, borderBottomWidth: 1, borderColor: colors.line },
  name: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  phone: { fontFamily: fonts.regular, color: colors.ink3 },
  text: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  edit: { fontFamily: fonts.medium, color: colors.green700 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, paddingBottom: 28, backgroundColor: colors.surface },
}),
);
