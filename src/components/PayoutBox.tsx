import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import type { PayoutRequest } from '../data/types';
import { useStore } from '../store/AppStore';
import { colors, fonts, themed } from '../theme';
import { formatDate, vnd } from '../utils/format';
import { bankError, BankForm, EMPTY_BANK } from './BankForm';
import { Button } from './ui';

export const PAYOUT_STATUS: Record<PayoutRequest['status'], string> = { pending: 'Chờ xử lý', paid: 'Đã chuyển', rejected: 'Bị từ chối' };

/** Yêu cầu rút tiền từ ví của mình (shopId null) hoặc số dư của shop, kèm lịch sử yêu cầu. */
export function PayoutBox({ shopId, balance }: { shopId: string | null; balance: number }) {
  const { state, submit } = useStore();
  const { payoutMin } = state.settings;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [bank, setBank] = useState(state.bankAccount ?? EMPTY_BANK);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const value = Number(amount.replace(/\D/g, ''));
  const history = state.payouts.filter((p) => (p.shopId ?? null) === shopId);

  const send = () => {
    const error =
      value < payoutMin ? `Số tiền rút tối thiểu là ${vnd(payoutMin)}.` : value > balance ? 'Số dư không đủ.' : bankError(bank);
    if (error) return setMessage(error);
    setMessage('');
    setBusy(true);
    submit({ type: 'payout/request', shopId, amount: value, bank: { ...bank, holder: bank.holder.trim() } })
      .then(() => {
        setAmount('');
        setOpen(false);
        setMessage('Đã gửi yêu cầu. VHFresh sẽ chuyển khoản và báo cho bạn.');
      })
      .catch((e: Error) => setMessage(e.message))
      .finally(() => setBusy(false));
  };

  return (
    <View style={styles.block}>
      {open ? (
        <>
          <Text style={styles.title}>Rút tiền về ngân hàng</Text>
          <TextInput
            value={value ? value.toLocaleString('vi-VN') : ''}
            onChangeText={setAmount}
            keyboardType="number-pad"
            placeholder={`Số tiền (từ ${vnd(payoutMin)})`}
            placeholderTextColor={colors.ink3}
            style={styles.input}
          />
          <BankForm value={bank} onChange={setBank} />
          <Text style={styles.muted}>Kiểm tra kỹ số tài khoản. VHFresh không lấy lại được tiền đã chuyển nhầm.</Text>
        </>
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {open ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Đóng" variant="outline" onPress={() => setOpen(false)} style={{ flex: 1 }} />
          <Button title="Gửi yêu cầu" onPress={send} loading={busy} style={{ flex: 1 }} />
        </View>
      ) : (
        <Button
          title="Rút tiền về ngân hàng"
          icon="business-outline"
          variant="outline"
          disabled={balance < payoutMin}
          onPress={() => {
            setMessage('');
            setOpen(true);
          }}
        />
      )}
      {!open && balance < payoutMin ? <Text style={styles.muted}>Rút được khi số dư từ {vnd(payoutMin)}.</Text> : null}
      {history.map((p) => (
        <View key={p.id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.text}>
              {vnd(p.amount)} · {p.bank.name} ···{p.bank.account.slice(-4)}
            </Text>
            <Text style={styles.muted}>
              {formatDate(p.at)}
              {p.note ? ` · ${p.note}` : ''}
            </Text>
          </View>
          <Text style={[styles.status, { color: p.status === 'paid' ? colors.green700 : p.status === 'pending' ? colors.honey : colors.red }]}>{PAYOUT_STATUS[p.status]}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  block: { backgroundColor: colors.surface, padding: 12, marginTop: 10, gap: 10 },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, height: 42, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  message: { fontFamily: fonts.medium, fontSize: 13, color: colors.honey },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: colors.line, paddingTop: 10 },
  text: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  status: { fontFamily: fonts.semibold, fontSize: 12 },
}),
);
