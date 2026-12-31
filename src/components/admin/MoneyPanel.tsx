import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { isRemote } from '../../backend/client';
import type { PayoutRequest, PendingPayment } from '../../data/types';
import { useStore } from '../../store/AppStore';
import { colors, fonts, themed } from '../../theme';
import { allPayouts, pendingPayments } from '../../utils/finance';
import { formatDate, vnd } from '../../utils/format';
import { confirm } from '../OrderActions';
import { PAYOUT_STATUS } from '../PayoutBox';
import { Button } from '../ui';

/** Tiền ra vào của sàn. App chỉ ghi sổ: việc chuyển tiền thật do quản trị viên làm trong app ngân hàng. */
export function MoneyPanel() {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const payments = pendingPayments(state).filter((p) => `${p.code} ${p.name}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => Number(b.due > 0) - Number(a.due > 0) || b.at - a.at);
  const payouts = allPayouts(state);
  const open = payouts.filter((p) => p.status === 'pending');
  const done = payouts.filter((p) => p.status !== 'pending').slice(0, 20);
  return (
    <>
      <View style={styles.block}>
        <Text style={styles.title}>Chờ nhận chuyển khoản</Text>
        <Text style={styles.muted}>Mở app ngân hàng, tìm khoản tiền có đúng nội dung và số tiền rồi mới xác nhận.</Text>
        <TextInput value={q} onChangeText={setQ} autoCapitalize="characters" placeholder="Tìm theo mã, tên hoặc số điện thoại" placeholderTextColor={colors.ink3} style={styles.input} />
        {payments.length === 0 ? <Text style={styles.muted}>Không có khoản nào.</Text> : null}
        {payments.map((p) => (
          <PaymentRow key={p.code} p={p} />
        ))}
      </View>
      <View style={styles.block}>
        <Text style={styles.title}>Yêu cầu rút tiền</Text>
        <Text style={styles.muted}>Chuyển khoản cho người nhận trước, sau đó bấm “Đã chuyển”.</Text>
        {open.length === 0 ? <Text style={styles.muted}>Không có yêu cầu nào.</Text> : null}
        {open.map((p) => (
          <PayoutRow key={p.id} p={p} />
        ))}
        {done.map((p) => (
          <View key={p.id} style={[styles.item, { opacity: 0.65 }]}>
            <Text style={styles.body}>
              {p.name} · {vnd(p.amount)} · {PAYOUT_STATUS[p.status]}
            </Text>
            <Text style={styles.muted}>
              {formatDate(p.at)}
              {p.note ? ` · ${p.note}` : ''}
            </Text>
          </View>
        ))}
      </View>
      {isRemote ? <WalletAdjust /> : null}
      <ShopAdjust />
    </>
  );
}

function useSubmit() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const run = (job: Promise<unknown>, done?: () => void) => {
    setBusy(true);
    setMessage('');
    job
      .then(done)
      .catch((e: Error) => setMessage(e.message))
      .finally(() => setBusy(false));
  };
  return { message, setMessage, busy, run };
}

function PaymentRow({ p }: { p: PendingPayment }) {
  const { submit } = useStore();
  const [amount, setAmount] = useState(String(p.due));
  const { message, setMessage, busy, run } = useSubmit();
  const value = Number(amount.replace(/\D/g, ''));
  const save = () => {
    if (value < p.due) return setMessage(`Khách chuyển thiếu ${vnd(p.due - value)}. Hãy liên hệ khách chuyển thêm rồi xác nhận tổng số tiền.`);
    confirm('Xác nhận đã nhận tiền', `${p.code}: ${vnd(value)}`, () => run(submit({ type: 'payment/confirm', code: p.code, amount: value })));
  };
  return (
    <View style={styles.item}>
      <View style={styles.between}>
        <Text style={styles.code} selectable>
          {p.code}
        </Text>
        <Text style={styles.amount}>{p.due ? vnd(p.due) : 'Đơn đã hủy'}</Text>
      </View>
      <Text style={styles.muted}>
        {p.name} · {formatDate(p.at)}
      </Text>
      {p.due === 0 ? <Text style={styles.muted}>Nếu khách vẫn chuyển tiền, nhập số đã nhận: tiền sẽ vào ví của khách.</Text> : null}
      <View style={styles.actions}>
        <TextInput value={amount} onChangeText={setAmount} keyboardType="number-pad" accessibilityLabel="Số tiền đã nhận" style={[styles.input, { flex: 1 }]} />
        <Button title="Đã nhận tiền" onPress={save} loading={busy} disabled={!value} style={styles.btn} />
      </View>
      {message ? <Text style={styles.error}>{message}</Text> : null}
    </View>
  );
}

function PayoutRow({ p }: { p: PayoutRequest }) {
  const { submit } = useStore();
  const [note, setNote] = useState('');
  const { message, setMessage, busy, run } = useSubmit();
  const resolve = (paid: boolean) => {
    if (!paid && !note.trim()) return setMessage('Hãy ghi lý do từ chối để người nhận biết.');
    confirm(paid ? 'Bạn đã chuyển tiền thật chưa?' : 'Từ chối yêu cầu rút tiền', `${p.name}: ${vnd(p.amount)}`, () =>
      run(submit({ type: 'payout/resolve', id: p.id, paid, note: note.trim() || undefined })),
    );
  };
  return (
    <View style={styles.item}>
      <View style={styles.between}>
        <Text style={styles.code}>{p.name}</Text>
        <Text style={styles.amount}>{vnd(p.amount)}</Text>
      </View>
      <Text style={styles.body} selectable>
        {p.bank.name} · {p.bank.account} · {p.bank.holder}
      </Text>
      <Text style={styles.muted}>
        {p.shopId ? 'Rút từ số dư shop' : 'Rút từ ví'} · {formatDate(p.at)}
      </Text>
      <TextInput value={note} onChangeText={setNote} placeholder="Ghi chú (bắt buộc khi từ chối)" placeholderTextColor={colors.ink3} style={styles.input} />
      <View style={styles.actions}>
        <Pressable onPress={() => resolve(false)} disabled={busy} style={styles.reject}>
          <Text style={styles.rejectText}>Từ chối</Text>
        </Pressable>
        <Button title="Đã chuyển" onPress={() => resolve(true)} loading={busy} style={styles.btn} />
      </View>
      {message ? <Text style={styles.error}>{message}</Text> : null}
    </View>
  );
}

const parse = (s: string) => (/^-?\d+$/.test(s.trim()) ? Number(s) : 0);

/** Cộng/trừ số dư ví của khách, dùng khi đã nhận hoặc đã chuyển tiền thật bên ngoài app. */
function WalletAdjust() {
  const { callServer } = useStore();
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const { message, setMessage, busy, run } = useSubmit();
  const value = parse(amount);
  const save = () =>
    run(callServer('admin_adjust_wallet', { p_phone: phone.trim(), p_amount: value, p_reason: reason.trim() }), () => {
      setMessage(`Đã ${value > 0 ? 'cộng' : 'trừ'} ${vnd(Math.abs(value))} cho ${phone.trim()}.`);
      setAmount('');
      setReason('');
    });
  return (
    <View style={styles.block}>
      <Text style={styles.title}>Điều chỉnh ví khách hàng</Text>
      <Text style={styles.muted}>Chỉ cộng sau khi đã nhận được tiền thật. Nhập số âm để trừ.</Text>
      <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Số điện thoại khách" placeholderTextColor={colors.ink3} style={styles.input} />
      <TextInput value={amount} onChangeText={setAmount} placeholder="Số tiền, VD 200000 hoặc -200000" placeholderTextColor={colors.ink3} style={styles.input} />
      <TextInput value={reason} onChangeText={setReason} placeholder="Lý do (khách sẽ thấy)" placeholderTextColor={colors.ink3} style={styles.input} />
      {message ? <Text style={styles.body}>{message}</Text> : null}
      <Button title="Lưu điều chỉnh" onPress={save} loading={busy} disabled={!phone.trim() || !value || !reason.trim()} />
    </View>
  );
}

/** Ghi nhận shop nộp phí COD, hoặc điều chỉnh số dư shop vì lý do khác. */
function ShopAdjust() {
  const { state, submit } = useStore();
  const shops = state.customShops.filter((s) => s.status !== 'pending' && s.status !== 'rejected');
  const [shopId, setShopId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const { message, setMessage, busy, run } = useSubmit();
  const value = parse(amount);
  if (!shops.length) return null;
  return (
    <View style={styles.block}>
      <Text style={styles.title}>Điều chỉnh số dư shop đối tác</Text>
      <Text style={styles.muted}>Dùng khi shop nộp phí sàn của đơn COD (nhập số dương), hoặc cần trừ (số âm).</Text>
      <View style={styles.chips}>
        {shops.map((s) => (
          <Pressable key={s.id} style={[styles.chip, shopId === s.id && styles.chipOn]} onPress={() => setShopId(s.id)}>
            <Text style={[styles.body, shopId === s.id && { color: colors.green700 }]}>{s.name}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={amount} onChangeText={setAmount} placeholder="Số tiền, VD 200000 hoặc -200000" placeholderTextColor={colors.ink3} style={styles.input} />
      <TextInput value={reason} onChangeText={setReason} placeholder="Lý do (shop sẽ thấy)" placeholderTextColor={colors.ink3} style={styles.input} />
      {message ? <Text style={styles.body}>{message}</Text> : null}
      <Button
        title="Lưu điều chỉnh"
        loading={busy}
        disabled={!shopId || !value || !reason.trim()}
        onPress={() =>
          run(submit({ type: 'shopBalance/adjust', shopId, amount: value, reason: reason.trim() }), () => {
            setMessage('Đã lưu.');
            setAmount('');
            setReason('');
          })
        }
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  block: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  body: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, height: 42, fontFamily: fonts.regular, color: colors.ink },
  item: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 10, gap: 6 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  code: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, flexShrink: 1 },
  amount: { fontFamily: fonts.bold, fontSize: 14, color: colors.honey },
  actions: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'flex-end' },
  btn: { height: 42, paddingHorizontal: 16 },
  reject: { height: 42, justifyContent: 'center', borderWidth: 1, borderColor: colors.red, borderRadius: 8, paddingHorizontal: 16 },
  rejectText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.red },
  error: { fontFamily: fonts.regular, fontSize: 13, color: colors.red },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { borderColor: colors.green700, backgroundColor: colors.green50 },
}),
);
