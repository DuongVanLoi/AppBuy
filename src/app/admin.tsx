import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { isRemote } from '../backend/client';
import { Badge, Button, Empty } from '../components/ui';
import { minPrice } from '../data/catalog';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { formatDate, vnd } from '../utils/format';

type Tab = 'overview' | 'shops' | 'products' | 'reports';
const COMMISSION = 0.05; // phí sàn giả định 5% doanh số đơn đã giao

export default function AdminScreen() {
  const { state, dispatch, catalog } = useStore();
  const [tab, setTab] = useState<Tab>('overview');

  // Máy chủ cũng tự kiểm tra quyền ở từng thao tác; chỗ này chỉ để không hiện trang trống
  if (isRemote && !state.user?.isAdmin) return <Empty icon="lock-closed-outline" title="Chỉ quản trị viên mới vào được trang này" />;
  const orders = isRemote ? state.adminOrders : state.orders;

  const pendingShops = state.customShops.filter((s) => s.status === 'pending');
  const pendingProducts = catalog.all.filter((p) => p.review === 'pending');
  const openReports = state.reports.filter((r) => !r.status || r.status === 'open');

  const delivered = orders.filter((o) => o.status === 'delivered');
  const gmv = delivered.reduce((s, o) => s + o.total, 0);
  const byShop = new Map<string, number>();
  for (const o of delivered) byShop.set(o.shopId, (byShop.get(o.shopId) ?? 0) + o.total);
  const topShops = [...byShop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const allShops = [...state.customShops, ...catalog.shops.filter((s) => !s.ownerId)];

  const TABS: [Tab, string, number][] = [
    ['overview', 'Tổng quan', 0],
    ['shops', 'Duyệt shop', pendingShops.length],
    ['products', 'Duyệt sản phẩm', pendingProducts.length],
    ['reports', 'Báo cáo vi phạm', openReports.length],
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {isRemote ? null : (
      <View style={styles.demo}>
        <Ionicons name="information-circle-outline" size={15} color={colors.honey} />
        <Text style={styles.demoText}>Bản demo: ai cũng mở được. Khi có backend, chỉ tài khoản quản trị mới vào được trang này.</Text>
      </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs} contentContainerStyle={{ paddingHorizontal: 6 }}>
        {TABS.map(([k, label, n]) => (
          <Pressable key={k} style={[styles.tab, tab === k && styles.tabOn]} onPress={() => setTab(k)}>
            <View>
              <Text style={[styles.tabText, tab === k && { color: colors.green700, fontFamily: fonts.semibold }]}>{label}</Text>
              {n ? <Badge count={n} /> : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {tab === 'overview' ? (
          <>
            <View style={styles.tiles}>
              <Tile label="GMV (đơn đã giao)" value={vnd(gmv)} />
              <Tile label="Phí sàn ước tính (5%)" value={vnd(Math.round(gmv * COMMISSION))} />
              <Tile label="Tổng đơn" value={String(orders.length)} />
              <Tile label="Shop đang hoạt động" value={String(catalog.shops.length)} />
              <Tile label="Sản phẩm đang bán" value={String(catalog.products.length)} />
              <Tile label="Việc cần xử lý" value={String(pendingShops.length + pendingProducts.length + openReports.length)} warn />
            </View>
            <View style={styles.block}>
              <Text style={styles.title}>Shop có doanh số cao nhất</Text>
              {topShops.length === 0 ? <Text style={styles.muted}>Chưa có đơn nào được giao.</Text> : null}
              {topShops.map(([id, total], i) => (
                <View key={id} style={styles.line}>
                  <Text style={styles.rank}>{i + 1}</Text>
                  <Text style={styles.lineText} numberOfLines={1}>
                    {catalog.getShop(id)?.name ?? id}
                  </Text>
                  <Text style={styles.lineValue}>{vnd(total)}</Text>
                </View>
              ))}
            </View>
            {isRemote ? <WalletAdjust /> : null}
            <View style={styles.block}>
              <Text style={styles.title}>Tất cả shop</Text>
              {allShops.map((s) => {
                const st = s.status ?? 'active';
                return (
                  <View key={s.id} style={styles.line}>
                    <Image source={s.logo} style={styles.logo} contentFit="contain" />
                    <Text style={styles.lineText} numberOfLines={1}>
                      {s.name}
                    </Text>
                    <StatusPill status={st} />
                    {s.ownerId && st === 'active' ? (
                      <Pressable onPress={() => dispatch({ type: 'admin/shopStatus', id: s.id, status: 'suspended' })} hitSlop={6}>
                        <Text style={styles.danger}>Khóa</Text>
                      </Pressable>
                    ) : null}
                    {s.ownerId && st === 'suspended' ? (
                      <Pressable onPress={() => dispatch({ type: 'admin/shopStatus', id: s.id, status: 'active' })} hitSlop={6}>
                        <Text style={styles.link}>Mở khóa</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {tab === 'shops' ? (
          pendingShops.length === 0 ? (
            <Nothing text="Không có hồ sơ mở shop nào chờ duyệt." />
          ) : (
            pendingShops.map((s) => (
              <View key={s.id} style={styles.block}>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Image source={s.logo} style={styles.bigLogo} contentFit="contain" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{s.name}</Text>
                    <Text style={styles.muted}>
                      Kho: {s.location} · Gửi lúc {s.createdAt ? formatDate(s.createdAt) : '—'}
                    </Text>
                  </View>
                </View>
                {s.description ? <Text style={styles.body}>{s.description}</Text> : null}
                <Actions
                  onReject={() => dispatch({ type: 'admin/shopStatus', id: s.id, status: 'rejected' })}
                  onApprove={() => dispatch({ type: 'admin/shopStatus', id: s.id, status: 'active' })}
                />
              </View>
            ))
          )
        ) : null}

        {tab === 'products' ? (
          pendingProducts.length === 0 ? (
            <Nothing text="Không có sản phẩm nào chờ duyệt." />
          ) : (
            pendingProducts.map((p) => (
              <View key={p.id} style={styles.block}>
                <Pressable style={{ flexDirection: 'row', gap: 10 }} onPress={() => router.push({ pathname: '/product/[id]', params: { id: p.id } })}>
                  <Image source={p.images[0]} style={styles.bigLogo} contentFit="cover" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={2}>
                      {p.name}
                    </Text>
                    <Text style={styles.muted}>
                      {catalog.getShop(p.shopId)?.name} · {vnd(minPrice(p))} · {p.variants.length} phân loại · {p.images.length} ảnh
                    </Text>
                  </View>
                </Pressable>
                <Text style={styles.body} numberOfLines={3}>
                  {p.description}
                </Text>
                <Actions
                  onReject={() => dispatch({ type: 'admin/productReview', id: p.id, review: 'rejected' })}
                  onApprove={() => dispatch({ type: 'admin/productReview', id: p.id, review: 'approved' })}
                />
              </View>
            ))
          )
        ) : null}

        {tab === 'reports' ? (
          state.reports.length === 0 ? (
            <Nothing text="Chưa có báo cáo vi phạm nào." />
          ) : (
            state.reports.map((r) => {
              const product = r.target === 'product' ? catalog.getProduct(r.targetId) : undefined;
              const shop = catalog.getShop(r.target === 'shop' ? r.targetId : (product?.shopId ?? ''));
              const open = !r.status || r.status === 'open';
              return (
                <View key={r.id} style={[styles.block, !open && { opacity: 0.6 }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={styles.title} numberOfLines={1}>
                      {r.target === 'product' ? `Sản phẩm: ${product?.name ?? r.targetId}` : `Shop: ${shop?.name ?? r.targetId}`}
                    </Text>
                    <Text style={styles.muted}>{formatDate(r.at)}</Text>
                  </View>
                  <Text style={styles.body}>
                    Lý do: <Text style={{ fontFamily: fonts.semibold }}>{r.reason}</Text>
                    {r.note ? `\nGhi chú: ${r.note}` : ''}
                  </Text>
                  {open ? (
                    <View style={styles.reportActions}>
                      <ActionBtn text="Bỏ qua" onPress={() => dispatch({ type: 'admin/report', id: r.id, action: 'dismiss' })} />
                      {r.target === 'product' ? (
                        <ActionBtn text="Gỡ sản phẩm" danger onPress={() => dispatch({ type: 'admin/report', id: r.id, action: 'removeProduct' })} />
                      ) : null}
                      <ActionBtn text="Khóa shop" danger onPress={() => dispatch({ type: 'admin/report', id: r.id, action: 'suspendShop' })} />
                    </View>
                  ) : (
                    <Text style={styles.muted}>{r.status === 'dismissed' ? 'Đã bỏ qua' : 'Đã xử lý vi phạm'}</Text>
                  )}
                </View>
              );
            })
          )
        ) : null}
      </ScrollView>
    </View>
  );
}

function Tile({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.tileValue, warn && value !== '0' && { color: colors.red }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    active: ['Hoạt động', colors.green700],
    pending: ['Chờ duyệt', colors.honey],
    rejected: ['Từ chối', colors.ink3],
    suspended: ['Đã khóa', colors.red],
  };
  const [text, color] = map[status] ?? [status, colors.ink3];
  return <Text style={[styles.pill, { color, borderColor: color }]}>{text}</Text>;
}

function Actions({ onApprove, onReject }: { onApprove: () => void; onReject: () => void }) {
  return (
    <View style={styles.reportActions}>
      <ActionBtn text="Từ chối" danger onPress={onReject} />
      <ActionBtn text="Duyệt" primary onPress={onApprove} />
    </View>
  );
}

function ActionBtn({ text, onPress, primary, danger }: { text: string; onPress: () => void; primary?: boolean; danger?: boolean }) {
  return (
    <Pressable style={[styles.btn, primary && styles.btnPrimary, danger && { borderColor: colors.red }]} onPress={onPress}>
      <Text style={[styles.btnText, primary && { color: colors.white }, danger && { color: colors.red }]}>{text}</Text>
    </Pressable>
  );
}

/** Cộng/trừ số dư ví của khách, dùng khi đã nhận hoặc đã chuyển tiền thật bên ngoài app. */
function WalletAdjust() {
  const { callServer } = useStore();
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const value = /^-?\d+$/.test(amount.trim()) ? Number(amount) : 0;
  const save = () => {
    setBusy(true);
    setMessage('');
    callServer('admin_adjust_wallet', { p_phone: phone.trim(), p_amount: value, p_reason: reason.trim() })
      .then(() => {
        setMessage(`Đã ${value > 0 ? 'cộng' : 'trừ'} ${vnd(Math.abs(value))} cho ${phone.trim()}.`);
        setAmount('');
        setReason('');
      })
      .catch((e: Error) => setMessage(e.message))
      .finally(() => setBusy(false));
  };
  return (
    <View style={styles.block}>
      <Text style={styles.title}>Điều chỉnh ví khách hàng</Text>
      <Text style={styles.muted}>Chỉ cộng sau khi đã nhận được tiền thật. Nhập số âm để trừ khi khách rút tiền.</Text>
      <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Số điện thoại khách" placeholderTextColor={colors.ink3} style={styles.input} />
      <TextInput value={amount} onChangeText={setAmount} placeholder="Số tiền, VD 200000 hoặc -200000" placeholderTextColor={colors.ink3} style={styles.input} />
      <TextInput value={reason} onChangeText={setReason} placeholder="Lý do (khách sẽ thấy)" placeholderTextColor={colors.ink3} style={styles.input} />
      {message ? <Text style={styles.body}>{message}</Text> : null}
      <Button title="Lưu điều chỉnh" onPress={save} loading={busy} disabled={!phone.trim() || !value || !reason.trim()} />
    </View>
  );
}

function Nothing({ text }: { text: string }) {
  return (
    <View style={{ alignItems: 'center', padding: 40, gap: 8 }}>
      <Ionicons name="checkmark-done-circle-outline" size={48} color={colors.green500} />
      <Text style={styles.muted}>{text}</Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  demo: { flexDirection: 'row', gap: 6, padding: 10, backgroundColor: colors.honey50, alignItems: 'center' },
  demoText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, color: colors.ink2 },
  tabs: { flexGrow: 0, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line },
  tab: { paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: colors.green700 },
  tabText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2, paddingRight: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 10 },
  tile: { width: '48%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: 8, padding: 10, gap: 4 },
  tileValue: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  block: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, flexShrink: 1 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, height: 42, fontFamily: fonts.regular, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2, lineHeight: 19 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  rank: { width: 18, fontFamily: fonts.bold, fontSize: 14, color: colors.honey },
  lineText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  lineValue: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  logo: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  bigLogo: { width: 56, height: 56, borderRadius: 8, borderWidth: 1, borderColor: colors.line },
  pill: { fontFamily: fonts.semibold, fontSize: 11, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  link: { fontFamily: fonts.semibold, fontSize: 12, color: colors.green700 },
  danger: { fontFamily: fonts.semibold, fontSize: 12, color: colors.red },
  reportActions: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
  btn: { borderWidth: 1, borderColor: colors.line, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 8 },
  btnPrimary: { backgroundColor: colors.fill700, borderColor: colors.green700 },
  btnText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink2 },
}),
);
