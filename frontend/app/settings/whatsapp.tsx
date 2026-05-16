import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, Alert, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radius, spacing, shadows } from "@/src/theme";

export default function WhatsAppSettings() {
  const router = useRouter();
  const [template, setTemplate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const s = await api.getSettings();
        setTemplate(s.whatsapp_template || "");
      } finally { setLoading(false); }
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const s = await api.getSettings();
      await api.updateSettings({ ...s, whatsapp_template: template });
      Alert.alert("Saved", "WhatsApp template updated.");
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    } finally { setSaving(false); }
  };

  if (loading) return <SafeAreaView style={[styles.container, styles.center]}><ActivityIndicator color={colors.primary} /></SafeAreaView>;

  const preview = template
    .replace("{client_name}", "Rohan")
    .replace("{invoice_number}", "RAB-2026-0001")
    .replace("{grand_total}", "4,999.00");

  return (
    <SafeAreaView style={styles.container} testID="whatsapp-settings-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="arrow-left" size={22} color={colors.textPrimary} /></TouchableOpacity>
          <Text style={styles.title}>WhatsApp Template</Text>
          <View style={{ width: 22 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Default Message</Text>
          <TextInput
            testID="whatsapp-template-input"
            value={template}
            onChangeText={setTemplate}
            placeholder="Hello {client_name}, ..."
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[styles.input, { minHeight: 110, textAlignVertical: "top" }]}
          />
          <Text style={styles.hint}>Variables: <Text style={styles.code}>{`{client_name}`}</Text>, <Text style={styles.code}>{`{invoice_number}`}</Text>, <Text style={styles.code}>{`{grand_total}`}</Text></Text>

          <Text style={[styles.label, { marginTop: spacing.lg }]}>Preview</Text>
          <View style={styles.previewBox}>
            <Text style={{ color: colors.textPrimary }}>{preview || "Your message preview will appear here."}</Text>
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity testID="save-whatsapp-btn" disabled={saving} onPress={save} style={[styles.btn, saving && { opacity: 0.7 }]} activeOpacity={0.85}>
            {saving ? <ActivityIndicator color="#fff" /> : (<><Ionicons name="checkmark-circle" size={18} color="#fff" /><Text style={styles.btnText}>Save Template</Text></>)}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  label: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6, letterSpacing: 0.6, textTransform: "uppercase" },
  input: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.textPrimary, fontSize: 15 },
  hint: { color: colors.textTertiary, fontSize: 12, marginTop: 8 },
  code: { color: colors.primary, fontWeight: "700", fontFamily: Platform.select({ ios: "Menlo", android: "monospace" }) },
  previewBox: { backgroundColor: "#DCF8C6", padding: 14, borderRadius: radius.lg, marginTop: 6, borderWidth: 1, borderColor: "#bbe5a4" },
  footer: { padding: spacing.lg, backgroundColor: colors.surfaceElevated, borderTopWidth: 1, borderTopColor: colors.borderLight },
  btn: { backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, ...shadows.lg },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
