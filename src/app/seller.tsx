import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { SmallBtn } from '../components/OrderActions';
import { OrderCard, STATUS_LABEL } from '../components/OrderCard';
import { Badge, Button, Empty, Stars } from '../components/ui';
import { minPrice, shops, totalStock } from '../data/catalog';
import type { OrderStatus } from '../data/types';
import { unreadIn, useStore } from '../store/AppStore';
import { colors, fonts } from '../theme';
import { previewText, timeLabel } from '../utils/chat';
import { compact, formatDate, vnd } from '../utils/format';

// Kênh người bán (bản demo, dữ liệu mẫu): người bán xem và xử lý đơn, sản phẩm, tin nhắn, đánh giá của shop.
// Khi có backend, mỗi tài khoản người bán chỉ thấy shop của chính mình.

type Tab = 'orders' | 'products' | 'chat' | 'reviews';
type Filter = OrderStatus | 'return';

export default function SellerScreen() {
  const { state, dispatch, catalog } = useStore();
  const [shopId, setShopId] = useState(shops[0].id);
  const [tab, setTab] = useState<Tab>('orders');
  const [filter, setFilter] = useState<Filter>('pending');
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const orders = state.orders.filter((o) => o.shopId === shopId);
  const revenue = orders.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.total, 0);
  const myProducts = catalog.all.filter((p) => p.shopId === shopId);
  const returns = orders.filter((o) => o.returnRequest?.status === 'requested');
  const list = filter === 'return' ? orders.filter((o) => o.returnRequest) : orders.filter((o) => o.status === filter);
  const chatUnread = unreadIn(state, shopId, 'shop');
  const messages = state.chats[shopId] ?? [];
  const reviews = myProducts.flatMap((p) => (state.userReviews[p.id] ?? []).map((r) => ({ product: p, review: r })));
  const lowStock = myProducts.filter((p) => !p.hidden && totalStock(p) < 10).length;

  const next: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
    pending: { to: 'packing', label: 'Xác nhận đơn' },
    packing: { to: 'shipping', label: 'Giao cho vận chuyển' },
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12, gap: 8 }}>
        {shops.map((s) => (
          <Pressable key={s.id} onPress={() => setShopId(s.id)} style={[styles.shopChip, shopId === s.id && styles.shopChipOn]}>
            <Text style={[styles.shopChipText, shopId === s.id && { color: colors.white }]}>{s.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.stats}>
        <Stat label="Chờ xác nhận" value={String(orders.filter((o) => o.status === 'pending').length)} />
        <Stat label="Chờ lấy hàng" value={String(orders.filter((o) => o.status === 'packing').length)} />
        <Stat label="Trả hàng" value={String(returns.length)} />
        <Stat label="Doanh thu" value={vnd(revenue)} />
      </View>
      {lowStock > 0 ? (
        <Pressable style={styles.warn} onPress={() => setTab('products')}>
          <Ionicons name="warning-outline" size={16} color={colors.honey} />
          <Text style={styles.warnText}>{lowStock} sản phẩm sắp hết hàng (dưới 10). Bấm để xem.</Text>
        </Pressable>
      ) : null}

      <View style={styles.tabs}>
        {(
          [
            ['orders', 'Đơn hàng', 0],
            ['products', 'Sản phẩm', 0],
            ['chat', 'Tin nhắn', chatUnread],
            ['reviews', 'Đánh giá', 0],
          ] as const
        ).map(([k, label, badge]) => (
          <Pressable key={k} style={[styles.tab, tab === k && styles.tabOn]} onPress={() => setTab(k)}>
            <View>
              <Text style={[styles.tabText, tab === k && { color: colors.green700, fontFamily: fonts.semibold }]}>{label}</Text>
              {badge > 0 ? <Badge count={badge} style={{ top: -8, right: -14 }} /> : null}
            </View>
          </Pressable>
        ))}
      </View>

      {tab === 'orders' ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 10, gap: 8 }}>
            {(['pending', 'packing', 'shipping', 'delivered', 'return', 'cancelled'] as Filter[]).map((s) => (
              <Pressable key={s} onPress={() => setFilter(s)} style={[styles.filter, filter === s && styles.filterOn]}>
                <Text style={[styles.filterText, filter === s && { color: colors.green700 }]}>
                  {s === 'return' ? `Trả hàng${returns.length ? ` (${returns.length})` : ''}` : STATUS_LABEL[s]}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          {list.length === 0 ? (
            <Empty icon="file-tray-outline" title="Không có đơn nào" subtitle="Đặt thử một đơn từ app để thấy đơn xuất hiện ở đây." />
          ) : (
            list.map((o) => {
              const n = next[o.status];
              const rr = o.returnRequest;
              return (
                <View key={o.id}>
                  <OrderCard
                    order={o}
                    actions={
                      rr?.status === 'requested' ? (
                        <>
                          <SmallBtn title="Từ chối" onPress={() => dispatch({ type: 'return/resolve', id: o.id, approve: false })} />
                          <SmallBtn primary title="Đồng ý hoàn tiền" onPress={() => dispatch({ type: 'return/resolve', id: o.id, approve: true })} />
                        </>
                      ) : n ? (
                        <SmallBtn primary title={n.label} onPress={() => dispatch({ type: 'orders/status', id: o.id, status: n.to })} />
                      ) : undefined
                    }
                  />
                  {rr ? (
                    <View style={styles.returnBox}>
                      <Text style={styles.returnTitle}>
                        Yêu cầu trả hàng ·{' '}
                        {rr.status === 'requested' ? 'Chờ xử lý' : rr.status === 'approved' ? 'Đã đồng ý' : 'Đã từ chối'}
                      </Text>
                      <Text style={styles.returnText}>Lý do: {rr.reason}</Text>
                      {rr.note ? <Text style={styles.returnText}>Ghi chú: {rr.note}</Text> : null}
                      <Text style={styles.returnText}>Số tiền hoàn: {vnd(rr.refund)}</Text>
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </>
      ) : null}

      {tab === 'products' ? (
        <View style={{ backgroundColor: colors.white, marginTop: 10 }}>
          <View style={{ padding: 12 }}>
            <Button
              title="Thêm sản phẩm mới"
              icon="add-circle-outline"
              onPress={() => router.push({ pathname: '/seller-product', params: { shopId } })}
            />
          </View>
          {myProducts.map((p) => {
            const stock = totalStock(p);
            return (
              <Pressable
                key={p.id}
                style={[styles.pRow, p.hidden && { opacity: 0.55 }]}
                onPress={() => router.push({ pathname: '/seller-product', params: { shopId, id: p.id } })}
              >
                <Image source={p.images[0]} style={styles.pImg} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.pName} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.pMeta}>
                    {vnd(minPrice(p))} · Đã bán {compact(p.sold)}
                  </Text>
                  <Text style={[styles.pMeta, stock === 0 ? { color: colors.red } : stock < 10 ? { color: colors.honey } : null]}>
                    Kho: {stock} {stock === 0 ? '· Hết hàng' : stock < 10 ? '· Sắp hết' : ''}
                    {p.hidden ? ' · Đang ẩn' : ''}
                  </Text>
                </View>
                <Pressable onPress={() => dispatch({ type: 'product/toggleHidden', productId: p.id })} hitSlop={8} style={styles.hideBtn}>
                  <Ionicons name={p.hidden ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.green700} />
                </Pressable>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {tab === 'chat' ? (
        messages.length === 0 ? (
          <Empty icon="chatbubbles-outline" title="Chưa có tin nhắn" subtitle="Khi khách nhắn tin cho shop, hội thoại sẽ hiện ở đây." />
        ) : (
          <Pressable style={styles.chatRow} onPress={() => router.push({ pathname: '/chat/[shopId]', params: { shopId, as: 'seller' } })}>
            <View style={styles.chatAvatar}>
              <Ionicons name="person" size={22} color={colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[styles.pName, chatUnread > 0 && { fontFamily: fonts.bold }]}>{state.user?.name ?? 'Khách hàng'}</Text>
                <Text style={styles.pMeta}>{timeLabel(messages[messages.length - 1].at)}</Text>
              </View>
              <Text style={styles.pMeta} numberOfLines={1}>
                {previewText(messages[messages.length - 1], messages[messages.length - 1].from === 'shop')}
              </Text>
            </View>
            {chatUnread > 0 ? <Badge count={chatUnread} style={{ position: 'relative', top: 0, right: 0 }} /> : null}
          </Pressable>
        )
      ) : null}

      {tab === 'reviews' ? (
        reviews.length === 0 ? (
          <Empty icon="star-outline" title="Chưa có đánh giá mới" subtitle="Đánh giá của khách sau khi nhận hàng sẽ hiện ở đây." />
        ) : (
          reviews.map(({ product, review }) => {
            const key = `${product.id}-${review.at}`;
            return (
              <View key={key} style={styles.reviewCard}>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Image source={product.images[0]} style={{ width: 40, height: 40, borderRadius: 6 }} />
                  <Text style={[styles.pName, { flex: 1 }]} numberOfLines={1}>
                    {product.name}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                  <Text style={styles.pName}>{review.user}</Text>
                  <Stars value={review.rating} />
                  <Text style={styles.pMeta}>{review.at ? formatDate(review.at) : ''}</Text>
                </View>
                {review.text ? <Text style={styles.reviewText}>{review.text}</Text> : null}
                {review.sellerReply ? (
                  <View style={styles.replyBox}>
                    <Text style={styles.replyLabel}>Phản hồi của bạn</Text>
                    <Text style={styles.reviewText}>{review.sellerReply}</Text>
                  </View>
                ) : replyFor === key ? (
                  <View style={{ gap: 8, marginTop: 8 }}>
                    <TextInput
                      value={replyText}
                      onChangeText={setReplyText}
                      placeholder="Cảm ơn khách, giải đáp thắc mắc…"
                      placeholderTextColor={colors.ink3}
                      style={styles.replyInput}
                      multiline
                    />
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                      <SmallBtn title="Hủy" onPress={() => setReplyFor(null)} />
                      <SmallBtn
                        primary
                        title="Gửi phản hồi"
                        onPress={() => {
                          if (!replyText.trim() || !review.at) return;
                          dispatch({ type: 'review/reply', productId: product.id, at: review.at, reply: replyText.trim() });
                          setReplyFor(null);
                          setReplyText('');
                        }}
                      />
                    </View>
                  </View>
                ) : (
                  <View style={{ alignItems: 'flex-end', marginTop: 8 }}>
                    <SmallBtn
                      title="Phản hồi"
                      onPress={() => {
                        setReplyFor(key);
                        setReplyText('');
                      }}
                    />
                  </View>
                )}
              </View>
            );
          })
        )
      ) : null}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shopChip: { borderWidth: 1, borderColor: colors.green700, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.white },
  shopChipOn: { backgroundColor: colors.green700 },
  shopChipText: { fontFamily: fonts.medium, fontSize: 13, color: colors.green700 },
  stats: { flexDirection: 'row', backgroundColor: colors.white, paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statValue: { fontFamily: fonts.bold, fontSize: 16, color: colors.green800 },
  statLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2, textAlign: 'center' },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.honey50, paddingHorizontal: 12, paddingVertical: 8 },
  warnText: { fontFamily: fonts.regular, fontSize: 12, color: colors.honey, flex: 1 },
  tabs: { flexDirection: 'row', backgroundColor: colors.white, marginTop: 10, borderBottomWidth: 1, borderColor: colors.line },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: colors.green700 },
  tabText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  filter: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.white },
  filterOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
  filterText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  returnBox: { backgroundColor: colors.honey50, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  returnTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.honey },
  returnText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  pRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: 1, borderColor: colors.line },
  pImg: { width: 52, height: 52, borderRadius: 6, backgroundColor: colors.cream2 },
  pName: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  pMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  hideBtn: { padding: 6 },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, padding: 14, marginTop: 10 },
  chatAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.green500, alignItems: 'center', justifyContent: 'center' },
  reviewCard: { backgroundColor: colors.white, padding: 12, marginTop: 10 },
  reviewText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink, marginTop: 6, lineHeight: 20 },
  replyBox: { backgroundColor: colors.cream2, borderRadius: 6, padding: 8, marginTop: 8 },
  replyLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.green800 },
  replyInput: { minHeight: 60, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, fontFamily: fonts.regular, color: colors.ink, textAlignVertical: 'top' },
});
