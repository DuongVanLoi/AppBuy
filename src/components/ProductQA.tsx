import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { formatDate, maskName, uid } from '../utils/format';

/** Hỏi đáp trên trang sản phẩm: người mua hỏi, shop trả lời từ Kênh người bán. */
export function ProductQA({ productId }: { productId: string }) {
  const { state, dispatch, catalog } = useStore();
  const [text, setText] = useState('');
  const [all, setAll] = useState(false);
  const [sent, setSent] = useState(false);
  const list = catalog.questionsFor(productId);

  const ask = () => {
    if (!state.user) return router.push('/login');
    const t = text.trim();
    if (t.length < 5) return;
    dispatch({
      type: 'question/ask',
      productId,
      question: { id: uid('Q'), user: maskName(state.user.name), text: t, at: Date.now() },
    });
    setText('');
    setSent(true);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Hỏi đáp về sản phẩm ({list.length})</Text>
      {list.length === 0 ? <Text style={styles.muted}>Chưa có câu hỏi nào. Hãy là người đầu tiên đặt câu hỏi!</Text> : null}
      {(all ? list : list.slice(0, 2)).map((q) => (
        <View key={q.id} style={styles.item}>
          <Text style={styles.q}>
            <Text style={styles.mark}>H: </Text>
            {q.text}
          </Text>
          {q.answer ? (
            <Text style={styles.a}>
              <Text style={[styles.mark, { color: colors.honey }]}>Đ: </Text>
              {q.answer}
            </Text>
          ) : (
            <Text style={styles.muted}>Đang chờ Shop trả lời…</Text>
          )}
          <Text style={styles.muted}>
            {q.user} · {formatDate(q.at)}
          </Text>
        </View>
      ))}
      {list.length > 2 ? (
        <Pressable onPress={() => setAll(!all)}>
          <Text style={styles.more}>{all ? 'Thu gọn ▲' : `Xem tất cả ${list.length} câu hỏi ▼`}</Text>
        </Pressable>
      ) : null}
      <View style={styles.askRow}>
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            setSent(false);
          }}
          placeholder="Đặt câu hỏi cho Shop…"
          placeholderTextColor={colors.ink3}
          style={styles.input}
          maxLength={200}
        />
        <Pressable onPress={ask} style={[styles.send, text.trim().length < 5 && { opacity: 0.4 }]} hitSlop={6}>
          <Ionicons name="send" size={18} color={colors.white} />
        </Pressable>
      </View>
      {sent ? <Text style={[styles.muted, { color: colors.green700 }]}>Đã gửi câu hỏi. Shop sẽ trả lời sớm nhé!</Text> : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  card: { backgroundColor: colors.surface, marginTop: 8, padding: 12, gap: 6 },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.green800 },
  item: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 8, marginTop: 4, gap: 3 },
  q: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  a: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2, lineHeight: 20 },
  mark: { fontFamily: fonts.bold, color: colors.green700 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  more: { color: colors.green700, fontFamily: fonts.medium, fontSize: 13, textAlign: 'center', paddingTop: 6 },
  askRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6 },
  input: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.fill700, alignItems: 'center', justifyContent: 'center' },
}),
);
