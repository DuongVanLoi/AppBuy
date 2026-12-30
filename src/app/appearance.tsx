import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';

const MODES = [
  { id: 'system', icon: 'phone-portrait-outline', title: 'Theo máy', note: 'Tự đổi theo cài đặt sáng/tối của điện thoại' },
  { id: 'light', icon: 'sunny-outline', title: 'Sáng', note: 'Luôn dùng nền sáng' },
  { id: 'dark', icon: 'moon-outline', title: 'Tối', note: 'Dịu mắt khi dùng buổi tối' },
] as const;

export default function AppearanceScreen() {
  const { state, dispatch } = useStore();
  return (
    <ScrollView contentContainerStyle={{ paddingVertical: 10 }}>
      {MODES.map((m) => {
        const on = state.themeMode === m.id;
        return (
          <Pressable
            key={m.id}
            style={styles.row}
            onPress={() => dispatch({ type: 'theme/set', mode: m.id })}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
          >
            <Ionicons name={m.icon} size={22} color={colors.green700} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{m.title}</Text>
              <Text style={styles.note}>{m.note}</Text>
            </View>
            <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? colors.green700 : colors.ink3} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line },
    title: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
    note: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  }),
);
