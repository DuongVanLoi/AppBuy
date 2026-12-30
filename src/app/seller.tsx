import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SmallBtn } from '../components/OrderActions';
import { OrderCard, STATUS_LABEL } from '../components/OrderCard';
import { FeedbackPanel } from '../components/seller/FeedbackPanel';
import { FlashPanel } from '../components/seller/FlashPanel';
import { PromosPanel } from '../components/seller/PromosPanel';
import { StatsPanel } from '../components/seller/StatsPanel';
import { Badge, Button, Empty } from '../components/ui';
import { minPrice, totalStock } from '../data/catalog';
import type { Order, OrderStatus } from '../data/types';
import { unreadIn, useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { previewText, timeLabel } from '../utils/chat';
import { printPackingSlips } from '../utils/export';
import { compact, vnd } from '../utils/format';

// Kênh người bán (dữ liệu mẫu). Mỗi lúc quản lý một shop: shop người dùng đăng ký, hoặc một shop mẫu để thử.

type Tab = 'orders' | 'products' | 'promos' | 'chat' | 'feedback' | 'stats';
type Filter = OrderStatus | 'return';

export default function SellerScreen() {
  const { state, dispatch, catalog } = useStore();
  const [tab, setTab] = useState<Tab>('orders');
  const [filter, setFilter] = useState<Filter>('pending');
  const [printError, setPrintError] = useState('');
  const shop = state.sellerShopId ? catalog.getShop(state.sellerShopId) : undefined;

  if (!shop) {
    return (
      <Empty
        icon="storefront-outline"
        title="Bạn chưa có shop"
        subtitle="Đăng ký mở shop miễn phí, hoặc thử quản lý một shop mẫu."
        action={{ title: 'Mở shop / chọn shop', onPress: () => router.push('/seller-register') }}
      />
    );
  }
  const shopId = shop.id;
  const print = (list: Order[]) => {
    setPrintError('');
    printPackingSlips(list, shop).catch((e: Error) => setPrintError(e.message));
  };
  const orders = state.orders.filter((o) => o.shopId === shopId);
  const revenue = orders.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.total, 0);
  const myProducts = catalog.all.filter((p) => p.shopId === shopId);
  const returns = orders.filter((o) => o.returnRequest?.status === 'requested');
  const list = filter === 'return' ? orders.filter((o) => o.returnRequest) : orders.filter((o) => o.status === filter);
  const chatUnread = unreadIn(state, shopId, 'shop');
  const messages = state.chats[shopId] ?? [];
  const lowStock = myProducts.filter((p) => !p.hidden && totalStock(p) < 10).length;
  const openQuestions = myProducts.reduce((s, p) => s + (state.questions[p.id] ?? []).filter((q) => !q.answer).length, 0);

  const next: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
    pending: { to: 'packing', label: 'Xác nhận đơn' },
    packing: { to: 'shipping', label: 'Giao cho vận chuyển' },
  };

  const TABS: [Tab, string, number][] = [
    ['orders', 'Đơn hàng', orders.filter((o) => o.status === 'pending').length + returns.length],
    ['products', 'Sản phẩm', 0],
    ['promos', 'Khuyến mãi', 0],
    ['chat', 'Tin nhắn', chatUnread],
    ['feedback', 'Đánh giá & Hỏi đáp', openQuestions],
    ['stats', 'Thống kê', 0],
  ];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
      <View style={styles.shopHead}>
        <Image source={shop.logo} style={styles.shopLogo} />
        <View style={{ flex: 1 }}>
          <Text style={styles.shopName}>{shop.name}</Text>
          <Text style={styles.pMeta}>
            {shop.location}
            {shop.ownerId ? ' · Shop của bạn' : ' · Shop mẫu (demo)'}
          </Text>
        </View>
        <Pressable onPress={() => router.push('/seller-decor')} hitSlop={8} style={styles.headBtn} accessibilityLabel="Trang trí shop">
          <Ionicons name="color-palette-outline" size={17} color={colors.green700} />
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/shop/[id]', params: { id: shopId } })} hitSlop={8} style={styles.headBtn}>
          <Text style={styles.headBtnText}>Xem shop</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/seller-register')} hitSlop={8} style={styles.headBtn}>
          <Text style={styles.headBtnText}>Đổi</Text>
        </Pressable>
      </View>

      <View style={styles.stats}>
        <Stat label="Chờ xác nhận" value={String(orders.filter((o) => o.status === 'pending').length)} />
        <Stat label="Chờ lấy hàng" value={String(orders.filter((o) => o.status === 'packing').length)} />
        <Stat label="Trả hàng" value={String(returns.length)} />
        <Stat label="Doanh thu" value={vnd(revenue)} />
      </View>
      {shop.status && shop.status !== 'active' ? (
        <View style={[styles.warn, shop.status !== 'pending' && { backgroundColor: colors.red50 }]}>
          <Ionicons
            name={shop.status === 'pending' ? 'time-outline' : 'alert-circle-outline'}
            size={16}
            color={shop.status === 'pending' ? colors.honey : colors.red}
          />
          <Text style={styles.warnText}>
            {shop.status === 'pending'
              ? 'Shop đang chờ VHFresh duyệt. Bạn vẫn có thể thêm sản phẩm; người mua sẽ thấy shop sau khi được duyệt.'
              : shop.status === 'rejected'
                ? 'Hồ sơ shop bị từ chối. Liên hệ hotline 0936 658 231 để được hướng dẫn.'
                : 'Shop đang bị tạm khóa do vi phạm. Sản phẩm không hiển thị với người mua.'}
          </Text>
        </View>
      ) : null}
      {lowStock > 0 ? (
        <Pressable style={styles.warn} onPress={() => setTab('products')}>
          <Ionicons name="warning-outline" size={16} color={colors.honey} />
          <Text style={styles.warnText}>{lowStock} sản phẩm sắp hết hàng (dưới 10). Bấm để xem.</Text>
        </Pressable>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
        {TABS.map(([k, label, badge]) => (
          <Pressable key={k} style={[styles.tab, tab === k && styles.tabOn]} onPress={() => setTab(k)}>
            <View>
              <Text style={[styles.tabText, tab === k && { color: colors.green700, fontFamily: fonts.semibold }]}>{label}</Text>
              {badge > 0 ? <Badge count={badge} style={{ top: -8, right: -14 }} /> : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>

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
          {(filter === 'packing' || filter === 'shipping') && list.length > 1 ? (
            <Pressable style={styles.printAll} onPress={() => print(list)}>
              <Ionicons name="print-outline" size={16} color={colors.green700} />
              <Text style={styles.printAllText}>In phiếu giao hàng cho {list.length} đơn</Text>
            </Pressable>
          ) : null}
          {printError ? <Text style={styles.printError}>{printError}</Text> : null}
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
                        <>
                          <SmallBtn
                            title="Hủy đơn"
                            onPress={() => router.push({ pathname: '/cancel/[orderId]', params: { orderId: o.id, as: 'seller' } })}
                          />
                          {o.status === 'packing' ? <SmallBtn title="In phiếu" onPress={() => print([o])} /> : null}
                          <SmallBtn primary title={n.label} onPress={() => dispatch({ type: 'orders/status', id: o.id, status: n.to })} />
                        </>
                      ) : o.status === 'shipping' ? (
                        <SmallBtn title="In phiếu" onPress={() => print([o])} />
                      ) : undefined
                    }
                  />
                  {o.invoice ? (
                    <View style={styles.returnBox}>
                      <Text style={styles.returnTitle}>Khách yêu cầu xuất hóa đơn VAT</Text>
                      <Text style={styles.returnText}>
                        {o.invoice.company} · MST {o.invoice.taxCode}
                      </Text>
                      <Text style={styles.returnText}>
                        {o.invoice.address} · {o.invoice.email}
                      </Text>
                    </View>
                  ) : null}
                  {o.cancel ? (
                    <View style={styles.returnBox}>
                      <Text style={styles.returnText}>
                        {o.cancel.by === 'seller' ? 'Shop hủy' : 'Người mua hủy'} · Lý do: {o.cancel.reason}
                      </Text>
                    </View>
                  ) : null}
                  {rr ? (
                    <View style={styles.returnBox}>
                      <Text style={styles.returnTitle}>
                        Yêu cầu trả hàng · {rr.status === 'requested' ? 'Chờ xử lý' : rr.status === 'approved' ? 'Đã đồng ý' : 'Đã từ chối'}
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
        <View style={{ backgroundColor: colors.surface, marginTop: 10 }}>
          <View style={{ padding: 12 }}>
            <Button title="Thêm sản phẩm mới" icon="add-circle-outline" onPress={() => router.push({ pathname: '/seller-product', params: { shopId } })} />
          </View>
          {myProducts.length === 0 ? <Text style={[styles.pMeta, { padding: 12 }]}>Shop chưa có sản phẩm nào.</Text> : null}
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
                    {p.video ? ' · Có video' : ''}
                  </Text>
                  <Text style={[styles.pMeta, stock === 0 ? { color: colors.red } : stock < 10 ? { color: colors.honey } : null]}>
                    Kho: {stock} {stock === 0 ? '· Hết hàng' : stock < 10 ? '· Sắp hết' : ''}
                    {p.hidden ? ' · Đang ẩn' : ''}
                  </Text>
                  {p.banned || p.review === 'pending' || p.review === 'rejected' ? (
                    <Text style={[styles.pMeta, { color: p.review === 'pending' ? colors.honey : colors.red }]}>
                      {p.banned ? 'Bị sàn gỡ do vi phạm' : p.review === 'pending' ? 'Chờ sàn duyệt' : 'Bị từ chối · sửa và lưu để gửi lại'}
                    </Text>
                  ) : null}
                </View>
                <Pressable onPress={() => dispatch({ type: 'product/toggleHidden', productId: p.id })} hitSlop={8} style={styles.hideBtn}>
                  <Ionicons name={p.hidden ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.green700} />
                </Pressable>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {tab === 'promos' ? (
        <>
          <PromosPanel shopId={shopId} />
          <FlashPanel shopId={shopId} />
        </>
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

      {tab === 'feedback' ? <FeedbackPanel products={myProducts} /> : null}
      {tab === 'stats' ? <StatsPanel orders={orders} shopName={shop.name} /> : null}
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

const styles = themed(() =>
  StyleSheet.create({
  printAll: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 10, marginBottom: 8, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.green700, borderStyle: 'dashed', justifyContent: 'center', backgroundColor: colors.surface },
  printAllText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.green700 },
  printError: { marginHorizontal: 10, marginBottom: 8, fontFamily: fonts.regular, fontSize: 12, color: colors.red },
  shopHead: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, padding: 12, borderBottomWidth: 1, borderColor: colors.line },
  shopLogo: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cream2 },
  shopName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  headBtn: { borderWidth: 1, borderColor: colors.green700, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  headBtnText: { fontFamily: fonts.medium, fontSize: 12, color: colors.green700 },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statValue: { fontFamily: fonts.bold, fontSize: 16, color: colors.green800 },
  statLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.ink3, marginTop: 2, textAlign: 'center' },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.honey50, paddingHorizontal: 12, paddingVertical: 8 },
  warnText: { fontFamily: fonts.regular, fontSize: 12, color: colors.honey, flex: 1 },
  tabs: { backgroundColor: colors.surface, marginTop: 10, borderBottomWidth: 1, borderColor: colors.line, flexGrow: 0 },
  tab: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: colors.green700 },
  tabText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  filter: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface },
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
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, padding: 14, marginTop: 10 },
  chatAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fill500, alignItems: 'center', justifyContent: 'center' },
}),
);
