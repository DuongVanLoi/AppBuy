import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { isRemote, uuid } from "../backend/client";
import { Button, Empty, Tag } from "../components/ui";
import { bestDeal, shippingMethods, unitPrice, voucherDiscount } from "../data/catalog";
import { addressLine, ZONE_LABEL, zoneFee } from "../data/regions";
import { EMPTY_INVOICE, invoiceError, InvoiceForm } from "../components/InvoiceForm";
import { PAYMENTS } from "../data/payments";
import type { Order, PaymentMethod, Voucher } from "../data/types";
import { useCartLines, useCatalog, useStore } from "../store/AppStore";
import { colors, fonts, themed } from "../theme";
import { uid, vnd } from "../utils/format";

export default function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const { state, dispatch, callServer } = useStore();
  const { getShop, vouchers, deals } = useCatalog();
  const { lines } = useCartLines();
  const selected = lines.filter((l) => l.selected);
  const address =
    state.addresses.find((a) => a.isDefault) ?? state.addresses[0];

  const [shipping, setShipping] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [payment, setPayment] = useState<PaymentMethod>("cod");
  const [platformVoucherId, setPlatformVoucherId] = useState<string | null>(
    null,
  );
  const [picker, setPicker] = useState<
    null | "voucher" | "payment" | { shipFor: string }
  >(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");
  // Bấm lại sau khi mất mạng vẫn dùng mã cũ, nên máy chủ không tạo đơn lần hai
  const [requestId] = useState(uuid);
  const [useCoins, setUseCoins] = useState(false);
  const [wantInvoice, setWantInvoice] = useState(false);
  const [invoice, setInvoice] = useState(state.invoiceInfo ?? EMPTY_INVOICE);
  const [invoiceTouched, setInvoiceTouched] = useState(false);

  const groups = useMemo(() => {
    const map: Record<string, typeof selected> = {};
    for (const l of selected) (map[l.product.shopId] ??= []).push(l);
    return Object.entries(map).map(([shopId, items]) => {
      const subtotal = items.reduce(
        (s, l) => s + unitPrice(l.product, l.variant) * l.qty,
        0,
      );
      const from = getShop(shopId)?.location ?? "";
      const to = address?.province ?? "";
      // Hỏa tốc chỉ giao nội tỉnh; chọn hỏa tốc rồi đổi sang địa chỉ khác tỉnh thì quay về giao nhanh
      const options = shippingMethods.map((m) => {
        const z = zoneFee(m.fee, from, to);
        return { ...m, fee: z.fee, zone: z.zone, available: m.id !== "express" || z.zone === "noi-tinh" };
      });
      const method =
        options.find((m) => m.id === (shipping[shopId] ?? "fast") && m.available) ?? options.find((m) => m.id === "fast")!;
      const shippingFee = subtotal >= state.settings.freeshipThreshold ? 0 : method.fee;
      // Combo mua nhiều: giảm theo % trên tiền hàng của shop
      const qty = items.reduce((s, l) => s + l.qty, 0);
      const deal = bestDeal(deals, shopId, qty);
      const dealDiscount = deal ? Math.round((subtotal * deal.percent) / 100) : 0;
      // Voucher shop: tự áp dụng mã tốt nhất trên số tiền sau combo
      const shopVoucher = vouchers
        .filter((v) => v.shopId === shopId)
        .map((v) => ({ v, d: voucherDiscount(v, subtotal - dealDiscount, shippingFee) }))
        .sort((a, b) => b.d - a.d)[0];
      const shopDiscount = shopVoucher?.d ?? 0;
      return {
        shopId,
        items,
        subtotal,
        method,
        options,
        shippingFee,
        shopVoucher: shopDiscount > 0 ? shopVoucher.v : undefined,
        shopDiscount,
        deal,
        dealDiscount,
      };
    });
  }, [selected, shipping, deals, vouchers, getShop, address, state.settings.freeshipThreshold]);

  const merchandise = groups.reduce((s, g) => s + g.subtotal, 0);
  const shippingTotal = groups.reduce((s, g) => s + g.shippingFee, 0);
  const shopDiscountTotal = groups.reduce((s, g) => s + g.shopDiscount, 0);
  const dealTotal = groups.reduce((s, g) => s + g.dealDiscount, 0);
  const platformVoucher = vouchers.find((v) => v.id === platformVoucherId);
  const platformDiscount = platformVoucher
    ? voucherDiscount(
        platformVoucher,
        merchandise - dealTotal - shopDiscountTotal,
        shippingTotal,
      )
    : 0;
  const beforeCoins = Math.max(
    0,
    merchandise + shippingTotal - dealTotal - shopDiscountTotal - platformDiscount,
  );
  // 1 xu = 1đ, dùng tối đa maxCoinPercent giá trị đơn
  const { maxCoinPercent, bank } = state.settings;
  const coinsMax = Math.min(state.coins, Math.floor((beforeCoins * maxCoinPercent) / 100));
  const coinsUsed = useCoins ? coinsMax : 0;
  const total = beforeCoins - coinsUsed;
  const outOfStock = selected.filter((l) => l.qty > l.variant.stock);
  const walletShort = payment === "wallet" && state.wallet < total;

  if (!selected.length) {
    return (
      <Empty
        icon="bag-outline"
        title="Chưa có sản phẩm nào được chọn"
        action={{
          title: "Về giỏ hàng",
          onPress: () => router.replace("/cart"),
        }}
      />
    );
  }

  const finish = (sum: number, count: number, payCode?: string) =>
    payCode
      ? router.replace({ pathname: "/pay/[code]", params: { code: payCode } })
      : router.replace({ pathname: "/order-success", params: { total: String(sum), count: String(count), payment } });

  const placeRemote = async (inv: Order["invoice"]) => {
    setError("");
    setPlacing(true);
    try {
      const done = await callServer<{ orderIds: string[]; total: number; payCode?: string }>("place_order", {
        p: {
          requestId,
          addressId: address.id,
          payment,
          useCoins,
          platformVoucherId: platformDiscount > 0 ? platformVoucherId : null,
          expectedTotal: total,
          invoice: inv ?? null,
          groups: groups.map((g) => ({
            shopId: g.shopId,
            method: g.method.id,
            note: notes[g.shopId] ?? null,
            items: g.items.map((l) => ({ productId: l.productId, variantId: l.variantId, qty: l.qty })),
          })),
        },
      });
      finish(done.total, done.orderIds.length, done.payCode);
      dispatch({ type: "cart/remove", keys: selected.map((l) => l.key) });
    } catch (e) {
      setError((e as Error).message);
      setPlacing(false);
    }
  };

  const placeOrder = () => {
    if (isRemote && !state.user) {
      router.push("/login");
      return;
    }
    if (!address) {
      router.push("/address-form");
      return;
    }
    if (outOfStock.length || walletShort) return;
    if (wantInvoice && invoiceError(invoice)) {
      setInvoiceTouched(true);
      return;
    }
    const inv = wantInvoice
      ? { company: invoice.company.trim(), taxCode: invoice.taxCode.trim(), address: invoice.address.trim(), email: invoice.email.trim() }
      : undefined;
    if (isRemote) {
      placeRemote(inv);
      return;
    }
    if (inv) dispatch({ type: "invoice/save", info: inv });
    setPlacing(true);
    const now = Date.now();
    const base = merchandise - dealTotal - shopDiscountTotal || 1;
    let coinsLeft = coinsUsed;
    const payCode = payment === "bank" && total > 0 ? uid("VHF") : undefined;
    const orders: Order[] = groups.map((g) => {
      const share = Math.round(
        (platformDiscount * (g.subtotal - g.dealDiscount - g.shopDiscount)) / base,
      );
      const discount = g.dealDiscount + g.shopDiscount + share;
      const orderCoins = Math.min(
        coinsLeft,
        Math.max(0, g.subtotal + g.shippingFee - discount),
      );
      coinsLeft -= orderCoins;
      return {
        id: uid("VH"),
        shopId: g.shopId,
        items: g.items.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          name: l.product.name,
          variantName: l.variant.name,
          image: l.product.images[0],
          price: unitPrice(l.product, l.variant),
          qty: l.qty,
        })),
        subtotal: g.subtotal,
        shippingFee: g.shippingFee,
        discount,
        dealDiscount: g.dealDiscount || undefined,
        total: Math.max(0, g.subtotal + g.shippingFee - discount - orderCoins),
        coinsUsed: orderCoins,
        status: "pending",
        payment,
        payCode,
        paidAt: payment === "cod" || payCode ? undefined : now,
        platformDiscount: share,
        shippingMethod: g.method.name,
        address,
        note: notes[g.shopId],
        invoice: inv,
        createdAt: now,
        timeline: [{ status: "pending", at: now }],
      };
    });
    dispatch({
      type: "orders/place",
      orders,
      purchasedKeys: selected.map((l) => l.key),
      coinsUsed,
    });
    finish(total, orders.length, payCode);
  };

  const platformOptions = vouchers.filter((v) => !v.shopId);
  // Chưa nối cổng thanh toán nên bản thật chỉ nhận COD, số dư ví và chuyển khoản (khi sàn đã khai báo tài khoản)
  const payments = PAYMENTS.filter((p) => (p.id === "bank" ? bank : !isRemote || p.id === "cod" || p.id === "wallet"));
  const pay = PAYMENTS.find((p) => p.id === payment)!;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }}>
        {/* Địa chỉ */}
        <Pressable
          style={styles.address}
          onPress={() =>
            router.push(address ? "/addresses?pick=1" : "/address-form")
          }
        >
          <Ionicons name="location" size={20} color={colors.honey} />
          <View style={{ flex: 1 }}>
            {address ? (
              <>
                <Text style={styles.addrName}>
                  {address.name}{" "}
                  <Text style={styles.addrPhone}>| {address.phone}</Text>
                </Text>
                <Text style={styles.addrText}>
                  {addressLine(address)}
                </Text>
              </>
            ) : (
              <Text style={[styles.addrName, { color: colors.honey }]}>
                Thêm địa chỉ nhận hàng
              </Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
        </Pressable>
        <View style={styles.stripe} />

        {/* Các shop */}
        {groups.map((g) => {
          const shop = getShop(g.shopId)!;
          return (
            <View key={g.shopId} style={styles.block}>
              <View style={styles.shopHead}>
                {shop.isMall ? <Tag text="Mall" /> : null}
                <Text style={styles.shopName}>{shop.name}</Text>
              </View>
              {g.items.map((l) => (
                <View key={l.key} style={styles.item}>
                  <Image
                    source={l.product.images[0]}
                    style={styles.img}
                    contentFit="cover"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {l.product.name}
                    </Text>
                    <Text style={styles.variant}>{l.variant.name}</Text>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        marginTop: 4,
                      }}
                    >
                      <Text style={styles.price}>
                        {vnd(unitPrice(l.product, l.variant))}
                      </Text>
                      <Text style={styles.qty}>x{l.qty}</Text>
                    </View>
                  </View>
                </View>
              ))}
              {g.deal ? (
                <View style={styles.line}>
                  <Text style={styles.lineLabel}>
                    Combo mua {g.deal.minQty} giảm {g.deal.percent}%
                  </Text>
                  <Text style={[styles.lineValue, { color: colors.honey }]}>
                    -{vnd(g.dealDiscount)}
                  </Text>
                </View>
              ) : null}
              {g.shopVoucher ? (
                <View style={styles.line}>
                  <Text style={styles.lineLabel}>Voucher của Shop</Text>
                  <Text style={[styles.lineValue, { color: colors.honey }]}>
                    -{vnd(g.shopDiscount)}
                  </Text>
                </View>
              ) : null}
              <Pressable
                style={[styles.line, styles.shipBox]}
                onPress={() => setPicker({ shipFor: g.shopId })}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.lineLabel, { color: colors.green700 }]}>
                    Phương thức vận chuyển
                  </Text>
                  <Text style={styles.shipName}>
                    {g.method.name}
                    {ZONE_LABEL[g.method.zone] ? ` · ${ZONE_LABEL[g.method.zone]}` : ""}{" "}
                    <Text style={styles.shipEta}>· {g.method.eta}</Text>
                  </Text>
                </View>
                <Text style={styles.lineValue}>
                  {g.shippingFee === 0 ? "Miễn phí" : vnd(g.shippingFee)}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.ink3}
                />
              </Pressable>
              <View style={styles.line}>
                <Text style={styles.lineLabel}>Lời nhắn</Text>
                <TextInput
                  placeholder="Lưu ý cho người bán…"
                  placeholderTextColor={colors.ink3}
                  value={notes[g.shopId] ?? ""}
                  onChangeText={(t) => setNotes({ ...notes, [g.shopId]: t })}
                  style={styles.note}
                />
              </View>
              <View style={[styles.line, { justifyContent: "flex-end" }]}>
                <Text style={styles.lineLabel}>
                  Tổng ({g.items.reduce((s, l) => s + l.qty, 0)} sản phẩm):{" "}
                </Text>
                <Text style={[styles.price, { fontSize: 15 }]}>
                  {vnd(g.subtotal + g.shippingFee - g.shopDiscount)}
                </Text>
              </View>
            </View>
          );
        })}

        {/* Voucher sàn */}
        <Pressable
          style={[styles.block, styles.line]}
          onPress={() => setPicker("voucher")}
        >
          <Ionicons name="ticket-outline" size={20} color={colors.honey} />
          <Text style={[styles.lineLabel, { flex: 1, color: colors.ink }]}>
            Voucher VHFresh
          </Text>
          <Text
            style={[
              styles.lineValue,
              platformDiscount > 0 && { color: colors.honey },
            ]}
          >
            {platformVoucher
              ? platformDiscount > 0
                ? `-${vnd(platformDiscount)}`
                : "Chưa đủ điều kiện"
              : "Chọn hoặc nhập mã"}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.ink3} />
        </Pressable>

        {/* Xu */}
        <View style={[styles.block, styles.line]}>
          <Ionicons name="logo-bitcoin" size={20} color={colors.honey} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.lineLabel, { color: colors.ink }]}>
              Dùng {state.coins.toLocaleString("vi-VN")} VHFresh Xu
            </Text>
            <Text style={[styles.lineLabel, { fontSize: 11 }]}>
              {state.coins > 0
                ? `Trừ ${vnd(coinsMax)} (tối đa ${maxCoinPercent}% đơn)`
                : "Điểm danh hằng ngày để nhận Xu"}
            </Text>
          </View>
          <Switch
            value={useCoins}
            disabled={state.coins === 0}
            onValueChange={setUseCoins}
            trackColor={{ true: colors.honey, false: colors.line }}
            thumbColor={colors.white}
          />
        </View>

        <InvoiceForm
          enabled={wantInvoice}
          onToggle={setWantInvoice}
          value={invoice}
          onChange={setInvoice}
          showError={invoiceTouched}
        />

        {/* Thanh toán */}
        <Pressable
          style={[styles.block, styles.line]}
          onPress={() => setPicker("payment")}
        >
          <Ionicons name={pay.icon} size={20} color={colors.green700} />
          <Text style={[styles.lineLabel, { flex: 1, color: colors.ink }]}>
            Phương thức thanh toán
          </Text>
          <Text style={styles.lineValue} numberOfLines={1}>
            {pay.id === "cod" ? "COD" : pay.name}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.ink3} />
        </Pressable>

        {/* Chi tiết */}
        <View style={[styles.block, { padding: 12, gap: 8 }]}>
          <Text style={styles.shopName}>Chi tiết thanh toán</Text>
          <SumRow label="Tổng tiền hàng" value={vnd(merchandise)} />
          <SumRow label="Tổng phí vận chuyển" value={vnd(shippingTotal)} />
          {dealTotal > 0 ? (
            <SumRow label="Combo mua nhiều" value={`-${vnd(dealTotal)}`} accent />
          ) : null}
          {shopDiscountTotal > 0 ? (
            <SumRow
              label="Voucher của Shop"
              value={`-${vnd(shopDiscountTotal)}`}
              accent
            />
          ) : null}
          {platformDiscount > 0 ? (
            <SumRow
              label="Voucher VHFresh"
              value={`-${vnd(platformDiscount)}`}
              accent
            />
          ) : null}
          {coinsUsed > 0 ? (
            <SumRow label="Dùng Xu" value={`-${vnd(coinsUsed)}`} accent />
          ) : null}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              marginTop: 4,
            }}
          >
            <Text style={[styles.shopName, { fontSize: 15 }]}>
              Tổng thanh toán
            </Text>
            <Text style={[styles.price, { fontSize: 18 }]}>{vnd(total)}</Text>
          </View>
        </View>
        {walletShort ? (
          <Text style={[styles.terms, { color: colors.red }]}>
            Số dư Ví VHFresh Pay ({vnd(state.wallet)}) không đủ. Hãy nạp thêm
            hoặc chọn phương thức khác.
          </Text>
        ) : null}
        {outOfStock.length ? (
          <Text style={[styles.terms, { color: colors.red }]}>
            Không đủ hàng:{" "}
            {outOfStock
              .map((l) => `${l.product.name} (${l.variant.name}) còn ${l.variant.stock}`)
              .join("; ")}
            . Vui lòng giảm số lượng trong giỏ hàng.
          </Text>
        ) : null}
        <Text style={styles.terms}>
          Nhấn “Đặt hàng” đồng nghĩa với việc bạn đồng ý tuân theo{" "}
          <Text style={{ color: colors.green700 }} onPress={() => router.push("/terms")}>
            Điều khoản VHFresh
          </Text>
          .
        </Text>
      </ScrollView>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 8 }]}>
        <View style={{ flex: 1, alignItems: "flex-end", marginRight: 12 }}>
          <Text style={styles.lineLabel}>Tổng thanh toán</Text>
          <Text style={[styles.price, { fontSize: 18 }]}>{vnd(total)}</Text>
          {wantInvoice && invoiceTouched && invoiceError(invoice) ? (
            <Text style={{ fontSize: 11, color: colors.red, fontFamily: fonts.regular }}>Hóa đơn VAT chưa đủ thông tin</Text>
          ) : null}
          {dealTotal + shopDiscountTotal + platformDiscount + coinsUsed > 0 ? (
            <Text
              style={{
                fontSize: 11,
                color: colors.green700,
                fontFamily: fonts.regular,
              }}
            >
              Tiết kiệm{" "}
              {vnd(dealTotal + shopDiscountTotal + platformDiscount + coinsUsed)}
            </Text>
          ) : null}
        </View>
        <Button
          title={address ? "Đặt hàng" : "Thêm địa chỉ"}
          onPress={placeOrder}
          disabled={outOfStock.length > 0 || walletShort}
          loading={placing}
          style={{ paddingHorizontal: 28 }}
        />
      </View>

      {/* Bộ chọn */}
      <Modal
        visible={picker !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPicker(null)}
      >
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Pressable
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: "rgba(0,0,0,0.4)" },
            ]}
            onPress={() => setPicker(null)}
          />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
            {picker === "voucher" ? (
              <>
                <Text style={styles.sheetTitle}>Chọn Voucher VHFresh</Text>
                <VoucherOption
                  v={null}
                  active={platformVoucherId === null}
                  ok
                  onPress={() => {
                    setPlatformVoucherId(null);
                    setPicker(null);
                  }}
                />
                {platformOptions.map((v) => {
                  const ok =
                    voucherDiscount(
                      v,
                      merchandise - shopDiscountTotal,
                      shippingTotal,
                    ) > 0;
                  return (
                    <VoucherOption
                      key={v.id}
                      v={v}
                      ok={ok}
                      active={platformVoucherId === v.id}
                      onPress={() => {
                        if (!ok) return;
                        setPlatformVoucherId(v.id);
                        setPicker(null);
                      }}
                    />
                  );
                })}
              </>
            ) : picker === "payment" ? (
              <>
                <Text style={styles.sheetTitle}>Phương thức thanh toán</Text>
                <ScrollView style={{ flexShrink: 1 }}>
                {payments.map((p) => (
                  <Pressable
                    key={p.id}
                    style={styles.option}
                    onPress={() => {
                      setPayment(p.id);
                      setPicker(null);
                    }}
                  >
                    <Ionicons name={p.icon} size={22} color={colors.green700} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionText}>{p.name}</Text>
                      {p.id === "wallet" ? (
                        <Text style={styles.optionNote}>
                          Số dư: {vnd(state.wallet)}
                          {state.wallet < total ? " · Không đủ" : ""}
                        </Text>
                      ) : p.note ? (
                        <Text style={styles.optionNote}>
                          {p.note}
                          {isRemote || p.id === "bank" ? "" : " (bản demo coi như đã thanh toán)"}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons
                      name={
                        payment === p.id
                          ? "radio-button-on"
                          : "radio-button-off"
                      }
                      size={20}
                      color={colors.green700}
                    />
                  </Pressable>
                ))}
                </ScrollView>
              </>
            ) : picker ? (
              <>
                <Text style={styles.sheetTitle}>Phương thức vận chuyển</Text>
                {(groups.find((g) => g.shopId === picker.shipFor)?.options ?? []).map((m) => {
                  const shopId = picker.shipFor;
                  const active = groups.find((g) => g.shopId === shopId)?.method.id === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      style={[styles.option, !m.available && { opacity: 0.45 }]}
                      disabled={!m.available}
                      onPress={() => {
                        setShipping({ ...shipping, [shopId]: m.id });
                        setPicker(null);
                      }}
                    >
                      <Ionicons
                        name="car-outline"
                        size={22}
                        color={colors.green700}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.optionText}>
                          {m.name} · {vnd(m.fee)}
                        </Text>
                        <Text style={styles.optionNote}>
                          {m.available ? m.eta : "Chỉ áp dụng khi shop và người nhận cùng tỉnh/thành"}
                          {m.available && ZONE_LABEL[m.zone] ? ` · ${ZONE_LABEL[m.zone]}` : ""}
                        </Text>
                      </View>
                      <Ionicons
                        name={active ? "radio-button-on" : "radio-button-off"}
                        size={20}
                        color={colors.green700}
                      />
                    </Pressable>
                  );
                })}
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function SumRow({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={[styles.lineValue, accent && { color: colors.honey }]}>
        {value}
      </Text>
    </View>
  );
}

function VoucherOption({
  v,
  ok,
  active,
  onPress,
}: {
  v: Voucher | null;
  ok: boolean;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.option, !ok && { opacity: 0.45 }]}
      onPress={onPress}
    >
      <View style={styles.vIcon}>
        <Ionicons
          name={v?.type === "freeship" ? "car" : "pricetag"}
          size={18}
          color={colors.white}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionText}>
          {v ? v.title : "Không dùng voucher"}
        </Text>
        {v ? (
          <Text style={styles.optionNote}>
            Mã {v.code} · Đơn tối thiểu {vnd(v.minOrder)}{" "}
            {ok ? "" : "· Chưa đủ điều kiện"}
          </Text>
        ) : null}
      </View>
      <Ionicons
        name={active ? "radio-button-on" : "radio-button-off"}
        size={20}
        color={colors.green700}
      />
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  address: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    padding: 14,
  },
  addrName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  addrPhone: { fontFamily: fonts.regular, color: colors.ink3 },
  addrText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.ink2,
    marginTop: 3,
  },
  stripe: { height: 3, backgroundColor: colors.fillHoney, opacity: 0.6 },
  block: { backgroundColor: colors.surface, marginTop: 10 },
  shopHead: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12 },
  shopName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  item: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.cream,
  },
  img: { width: 64, height: 64, borderRadius: 6 },
  name: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  variant: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.ink3,
    marginTop: 2,
  },
  price: { fontFamily: fonts.bold, fontSize: 14, color: colors.honey },
  qty: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  lineLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink2 },
  lineValue: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  shipBox: { backgroundColor: colors.green50, borderColor: colors.green100 },
  shipName: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.ink,
    marginTop: 2,
  },
  shipEta: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink3 },
  note: {
    flex: 1,
    textAlign: "right",
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.ink,
    paddingVertical: 0,
  },
  terms: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.ink3,
    padding: 14,
  },
  error: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 92,
    padding: 10,
    backgroundColor: colors.fillRed,
    color: colors.white,
    fontFamily: fonts.medium,
    fontSize: 13,
    textAlign: "center",
  },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    maxHeight: "85%",
  },
  sheetTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.green800,
    marginBottom: 8,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  optionText: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  optionNote: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.ink3,
    marginTop: 2,
  },
  vIcon: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: colors.fillHoney,
    alignItems: "center",
    justifyContent: "center",
  },
}),
);
