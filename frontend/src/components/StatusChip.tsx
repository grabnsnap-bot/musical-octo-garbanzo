import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { colors, radius } from "@/src/theme";

type Variant = "paid" | "pending" | "partial" | "draft" | "final";

const map: Record<Variant, { bg: string; fg: string; label: string }> = {
  paid: { bg: colors.successBg, fg: colors.successText, label: "PAID" },
  pending: { bg: colors.warningBg, fg: colors.warningText, label: "PENDING" },
  partial: { bg: "#FFEDD5", fg: "#9A3412", label: "PARTIAL" },
  draft: { bg: "#E5E7EB", fg: "#374151", label: "DRAFT" },
  final: { bg: colors.primaryLight, fg: colors.primaryDark, label: "FINAL" },
};

export function StatusChip({ status, testID }: { status: string; testID?: string }) {
  const v = (map[status as Variant] || map.pending);
  return (
    <View testID={testID} style={[styles.chip, { backgroundColor: v.bg }]}>
      <Text style={[styles.text, { color: v.fg }]}>{v.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
  text: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
});
