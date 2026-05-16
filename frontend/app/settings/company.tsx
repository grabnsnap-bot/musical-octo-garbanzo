import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, TextInput, KeyboardAvoidingView, Platform, Image, Switch } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { api } from "@/src/api";
import { colors, radius, spacing, shadows } from "@/src/theme";

export default function CompanySettings() {
  const router = useRouter();
  const [form, setForm] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try { setForm(await api.getSettings()); }
      catch (e: any) { Alert.alert("Error", e?.detail || "Failed to load"); }
      finally { setLoading(false); }
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const updated = await api.updateSettings(form);
      setForm(updated);
      Alert.alert("Saved", "Company settings updated.");
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    } finally { setSaving(false); }
  };

  if (loading || !form) return <SafeAreaView style={[styles.container, styles.center]}><ActivityIndicator color={colors.primary} /></SafeAreaView>;

  const upd = (k: string, v: any) => setForm({ ...form, [k]: v });

  return (
    <SafeAreaView style={styles.container} testID="company-settings-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="arrow-left" size={22} color={colors.textPrimary} /></TouchableOpacity>
          <Text style={styles.title}>Company Profile</Text>
          <View style={{ width: 22 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <Group title="Identity">
            <Field testID="company-name" label="Company Name" value={form.company_name} onChangeText={(v: string) => upd("company_name", v)} />
            <Field testID="company-tagline" label="Tagline" value={form.tagline} onChangeText={(v: string) => upd("tagline", v)} />
            <Field testID="company-website" label="Website" value={form.website} onChangeText={(v: string) => upd("website", v)} />
            <View>
              <Text style={styles.label}>Company Logo (used on invoices)</Text>
              <View style={styles.logoRow}>
                {form.logo_base64 ? (
                  <Image source={{ uri: form.logo_base64 }} style={styles.logoPreview} resizeMode="contain" />
                ) : (
                  <View style={[styles.logoPreview, { alignItems: "center", justifyContent: "center" }]}>
                    <Feather name="image" size={22} color={colors.textTertiary} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 8 }}>
                  <TouchableOpacity
                    testID="upload-logo-btn"
                    style={styles.logoUploadBtn}
                    activeOpacity={0.85}
                    onPress={async () => {
                      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                      if (!perm.granted) { Alert.alert("Permission needed", "Allow photo access to upload logo."); return; }
                      const res = await ImagePicker.launchImageLibraryAsync({
                        mediaTypes: ImagePicker.MediaTypeOptions.Images,
                        allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true,
                      });
                      if (res.canceled || !res.assets?.[0]?.base64) return;
                      upd("logo_base64", `data:image/png;base64,${res.assets[0].base64}`);
                    }}
                  >
                    <Feather name="upload" size={14} color={colors.primary} />
                    <Text style={styles.logoUploadText}>Upload Logo</Text>
                  </TouchableOpacity>
                  {!!form.logo_base64 && (
                    <TouchableOpacity
                      testID="remove-logo-btn"
                      style={[styles.logoUploadBtn, { backgroundColor: colors.errorBg }]}
                      onPress={() => upd("logo_base64", "")}
                      activeOpacity={0.85}
                    >
                      <Feather name="trash-2" size={14} color={colors.error} />
                      <Text style={[styles.logoUploadText, { color: colors.error }]}>Remove</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          </Group>
          <Group title="Contact">
            <Field testID="company-phone" label="Phone" value={form.phone} onChangeText={(v: string) => upd("phone", v)} keyboardType="phone-pad" />
            <Field testID="company-email" label="Email" value={form.email} onChangeText={(v: string) => upd("email", v)} keyboardType="email-address" autoCapitalize="none" />
            <Field testID="company-address1" label="Address line 1" value={form.address_line1} onChangeText={(v: string) => upd("address_line1", v)} />
            <Field testID="company-address2" label="Address line 2" value={form.address_line2} onChangeText={(v: string) => upd("address_line2", v)} />
            <Field testID="company-state" label="State" value={form.default_state} onChangeText={(v: string) => upd("default_state", v)} />
          </Group>
          <Group title="Tax & GST">
            <Field testID="company-gstin" label="GSTIN" value={form.gstin} onChangeText={(v: string) => upd("gstin", v.toUpperCase())} autoCapitalize="characters" />
            <Field testID="company-pan" label="PAN" value={form.pan} onChangeText={(v: string) => upd("pan", v.toUpperCase())} autoCapitalize="characters" />
            <Field testID="company-default-gst" label="Default GST %" value={String(form.default_gst_percent ?? "")} onChangeText={(v: string) => upd("default_gst_percent", parseFloat(v) || 0)} keyboardType="decimal-pad" />
          </Group>
          <Group title="Invoice Numbering">
            <Field testID="company-prefix" label="Invoice Prefix" value={form.invoice_prefix} onChangeText={(v: string) => upd("invoice_prefix", v)} />
            <Field testID="company-next-number" label="Next Number" value={String(form.invoice_next_number ?? 1)} onChangeText={(v: string) => upd("invoice_next_number", parseInt(v) || 1)} keyboardType="number-pad" />
            <Field testID="company-padding" label="Padding (zeros)" value={String(form.invoice_padding ?? 4)} onChangeText={(v: string) => upd("invoice_padding", parseInt(v) || 4)} keyboardType="number-pad" />
          </Group>
          <Group title="Bank Details (Optional)">
            <Field testID="company-bank-name" label="Bank Name" value={form.bank_name} onChangeText={(v: string) => upd("bank_name", v)} />
            <Field testID="company-bank-account" label="Account Number" value={form.bank_account_number} onChangeText={(v: string) => upd("bank_account_number", v)} />
            <Field testID="company-bank-ifsc" label="IFSC" value={form.bank_ifsc} onChangeText={(v: string) => upd("bank_ifsc", v.toUpperCase())} autoCapitalize="characters" />
            <Field testID="company-bank-branch" label="Branch" value={form.bank_branch} onChangeText={(v: string) => upd("bank_branch", v)} />
            <Field testID="company-upi" label="UPI ID" value={form.upi_id} onChangeText={(v: string) => upd("upi_id", v)} />
          </Group>
          <Group title="Defaults">
            <Field testID="company-default-notes" label="Default Notes" value={form.default_notes} onChangeText={(v: string) => upd("default_notes", v)} multiline />
            <Field testID="company-default-terms" label="Default Terms" value={form.default_terms} onChangeText={(v: string) => upd("default_terms", v)} multiline />
          </Group>
          <Group title="Google Review CTA (printed on invoice)">
            <View style={[styles.switchRow]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Show review banner</Text>
                <Text style={{ color: colors.textTertiary, fontSize: 11, marginTop: 2 }}>Adds a yellow CTA + QR + your link at the bottom of every invoice</Text>
              </View>
              <Switch
                testID="review-show-switch"
                value={!!form.review_show}
                onValueChange={(v) => upd("review_show", v)}
                trackColor={{ false: colors.border, true: colors.yellow }}
                thumbColor="#fff"
              />
            </View>
            <Field testID="company-review-url" label="Google Review URL" value={form.review_url} onChangeText={(v: string) => upd("review_url", v)} placeholder="https://g.page/r/..." autoCapitalize="none" />
            <Field testID="company-review-incentive" label="Incentive Note (small print on invoice)" value={form.review_incentive_text} onChangeText={(v: string) => upd("review_incentive_text", v)} multiline placeholder="e.g. Get 5% off on your next invoice when you leave us a Google review!" />
          </Group>
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity testID="save-company-btn" disabled={saving} onPress={save} style={[styles.btn, saving && { opacity: 0.7 }]} activeOpacity={0.85}>
            {saving ? <ActivityIndicator color="#fff" /> : (<><Ionicons name="checkmark-circle" size={18} color="#fff" /><Text style={styles.btnText}>Save Changes</Text></>)}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Group({ title, children }: any) {
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={styles.group}>{title}</Text>
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  );
}

function Field(props: any) {
  return (
    <View>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        {...props}
        placeholderTextColor={colors.textTertiary}
        style={[styles.input, props.multiline && { minHeight: 70, textAlignVertical: "top" }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  group: { fontSize: 11, fontWeight: "700", color: colors.primary, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 10 },
  label: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6, letterSpacing: 0.6, textTransform: "uppercase" },
  input: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.textPrimary, fontSize: 15 },
  footer: { padding: spacing.lg, backgroundColor: colors.surfaceElevated, borderTopWidth: 1, borderTopColor: colors.borderLight },
  btn: { backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, ...shadows.lg },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  logoRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  logoPreview: { width: 80, height: 80, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  logoUploadBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.primaryLight, borderWidth: 1, borderColor: colors.primary + "30" },
  logoUploadText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
});
