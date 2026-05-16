import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, Switch, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { ServiceForm, ServiceFields } from "@/src/components/ServiceForm";
import { colors, radius, spacing, shadows } from "@/src/theme";

export default function NewService() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!params.id && params.id !== "new";
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ServiceFields>({
    name: "", description: "", unit: "Service", price: 0, gst_percent: 18, taxable: true,
    sac_code: "9987", default_discount_percent: 0, active: true,
  });

  useEffect(() => {
    if (isEdit) {
      (async () => {
        try {
          const list = await api.listServices(false);
          const s = list.find((x: any) => x.id === params.id);
          if (s) setForm(s);
        } catch (e: any) {
          Alert.alert("Error", e?.detail || "Failed to load");
        } finally {
          setLoading(false);
        }
      })();
    }
  }, [isEdit, params.id]);

  const save = async () => {
    if (!form.name.trim()) {
      Alert.alert("Name required");
      return;
    }
    setSaving(true);
    try {
      if (isEdit) await api.updateService(params.id!, form);
      else await api.createService(form);
      router.back();
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    } finally {
      setSaving(false);
    }
  };

  const doDelete = () => {
    Alert.alert("Delete service?", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await api.deleteService(params.id!); router.back(); } },
    ]);
  };

  if (loading) {
    return <SafeAreaView style={[styles.container, styles.center]}><ActivityIndicator color={colors.primary} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.container} testID="service-form-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name={isEdit ? "arrow-left" : "x"} size={22} color={colors.textPrimary} /></TouchableOpacity>
          <Text style={styles.title}>{isEdit ? "Edit Service" : "New Service"}</Text>
          {isEdit ? (
            <TouchableOpacity onPress={doDelete} testID="delete-service-btn"><Feather name="trash-2" size={20} color={colors.error} /></TouchableOpacity>
          ) : <View style={{ width: 22 }} />}
        </View>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <ServiceForm form={form} setForm={setForm} />
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity testID="save-service-btn" style={[styles.btn, saving && { opacity: 0.7 }]} disabled={saving} onPress={save} activeOpacity={0.85}>
            {saving ? <ActivityIndicator color="#fff" /> : (<>
              <Ionicons name="checkmark-circle" size={18} color="#fff" />
              <Text style={styles.btnText}>{isEdit ? "Save Changes" : "Create Service"}</Text>
            </>)}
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
  footer: { padding: spacing.lg, backgroundColor: colors.surfaceElevated, borderTopWidth: 1, borderTopColor: colors.borderLight },
  btn: { backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, ...shadows.lg },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
