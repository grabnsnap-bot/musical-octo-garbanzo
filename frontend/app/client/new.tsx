import React, { useState } from "react";
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { ClientForm } from "@/src/components/ClientForm";
import { colors, radius, spacing, shadows } from "@/src/theme";

export default function NewClient() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", phone: "", whatsapp: "", email: "", address: "", gstin: "", notes: "" });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!form.name.trim()) {
      Alert.alert("Name required", "Please enter the client's name");
      return;
    }
    setSaving(true);
    try {
      await api.createClient(form);
      router.back();
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed to save client");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} testID="new-client-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="x" size={22} color={colors.textPrimary} /></TouchableOpacity>
          <Text style={styles.title}>New Client</Text>
          <View style={{ width: 22 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }} keyboardShouldPersistTaps="handled">
          <ClientForm form={form} setForm={setForm} />
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity
            testID="save-client-btn"
            style={[styles.btn, saving && { opacity: 0.7 }]}
            onPress={save}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving ? <ActivityIndicator color="#fff" /> : (
              <>
                <Ionicons name="checkmark-circle" size={18} color="#fff" />
                <Text style={styles.btnText}>Save Client</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  footer: { padding: spacing.lg, backgroundColor: colors.surfaceElevated, borderTopWidth: 1, borderTopColor: colors.borderLight },
  btn: { backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, ...shadows.lg },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
