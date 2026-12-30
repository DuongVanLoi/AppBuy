import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import React, { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { listPrice, unitPrice } from "../data/catalog";
import type { Product } from "../data/types";
import { colors, fonts, themed } from "../theme";
import { Button, Price, QtyStepper } from "./ui";

export type SheetMode = "cart" | "buy" | null;

export function VariantSheet({
  product,
  mode,
  initialVariant,
  onClose,
  onConfirm,
}: {
  product: Product;
  mode: SheetMode;
  initialVariant?: string;
  onClose: () => void;
  onConfirm: (variantId: string, qty: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const firstInStock =
    product.variants.find((v) => v.stock > 0)?.id ?? product.variants[0].id;
  const [variantId, setVariantId] = useState(initialVariant ?? firstInStock);
  const [qty, setQty] = useState(1);
  const variant =
    product.variants.find((v) => v.id === variantId) ?? product.variants[0];

  const price = unitPrice(product, variant);
  const original = listPrice(variant);

  return (
    <Modal
      visible={mode !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.head}>
            <Image
              source={product.images[0]}
              style={styles.img}
              contentFit="cover"
            />
            <View style={{ flex: 1, justifyContent: "flex-end" }}>
              <Price value={price} original={original} size={18} />
              <Text style={styles.stock}>Kho: {variant.stock}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.ink3} />
            </Pressable>
          </View>

          <Text style={styles.label}>Phân loại</Text>
          <View style={styles.chips}>
            {product.variants.map((v) => {
              const active = v.id === variantId;
              const out = v.stock === 0;
              return (
                <Pressable
                  key={v.id}
                  disabled={out}
                  onPress={() => setVariantId(v.id)}
                  style={[
                    styles.chip,
                    active && styles.chipActive,
                    out && { opacity: 0.4 },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && { color: colors.green700 },
                    ]}
                  >
                    {v.name}
                  </Text>
                  {active ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={colors.green700}
                      style={{ marginLeft: 4 }}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.qtyRow}>
            <Text style={styles.label}>Số lượng</Text>
            <QtyStepper
              value={qty}
              onChange={setQty}
              max={Math.max(1, variant.stock)}
            />
          </View>

          <Button
            title={
              variant.stock === 0
                ? "Hết hàng"
                : mode === "buy"
                  ? "Mua ngay"
                  : "Thêm vào giỏ hàng"
            }
            variant={mode === "buy" ? "honey" : "primary"}
            disabled={variant.stock === 0}
            onPress={() => onConfirm(variant.id, qty)}
            style={{ marginTop: 18 }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
  },
  head: {
    flexDirection: "row",
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  img: {
    width: 96,
    height: 96,
    borderRadius: 8,
    marginTop: -40,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  stock: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.ink3,
    marginTop: 4,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.ink,
    marginTop: 14,
    marginBottom: 8,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.cream,
  },
  chipActive: { borderColor: colors.green700, backgroundColor: colors.green50 },
  chipText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
}),
);
