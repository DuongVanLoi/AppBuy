import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Order } from '../../data/types';
import { colors, fonts, themed } from '../../theme';
import { ordersReport, shareCsv } from '../../utils/export';
import { vnd } from '../../utils/format';
import { STATUS_LABEL } from '../OrderCard';
import { Button } from '../ui';

const DAY = 24 * 3600_000;
const CHART_H = 140;

const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const shortVnd = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')}tr` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}đ`);

/** Thống kê bán hàng 7 ngày gần nhất của một shop. Doanh số không tính đơn hủy / trả hàng. */
export function StatsPanel({ orders, shopName }: { orders: Order[]; shopName: string }) {
  const [exportMsg, setExportMsg] = useState('');
  const [today] = useState(() => startOfDay(Date.now()));
  const [selected, setSelected] = useState(6);

  const days = Array.from({ length: 7 }, (_, i) => today - (6 - i) * DAY);
  const inRange = orders.filter((o) => o.createdAt >= days[0]);
  const valid = inRange.filter((o) => o.status !== 'cancelled' && o.status !== 'returned');
  const buckets = days.map((d) => {
    const list = valid.filter((o) => o.createdAt >= d && o.createdAt < d + DAY);
    return { day: d, revenue: list.reduce((s, o) => s + o.total, 0), count: list.length };
  });
  const max = Math.max(...buckets.map((b) => b.revenue), 1);
  const revenue = valid.reduce((s, o) => s + o.total, 0);
  const cancelRate = inRange.length ? Math.round((inRange.filter((o) => o.status === 'cancelled').length / inRange.length) * 100) : 0;

  const top = new Map<string, { name: string; image: string; qty: number; revenue: number }>();
  for (const o of valid)
    for (const i of o.items) {
      const cur = top.get(i.productId) ?? { name: i.name, image: i.image, qty: 0, revenue: 0 };
      top.set(i.productId, { ...cur, qty: cur.qty + i.qty, revenue: cur.revenue + i.qty * i.price });
    }
  const topList = [...top.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);

  const exportOrders = (list: Order[], suffix: string) => {
    if (list.length === 0) return setExportMsg('Không có đơn nào để xuất.');
    const { header, rows } = ordersReport(list, (o) => STATUS_LABEL[o.status]);
    const slug = shopName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-');
    shareCsv(`bao-cao-${slug}-${suffix}.csv`, header, rows)
      .then(() => setExportMsg(`Đã xuất ${list.length} đơn.`))
      .catch((e: Error) => setExportMsg(e.message));
  };

  const sel = buckets[selected];
  const label = (t: number) => {
    const d = new Date(t);
    return t === today ? 'Hôm nay' : `${d.getDate()}/${d.getMonth() + 1}`;
  };

  return (
    <View>
      <View style={styles.tiles}>
        <Tile label="Doanh số 7 ngày" value={vnd(revenue)} />
        <Tile label="Đơn hàng" value={String(valid.length)} />
        <Tile label="Giá trị TB / đơn" value={valid.length ? vnd(revenue / valid.length) : '–'} />
        <Tile label="Tỉ lệ hủy" value={`${cancelRate}%`} />
      </View>

      <View style={styles.block}>
        <Text style={styles.title}>Doanh số theo ngày</Text>
        <Text style={styles.readout}>
          {label(sel.day)}: <Text style={styles.readoutValue}>{vnd(sel.revenue)}</Text> · {sel.count} đơn
        </Text>
        <View style={styles.chart}>
          <Text style={styles.axisMax}>{shortVnd(max === 1 ? 0 : max)}</Text>
          <View style={styles.bars}>
            {buckets.map((b, i) => (
              <Pressable
                key={b.day}
                style={styles.slot}
                onPress={() => setSelected(i)}
                accessibilityLabel={`${label(b.day)}: ${vnd(b.revenue)}, ${b.count} đơn`}
              >
                <View
                  style={[
                    styles.bar,
                    { height: b.revenue ? Math.max(4, (b.revenue / max) * CHART_H) : 0 },
                    i === selected ? styles.barOn : null,
                  ]}
                />
              </Pressable>
            ))}
          </View>
          <View style={styles.baseline} />
          <View style={styles.labels}>
            {buckets.map((b, i) => (
              <Text key={b.day} style={[styles.dayLabel, i === selected && { color: colors.ink, fontFamily: fonts.semibold }]}>
                {label(b.day)}
              </Text>
            ))}
          </View>
        </View>
        <Text style={styles.muted}>Bấm vào cột để xem chi tiết. Không tính đơn đã hủy hoặc trả hàng.</Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.title}>Sản phẩm bán chạy (7 ngày)</Text>
        {topList.length === 0 ? <Text style={styles.muted}>Chưa có đơn hàng trong 7 ngày qua.</Text> : null}
        {topList.map((t, i) => (
          <View key={t.name} style={styles.topRow}>
            <Text style={styles.rank}>{i + 1}</Text>
            <Image source={t.image} style={styles.topImg} />
            <Text style={styles.topName} numberOfLines={1}>
              {t.name}
            </Text>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.topQty}>{t.qty} sp</Text>
              <Text style={styles.muted}>{vnd(t.revenue)}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.block}>
        <Text style={styles.title}>Xuất báo cáo</Text>
        <Text style={styles.muted}>File CSV mở được bằng Excel / Google Sheets, mỗi dòng là một sản phẩm trong đơn.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="7 ngày qua" variant="outline" icon="download-outline" onPress={() => exportOrders(inRange, '7-ngay')} style={{ flex: 1 }} />
          <Button title="Tất cả đơn" variant="outline" icon="download-outline" onPress={() => exportOrders(orders, 'tat-ca')} style={{ flex: 1 }} />
        </View>
        {exportMsg ? <Text style={styles.muted}>{exportMsg}</Text> : null}
      </View>
    </View>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.surface, marginTop: 10, paddingVertical: 6 },
  tile: { width: '50%', padding: 10 },
  tileValue: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  tileLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3, marginTop: 2 },
  block: { backgroundColor: colors.surface, marginTop: 10, padding: 12, gap: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.green800 },
  readout: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  readoutValue: { fontFamily: fonts.bold, color: colors.ink },
  chart: { marginTop: 4 },
  axisMax: { fontFamily: fonts.regular, fontSize: 10, color: colors.ink3, marginBottom: 2 },
  bars: { height: CHART_H, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  slot: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '62%', backgroundColor: colors.green100, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barOn: { backgroundColor: colors.fill700 },
  baseline: { height: 1, backgroundColor: colors.line },
  labels: { flexDirection: 'row', gap: 2, marginTop: 4 },
  dayLabel: { flex: 1, textAlign: 'center', fontFamily: fonts.regular, fontSize: 10, color: colors.ink3 },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  rank: { width: 16, fontFamily: fonts.bold, fontSize: 14, color: colors.honey, textAlign: 'center' },
  topImg: { width: 36, height: 36, borderRadius: 6 },
  topName: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  topQty: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
}),
);
