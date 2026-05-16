import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { api, ApiError } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radius, spacing, shadows } from "@/src/theme";

const PIN_LENGTH = 4;

export default function PinScreen() {
  const router = useRouter();
  const { setPinVerified } = useAuth();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onPress = async (digit: string) => {
    if (submitting) return;
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
    if (digit === "del") {
      setPin((p) => p.slice(0, -1));
      setError("");
      return;
    }
    const next = (pin + digit).slice(0, PIN_LENGTH);
    setPin(next);
    setError("");
    if (next.length === PIN_LENGTH) {
      await submit(next);
    }
  };

  const submit = async (value: string) => {
    setSubmitting(true);
    try {
      await api.verifyPin(value);
      setPinVerified(true);
      router.replace("/login");
    } catch (e) {
      const msg = e instanceof ApiError ? e.detail : "Invalid PIN";
      setError(msg);
      setPin("");
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setSubmitting(false);
    }
  };

  const keys: { label: string; value: string }[] = [
    { label: "1", value: "1" }, { label: "2", value: "2" }, { label: "3", value: "3" },
    { label: "4", value: "4" }, { label: "5", value: "5" }, { label: "6", value: "6" },
    { label: "7", value: "7" }, { label: "8", value: "8" }, { label: "9", value: "9" },
    { label: "", value: "" }, { label: "0", value: "0" }, { label: "⌫", value: "del" },
  ];

  return (
    <SafeAreaView style={styles.container} testID="pin-screen">
      <View style={styles.header}>
        <View style={styles.logoBadge}>
          <Ionicons name="lock-closed" size={22} color={colors.primary} />
        </View>
        <Text style={styles.title}>Enter Secret PIN</Text>
        <Text style={styles.subtitle}>Secure access to RAB Invoice Maker</Text>
      </View>

      <View style={styles.dotsRow}>
        {Array.from({ length: PIN_LENGTH }).map((_, i) => (
          <View
            key={i}
            testID={`pin-dot-${i}`}
            style={[
              styles.dot,
              pin.length > i && styles.dotFilled,
              !!error && styles.dotError,
            ]}
          />
        ))}
      </View>

      {error ? (
        <Text testID="pin-error" style={styles.errorText}>
          {error}
        </Text>
      ) : (
        <Text style={styles.hintText}>Default PIN: 2026 (change in Settings)</Text>
      )}

      <View style={styles.keypad}>
        {keys.map((k, idx) => (
          <View key={idx} style={styles.keyWrap}>
            {k.value === "" ? (
              <View style={styles.keyPlaceholder} />
            ) : (
              <TouchableOpacity
                testID={`pin-key-${k.value}`}
                onPress={() => onPress(k.value)}
                activeOpacity={0.7}
                style={styles.key}
              >
                {k.value === "del" ? (
                  <Ionicons name="backspace-outline" size={22} color={colors.textPrimary} />
                ) : (
                  <Text style={styles.keyText}>{k.label}</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.lg },
  header: { alignItems: "center", marginTop: 24, marginBottom: 32 },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  title: { fontSize: 24, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.3 },
  subtitle: { color: colors.textSecondary, marginTop: 6, fontSize: 13 },
  dotsRow: { flexDirection: "row", justifyContent: "center", gap: 18, marginTop: 8 },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: "transparent",
  },
  dotFilled: { backgroundColor: colors.primary, borderColor: colors.primary },
  dotError: { borderColor: colors.error },
  errorText: { textAlign: "center", color: colors.error, marginTop: 16, fontWeight: "600" },
  hintText: { textAlign: "center", color: colors.textTertiary, marginTop: 16, fontSize: 12 },
  keypad: { flexDirection: "row", flexWrap: "wrap", marginTop: 40, justifyContent: "center" },
  keyWrap: { width: "33.333%", paddingHorizontal: 8, paddingVertical: 8, alignItems: "center" },
  key: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.sm,
  },
  keyPlaceholder: { width: 72, height: 72 },
  keyText: { fontSize: 26, fontWeight: "600", color: colors.textPrimary },
});
