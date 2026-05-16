import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radius, spacing, shadows } from "@/src/theme";

export default function SecuritySettings() {
  const router = useRouter();
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [saving, setSaving] = useState<string | null>(null);

  const changePin = async () => {
    if (newPin.length < 4) { Alert.alert("Invalid", "New PIN must be 4+ digits"); return; }
    setSaving("pin");
    try {
      await api.changePin(currentPin, newPin);
      setCurrentPin(""); setNewPin("");
      Alert.alert("Success", "PIN updated successfully.");
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    } finally { setSaving(null); }
  };

  const changePw = async () => {
    if (newPw.length < 6) { Alert.alert("Invalid", "Password must be 6+ characters"); return; }
    setSaving("pw");
    try {
      await api.changePassword(currentPw, newPw);
      setCurrentPw(""); setNewPw("");
      Alert.alert("Success", "Password updated successfully.");
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    } finally { setSaving(null); }
  };

  return (
    <SafeAreaView style={styles.container} testID="security-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="arrow-left" size={22} color={colors.textPrimary} /></TouchableOpacity>
          <Text style={styles.title}>Security</Text>
          <View style={{ width: 22 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.section}>Change Access PIN</Text>
            <Field testID="current-pin-input" label="Current PIN" value={currentPin} onChangeText={setCurrentPin} keyboardType="number-pad" secureTextEntry />
            <Field testID="new-pin-input" label="New PIN" value={newPin} onChangeText={setNewPin} keyboardType="number-pad" secureTextEntry />
            <TouchableOpacity testID="change-pin-btn" disabled={saving === "pin"} onPress={changePin} style={[styles.btn, saving === "pin" && { opacity: 0.7 }]} activeOpacity={0.85}>
              {saving === "pin" ? <ActivityIndicator color="#fff" /> : (<><Ionicons name="checkmark-circle" size={18} color="#fff" /><Text style={styles.btnText}>Update PIN</Text></>)}
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.section}>Change Admin Password</Text>
            <Field testID="current-password-input" label="Current Password" value={currentPw} onChangeText={setCurrentPw} secureTextEntry />
            <Field testID="new-password-input" label="New Password" value={newPw} onChangeText={setNewPw} secureTextEntry />
            <TouchableOpacity testID="change-password-btn" disabled={saving === "pw"} onPress={changePw} style={[styles.btn, saving === "pw" && { opacity: 0.7 }]} activeOpacity={0.85}>
              {saving === "pw" ? <ActivityIndicator color="#fff" /> : (<><Ionicons name="checkmark-circle" size={18} color="#fff" /><Text style={styles.btnText}>Update Password</Text></>)}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field(props: any) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        {...props}
        placeholderTextColor={colors.textTertiary}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  card: { backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: spacing.base, borderWidth: 1, borderColor: colors.borderLight, marginBottom: spacing.base, ...shadows.sm },
  section: { fontSize: 13, fontWeight: "700", color: colors.textPrimary, marginBottom: 12 },
  label: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6, letterSpacing: 0.6, textTransform: "uppercase" },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.textPrimary, fontSize: 15 },
  btn: { backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radius.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, marginTop: 8, ...shadows.md },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
});
