import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Empty } from '../components/ui';
import type { User } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { pickImage } from '../utils/media';
import { goBack } from '../utils/nav';

const GENDERS: [NonNullable<User['gender']>, string][] = [
  ['male', 'Nam'],
  ['female', 'Nữ'],
  ['other', 'Khác'],
];

export default function ProfileScreen() {
  const { state, dispatch } = useStore();
  const user = state.user;
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [gender, setGender] = useState(user?.gender);
  const [birthday, setBirthday] = useState(user?.birthday ?? '');
  const [avatar, setAvatar] = useState(user?.avatar);
  const [error, setError] = useState('');

  if (!user) return <Empty icon="person-outline" title="Bạn chưa đăng nhập" action={{ title: 'Đăng nhập', onPress: () => router.replace('/login') }} />;

  const save = () => {
    if (name.trim().length < 2) return setError('Tên cần ít nhất 2 ký tự.');
    if (email && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Email không hợp lệ.');
    if (birthday && !/^\d{2}\/\d{2}\/\d{4}$/.test(birthday)) return setError('Ngày sinh theo dạng DD/MM/YYYY.');
    dispatch({ type: 'user/update', patch: { name: name.trim(), email: email.trim() || undefined, gender, birthday: birthday || undefined, avatar } });
    goBack('/account');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Pressable onPress={async () => setAvatar((await pickImage()) ?? avatar)} style={styles.avatar}>
            {avatar ? <Image source={avatar} style={styles.avatarImg} /> : <Text style={styles.avatarText}>{(name || user.name).charAt(0).toUpperCase()}</Text>}
            <View style={styles.camera}>
              <Ionicons name="camera" size={14} color={colors.white} />
            </View>
          </Pressable>
          <Text style={styles.phone}>{user.phone}</Text>
        </View>
        <View style={styles.block}>
          <Text style={styles.label}>Tên hiển thị</Text>
          <TextInput value={name} onChangeText={setName} style={styles.input} maxLength={40} />
          <Text style={styles.label}>Email</Text>
          <TextInput value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="ban@vidu.com" placeholderTextColor={colors.ink3} style={styles.input} />
          <Text style={styles.label}>Giới tính</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {GENDERS.map(([g, label]) => (
              <Pressable key={g} onPress={() => setGender(g)} style={[styles.chip, gender === g && styles.chipOn]}>
                <Text style={[styles.chipText, gender === g && { color: colors.green700 }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Ngày sinh</Text>
          <TextInput value={birthday} onChangeText={setBirthday} placeholder="DD/MM/YYYY" placeholderTextColor={colors.ink3} keyboardType="numbers-and-punctuation" style={styles.input} maxLength={10} />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Lưu" onPress={save} style={{ margin: 12 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  top: { alignItems: 'center', backgroundColor: colors.fill700, paddingVertical: 20, gap: 8 },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: 84, height: 84, borderRadius: 42 },
  avatarText: { fontFamily: fonts.bold, fontSize: 32, color: colors.green700 },
  camera: { position: 'absolute', right: 0, bottom: 0, backgroundColor: colors.fillHoney, borderRadius: 12, padding: 5, borderWidth: 2, borderColor: colors.surface },
  phone: { fontFamily: fonts.regular, fontSize: 13, color: colors.onFill },
  block: { backgroundColor: colors.surface, padding: 14, gap: 6 },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, marginTop: 6 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 10, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6 },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  error: { color: colors.red, fontFamily: fonts.regular, fontSize: 13, paddingHorizontal: 12, paddingTop: 10 },
}),
);
