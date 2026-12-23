import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getShop } from '../../data/catalog';
import type { ChatMessage } from '../../data/types';
import { useStore } from '../../store/AppStore';
import { colors, fonts } from '../../theme';
import { uid } from '../../utils/format';

// Bản demo: shop tự trả lời. Khi có backend, dùng Supabase Realtime để chat thật.
const makeMessage = (from: ChatMessage['from'], text: string): ChatMessage => ({ id: uid('M'), from, text, at: Date.now() });

const AUTO_REPLY = 'Cảm ơn bạn đã nhắn tin! Shop sẽ phản hồi trong ít phút. Hotline hỗ trợ: 0936 658 231 🌱';

export default function ChatScreen() {
  const { shopId } = useLocalSearchParams<{ shopId: string }>();
  const insets = useSafeAreaInsets();
  const shop = getShop(shopId);
  const { state, dispatch } = useStore();
  const messages = state.chats[shopId] ?? [];
  const [text, setText] = useState('');
  const listRef = useRef<FlatList>(null);
  const quick = ['Sản phẩm còn hàng không shop?', 'Bao lâu thì nhận được hàng?', 'Có được kiểm tra hàng không?'];

  useEffect(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  }, [messages.length]);

  const send = (t = text) => {
    const body = t.trim();
    if (!body) return;
    dispatch({ type: 'chat/send', shopId, message: makeMessage('me', body) });
    setText('');
    if (!messages.some((m) => m.from === 'shop')) {
      setTimeout(() => dispatch({ type: 'chat/send', shopId, message: makeMessage('shop', AUTO_REPLY) }), 900);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: shop?.name ?? 'Chat' }} />
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 12, gap: 8, flexGrow: 1 }}
        ListHeaderComponent={
          <Text style={styles.notice}>Hãy trò chuyện với Shop để được tư vấn. Không chia sẻ mật khẩu hay mã OTP với bất kỳ ai.</Text>
        }
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.from === 'me' ? styles.me : styles.shop]}>
            <Text style={[styles.text, item.from === 'me' && { color: colors.white }]}>{item.text}</Text>
          </View>
        )}
      />
      {messages.length === 0 ? (
        <View style={styles.quick}>
          {quick.map((q) => (
            <Pressable key={q} style={styles.quickChip} onPress={() => send(q)}>
              <Text style={styles.quickText}>{q}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
        <TextInput value={text} onChangeText={setText} placeholder="Nhập tin nhắn…" placeholderTextColor={colors.ink3} style={styles.input} onSubmitEditing={() => send()} />
        <Pressable onPress={() => send()} style={styles.send} disabled={!text.trim()}>
          <Ionicons name="send" size={20} color={text.trim() ? colors.green700 : colors.line} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  notice: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, textAlign: 'center', backgroundColor: colors.honey50, padding: 10, borderRadius: 8, marginBottom: 8 },
  bubble: { maxWidth: '80%', padding: 10, borderRadius: 12 },
  me: { alignSelf: 'flex-end', backgroundColor: colors.green700, borderBottomRightRadius: 2 },
  shop: { alignSelf: 'flex-start', backgroundColor: colors.white, borderBottomLeftRadius: 2 },
  text: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink, lineHeight: 20 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  quickChip: { borderWidth: 1, borderColor: colors.green600, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.white },
  quickText: { fontFamily: fonts.regular, fontSize: 12, color: colors.green700 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.white, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1, borderColor: colors.line },
  input: { flex: 1, height: 40, borderRadius: 20, backgroundColor: colors.cream, paddingHorizontal: 14, fontFamily: fonts.regular, color: colors.ink },
  send: { padding: 6 },
});
