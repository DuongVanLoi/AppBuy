import { Image } from 'expo-image';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import type { Product } from '../../data/types';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { formatDate } from '../../utils/format';
import { SmallBtn } from '../OrderActions';
import { Empty, Stars } from '../ui';

/** Ô trả lời dùng chung cho đánh giá và câu hỏi. */
function ReplyBox({ placeholder, onSend }: { placeholder: string; onSend: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open) {
    return (
      <View style={{ alignItems: 'flex-end', marginTop: 8 }}>
        <SmallBtn title="Trả lời" onPress={() => setOpen(true)} />
      </View>
    );
  }
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <TextInput value={text} onChangeText={setText} placeholder={placeholder} placeholderTextColor={colors.ink3} style={styles.input} multiline />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <SmallBtn title="Hủy" onPress={() => setOpen(false)} />
        <SmallBtn
          primary
          title="Gửi"
          onPress={() => {
            if (!text.trim()) return;
            onSend(text.trim());
            setOpen(false);
            setText('');
          }}
        />
      </View>
    </View>
  );
}

function ProductHead({ product }: { product: Product }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Image source={product.images[0]} style={{ width: 36, height: 36, borderRadius: 6 }} />
      <Text style={[styles.name, { flex: 1 }]} numberOfLines={1}>
        {product.name}
      </Text>
    </View>
  );
}

/** Đánh giá mới và câu hỏi của khách cho các sản phẩm của shop. */
export function FeedbackPanel({ products }: { products: Product[] }) {
  const { state, dispatch } = useStore();
  const questions = products.flatMap((p) => (state.questions[p.id] ?? []).map((q) => ({ product: p, q })));
  const reviews = products.flatMap((p) => (state.userReviews[p.id] ?? []).map((r) => ({ product: p, r })));

  if (!questions.length && !reviews.length) {
    return <Empty icon="chatbox-ellipses-outline" title="Chưa có đánh giá hay câu hỏi mới" subtitle="Đánh giá sau khi nhận hàng và câu hỏi trên trang sản phẩm sẽ hiện ở đây." />;
  }

  return (
    <View>
      {questions.length ? <Text style={styles.section}>Hỏi đáp ({questions.filter((x) => !x.q.answer).length} chưa trả lời)</Text> : null}
      {questions.map(({ product, q }) => (
        <View key={q.id} style={styles.card}>
          <ProductHead product={product} />
          <Text style={styles.text}>
            <Text style={styles.qMark}>H: </Text>
            {q.text}
          </Text>
          <Text style={styles.muted}>
            {q.user} · {formatDate(q.at)}
          </Text>
          {q.answer ? (
            <View style={styles.replyBox}>
              <Text style={styles.replyLabel}>Shop đã trả lời</Text>
              <Text style={styles.text}>{q.answer}</Text>
            </View>
          ) : (
            <ReplyBox placeholder="Trả lời câu hỏi của khách…" onSend={(answer) => dispatch({ type: 'question/answer', productId: product.id, id: q.id, answer })} />
          )}
        </View>
      ))}

      {reviews.length ? <Text style={styles.section}>Đánh giá của khách</Text> : null}
      {reviews.map(({ product, r }) => (
        <View key={r.id ?? `${product.id}-${r.at}`} style={styles.card}>
          <ProductHead product={product} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <Text style={styles.name}>{r.user}</Text>
            <Stars value={r.rating} />
            <Text style={styles.muted}>{r.at ? formatDate(r.at) : ''}</Text>
          </View>
          {r.text ? <Text style={styles.text}>{r.text}</Text> : null}
          {r.images?.length ? (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
              {r.images.map((u) => (
                <Image key={u} source={u} style={{ width: 56, height: 56, borderRadius: 6 }} />
              ))}
            </View>
          ) : null}
          {r.sellerReply ? (
            <View style={styles.replyBox}>
              <Text style={styles.replyLabel}>Phản hồi của bạn</Text>
              <Text style={styles.text}>{r.sellerReply}</Text>
            </View>
          ) : r.at ? (
            <ReplyBox placeholder="Cảm ơn khách, giải đáp thắc mắc…" onSend={(reply) => dispatch({ type: 'review/reply', productId: product.id, at: r.at!, reply, id: r.id })} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  section: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink3, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 2 },
  card: { backgroundColor: colors.surface, padding: 12, marginTop: 8 },
  name: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  text: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink, marginTop: 6, lineHeight: 20 },
  qMark: { fontFamily: fonts.bold, color: colors.green700 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  replyBox: { backgroundColor: colors.cream2, borderRadius: 6, padding: 8, marginTop: 8 },
  replyLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.green800 },
  input: { minHeight: 60, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, fontFamily: fonts.regular, color: colors.ink, textAlignVertical: 'top' },
}),
);
