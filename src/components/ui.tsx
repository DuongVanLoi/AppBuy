import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';

import { colors, fonts, radius, themed } from '../theme';
import { vnd } from '../utils/format';
import { currentSlotEnd } from '../utils/flash';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
  icon,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'outline' | 'honey' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  icon?: IconName;
}) {
  const v = btnVariants[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.btn, v.box, (disabled || loading) && { opacity: 0.5 }, pressed && { opacity: 0.85 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={v.text.color} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={v.text.color as string} style={{ marginRight: 6 }} />}
          <Text style={[styles.btnText, v.text]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const btnVariants = themed((): Record<string, { box: ViewStyle; text: TextStyle }> => ({
  primary: { box: { backgroundColor: colors.fill700 }, text: { color: colors.white } },
  honey: { box: { backgroundColor: colors.fillHoney }, text: { color: colors.white } },
  outline: { box: { borderWidth: 1, borderColor: colors.green700, backgroundColor: colors.surface }, text: { color: colors.green700 } },
  ghost: { box: { backgroundColor: colors.green50 }, text: { color: colors.green800 } },
}));

export function SmallLink({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.green700, marginTop: 6 }}>{title}</Text>
    </Pressable>
  );
}

export function Price({ value, original, size = 15, color = colors.honey }: { value: number; original?: number; size?: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: size, color }}>{vnd(value)}</Text>
      {original && original > value ? (
        <Text style={{ fontFamily: fonts.regular, fontSize: size * 0.75, color: colors.ink3, textDecorationLine: 'line-through' }}>
          {vnd(original)}
        </Text>
      ) : null}
    </View>
  );
}

export function Stars({ value, size = 12 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons
          key={i}
          size={size}
          color={colors.honey}
          name={value >= i ? 'star' : value >= i - 0.5 ? 'star-half' : 'star-outline'}
        />
      ))}
    </View>
  );
}

export function Tag({ text, tone = 'green' }: { text: string; tone?: 'green' | 'honey' | 'red' | 'outline' }) {
  const t = {
    green: { bg: colors.fill700, fg: colors.white, bd: colors.green700 },
    honey: { bg: colors.honey50, fg: colors.honey, bd: colors.honey },
    red: { bg: colors.fillRed, fg: colors.white, bd: colors.red },
    outline: { bg: colors.surface, fg: colors.green700, bd: colors.green600 },
  }[tone];
  return (
    <View style={{ backgroundColor: t.bg, borderColor: t.bd, borderWidth: 1, borderRadius: 3, paddingHorizontal: 4, paddingVertical: 1 }}>
      <Text style={{ color: t.fg, fontSize: 10, fontFamily: fonts.semibold }}>{text}</Text>
    </View>
  );
}

export function Checkbox({ checked, onPress, size = 22 }: { checked: boolean; onPress?: () => void; size?: number }) {
  return (
    <Pressable onPress={onPress} hitSlop={10}>
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={size} color={checked ? colors.green700 : colors.ink3} />
    </Pressable>
  );
}

export function QtyStepper({ value, onChange, max = 999, min = 1 }: { value: number; onChange: (n: number) => void; max?: number; min?: number }) {
  return (
    <View style={styles.stepper}>
      <Pressable onPress={() => onChange(Math.max(min, value - 1))} style={styles.stepBtn} disabled={value <= min}>
        <Ionicons name="remove" size={16} color={value <= min ? colors.line : colors.ink} />
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable onPress={() => onChange(Math.min(max, value + 1))} style={styles.stepBtn} disabled={value >= max}>
        <Ionicons name="add" size={16} color={value >= max ? colors.line : colors.ink} />
      </Pressable>
    </View>
  );
}

export function Countdown({ endsAt, compact }: { endsAt: number; compact?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, endsAt - now);
  const h = Math.floor(left / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  const box = (n: number) => (
    <View style={[styles.cdBox, compact && { paddingHorizontal: 3 }]}>
      <Text style={styles.cdText}>{String(n).padStart(2, '0')}</Text>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      {box(h)}
      <Text style={{ color: colors.ink, fontFamily: fonts.bold }}>:</Text>
      {box(m)}
      <Text style={{ color: colors.ink, fontFamily: fonts.bold }}>:</Text>
      {box(s)}
    </View>
  );
}

/** Flash sale kết thúc vào cuối mỗi khung 3 giờ. */
/** Lúc khung giờ Flash Sale hiện tại kết thúc. */
export function flashSaleEnd(): number {
  return currentSlotEnd(Date.now());
}

export function Empty({ icon, title, subtitle, action }: { icon: IconName; title: string; subtitle?: string; action?: { title: string; onPress: () => void } }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={44} color={colors.green600} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
      {action ? <Button title={action.title} onPress={action.onPress} style={{ marginTop: 16, paddingHorizontal: 28 }} /> : null}
    </View>
  );
}

export function Section({ title, right, children, style }: { title?: string; right?: React.ReactNode; children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[styles.section, style]}>
      {title ? (
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Row({
  icon,
  label,
  value,
  onPress,
  danger,
}: {
  icon?: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.green50 }]}>
      {icon ? <Ionicons name={icon} size={20} color={danger ? colors.red : colors.green700} style={{ marginRight: 12 }} /> : null}
      <Text style={[styles.rowLabel, danger && { color: colors.red }]}>{label}</Text>
      {value ? <Text style={styles.rowValue}>{value}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.ink3} /> : null}
    </Pressable>
  );
}

export function CartButton({ count, color = colors.green800 }: { count: number; color?: string }) {
  return (
    <Pressable onPress={() => router.push('/cart')} hitSlop={8} style={{ padding: 4 }}>
      <Ionicons name="cart-outline" size={26} color={color} />
      {count > 0 ? <Badge count={count} /> : null}
    </Pressable>
  );
}

export function Badge({ count, style }: { count: number; style?: ViewStyle }) {
  return (
    <View style={[styles.badge, style]}>
      <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  btn: {
    height: 46,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    paddingHorizontal: 16,
  },
  btnText: { fontFamily: fonts.semibold, fontSize: 15 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 6, backgroundColor: colors.surface },
  stepBtn: { width: 30, height: 28, alignItems: 'center', justifyContent: 'center' },
  stepValue: {
    minWidth: 34,
    textAlign: 'center',
    fontFamily: fonts.medium,
    color: colors.ink,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.line,
    lineHeight: 28,
  },
  cdBox: { backgroundColor: colors.fillInk, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  cdText: { color: colors.white, fontFamily: fonts.bold, fontSize: 12 },
  empty: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 32 },
  emptyIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.green50, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink, textAlign: 'center' },
  emptySub: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3, textAlign: 'center', marginTop: 6 },
  section: { backgroundColor: colors.surface, marginTop: 10, paddingVertical: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, marginBottom: 10 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.green800 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: colors.surface },
  rowLabel: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  rowValue: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3, marginRight: 6 },
  badge: {
    position: 'absolute',
    top: -2,
    right: -4,
    backgroundColor: colors.fillHoney,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  badgeText: { color: colors.white, fontSize: 10, fontFamily: fonts.bold },
}),
);
