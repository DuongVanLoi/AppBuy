import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isRemote } from '../../backend/client';
import { chatKey } from '../../backend/sync';
import { ChatBubble } from '../../components/ChatBubble';
import { minPrice } from '../../data/catalog';
import { autoReply, QUICK_QUESTIONS, SELLER_QUICK_REPLIES } from '../../data/chatbot';
import type { ChatMessage } from '../../data/types';
import { confirm } from '../../components/OrderActions';
import { Empty } from '../../components/ui';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { uid, vnd } from '../../utils/format';
import { pickImage } from '../../utils/media';

const makeMessage = (from: ChatMessage['from'], extra: Partial<ChatMessage>): ChatMessage => ({
  id: uid('M'),
  from,
  text: '',
  at: Date.now(),
  ...extra,
});

export default function ChatScreen() {
  const params = useLocalSearchParams<{ shopId: string; as?: string; buyerId?: string; productId?: string; orderId?: string }>();
  const { shopId } = params;
  const asSeller = params.as === 'seller';
  const insets = useSafeAreaInsets();
  const { state, dispatch, findOrder, catalog } = useStore();
  const shop = catalog.getShop(shopId);
  // Mỗi khách của shop là một hội thoại riêng
  const key = chatKey(shopId, asSeller ? params.buyerId : undefined);
  const messages = state.chats[key] ?? [];
  const blockedBy = state.chatBlocked[key];
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [attachProduct, setAttachProduct] = useState(params.productId);
  const [attachOrder, setAttachOrder] = useState(params.orderId);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const replyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const me: ChatMessage['from'] = asSeller ? 'shop' : 'me';
  const side = asSeller ? 'shop' : 'buyer';
  const product = attachProduct ? catalog.getProduct(attachProduct) : undefined;
  const order = findOrder(attachOrder);
  const buyerName = state.chatNames[key] ?? state.user?.name ?? 'Khách hàng';

  // Đánh dấu đã đọc khi mở hoặc khi có tin mới
  useEffect(() => {
    dispatch({ type: 'chat/read', shopId: key, side });
  }, [dispatch, key, side, messages.length]);

  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [messages.length, typing]);

  useEffect(() => () => {
    if (replyTimer.current) clearTimeout(replyTimer.current);
  }, []);

  const send = (extra: Partial<ChatMessage>) => {
    dispatch({ type: 'chat/send', shopId: key, message: makeMessage(me, extra) });
    // Dữ liệu mẫu: khi người mua nhắn, shop tự trả lời sau ~1,5 giây
    if (!asSeller && !isRemote) {
      if (replyTimer.current) clearTimeout(replyTimer.current);
      setTyping(true);
      replyTimer.current = setTimeout(() => {
        setTyping(false);
        dispatch({ type: 'chat/send', shopId, message: makeMessage('shop', { text: autoReply(shop?.name ?? 'Shop', extra.text ?? '', extra) }) });
      }, 1500);
    }
  };

  const sendText = (t = text) => {
    const body = t.trim();
    if (!body) return;
    setText('');
    send({ text: body });
  };

  const sendImage = async () => {
    const uri = await pickImage();
    if (uri) send({ image: uri });
  };

  if (isRemote && !state.user)
    return <Empty icon="chatbubbles-outline" title="Đăng nhập để nhắn tin với shop" action={{ title: 'Đăng nhập', onPress: () => router.push('/login') }} />;

  const quick = asSeller ? SELLER_QUICK_REPLIES : QUICK_QUESTIONS;
  const title = asSeller ? buyerName : (shop?.name ?? 'Chat');

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 16 }}>
              {messages.length && !blockedBy ? (
                <Pressable
                  accessibilityLabel={asSeller ? 'Chặn khách này' : 'Chặn shop này'}
                  hitSlop={8}
                  onPress={() =>
                    confirm(asSeller ? 'Chặn khách này?' : 'Chặn shop này?', 'Hai bên không nhắn tin được cho nhau đến khi bạn bỏ chặn.', () => dispatch({ type: 'chat/block', key, side: me, on: true }))
                  }
                >
                  <Ionicons name="ban-outline" size={21} color={colors.ink3} />
                </Pressable>
              ) : null}
              {asSeller ? null : (
                <Pressable onPress={() => router.push({ pathname: '/shop/[id]', params: { id: shopId } })} hitSlop={8} accessibilityLabel="Xem shop">
                  <Ionicons name="storefront-outline" size={22} color={colors.green700} />
                </Pressable>
              )}
            </View>
          ),
        }}
      />
      {asSeller ? (
        <View style={styles.sellerBar}>
          <Ionicons name="storefront" size={14} color={colors.honey} />
          <Text style={styles.sellerBarText}>Bạn đang trả lời với tư cách {shop?.name}</Text>
        </View>
      ) : null}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 12, gap: 10, flexGrow: 1 }}
        ListHeaderComponent={
          <Text style={styles.notice}>
            {asSeller
              ? 'Trả lời nhanh giúp tăng tỉ lệ phản hồi của shop.'
              : 'Hãy trò chuyện với Shop để được tư vấn. Không chia sẻ mật khẩu hay mã OTP với bất kỳ ai.'}
          </Text>
        }
        renderItem={({ item }) => <ChatBubble message={item} mine={item.from === me} />}
        ListFooterComponent={
          typing ? (
            <View style={styles.typing}>
              <Text style={styles.typingText}>{shop?.name.replace(' (demo)', '')} đang soạn tin…</Text>
            </View>
          ) : undefined
        }
      />

      {blockedBy ? (
        <View style={[styles.blocked, { paddingBottom: insets.bottom + 14 }]}>
          <Text style={styles.blockedText}>{blockedBy === me ? 'Bạn đã chặn hội thoại này.' : 'Bên kia đã ngừng nhận tin nhắn trong hội thoại này.'}</Text>
          {blockedBy === me ? (
            <Pressable onPress={() => dispatch({ type: 'chat/block', key, side: me, on: false })} hitSlop={8}>
              <Text style={styles.unblock}>Bỏ chặn</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
      <>
      {/* Sản phẩm / đơn hàng đang hỏi */}
      {product || order ? (
        <View style={styles.attach}>
          <Image source={product ? product.images[0] : order!.items[0].image} style={styles.attachImg} />
          <View style={{ flex: 1 }}>
            <Text style={styles.attachLabel}>{product ? 'Bạn đang hỏi về sản phẩm' : 'Bạn đang hỏi về đơn hàng'}</Text>
            <Text style={styles.attachTitle} numberOfLines={1}>
              {product ? product.name : `Đơn ${order!.id}`}
            </Text>
            <Text style={styles.attachPrice}>{vnd(product ? minPrice(product) : order!.total)}</Text>
          </View>
          <Pressable
            style={styles.attachSend}
            onPress={() => {
              send(product ? { productId: product.id } : { orderId: order!.id });
              setAttachProduct(undefined);
              setAttachOrder(undefined);
            }}
          >
            <Text style={styles.attachSendText}>Gửi</Text>
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() => {
              setAttachProduct(undefined);
              setAttachOrder(undefined);
            }}
          >
            <Ionicons name="close" size={18} color={colors.ink3} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.quick}>
        {quick.map((q) => (
          <Pressable key={q} style={styles.quickChip} onPress={() => sendText(q)}>
            <Text style={styles.quickText}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
        <Pressable onPress={sendImage} hitSlop={8}>
          <Ionicons name="image-outline" size={24} color={colors.green700} />
        </Pressable>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Nhập tin nhắn…"
          placeholderTextColor={colors.ink3}
          style={styles.input}
          onSubmitEditing={() => sendText()}
          returnKeyType="send"
        />
        <Pressable onPress={() => sendText()} style={styles.send} disabled={!text.trim()}>
          <Ionicons name="send" size={20} color={text.trim() ? colors.green700 : colors.line} />
        </Pressable>
      </View>
      </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  blocked: { backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line, padding: 14, alignItems: 'center', gap: 6 },
  blockedText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3, textAlign: 'center' },
  unblock: { fontFamily: fonts.semibold, fontSize: 14, color: colors.green700 },
  sellerBar: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.honey50, paddingHorizontal: 12, paddingVertical: 6 },
  sellerBarText: { fontFamily: fonts.medium, fontSize: 12, color: colors.honey },
  notice: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, textAlign: 'center', backgroundColor: colors.honey50, padding: 10, borderRadius: 8, marginBottom: 4 },
  typing: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginTop: 10 },
  typingText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, fontStyle: 'italic' },
  attach: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, padding: 10, borderTopWidth: 1, borderColor: colors.line },
  attachImg: { width: 44, height: 44, borderRadius: 6 },
  attachLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3 },
  attachTitle: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  attachPrice: { fontFamily: fonts.bold, fontSize: 12, color: colors.honey },
  attachSend: { backgroundColor: colors.fill700, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
  attachSendText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 13 },
  quick: { gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  quickChip: { borderWidth: 1, borderColor: colors.green600, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.surface },
  quickText: { fontFamily: fonts.regular, fontSize: 12, color: colors.green700 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1, borderColor: colors.line },
  input: { flex: 1, height: 40, borderRadius: 20, backgroundColor: colors.cream, paddingHorizontal: 14, fontFamily: fonts.regular, color: colors.ink },
  send: { padding: 6 },
}),
);
