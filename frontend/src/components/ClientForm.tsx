import React from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { colors, radius, spacing } from "@/src/theme";

type ClientFields = { name: string; phone: string; whatsapp: string; email: string; address: string; gstin: string; notes: string };

export function ClientForm({ form, setForm }: { form: ClientFields; setForm: (f: ClientFields) => void }) {
  const update = (k: keyof ClientFields, v: string) => setForm({ ...form, [k]: v });

  return (
    <View style={{ gap: spacing.base }}>
      <Field label="Client Name *" testID="client-name-input" value={form.name} onChangeText={(v) => update("name", v)} placeholder="e.g. Rohan Patel" />
      <Field label="Phone" testID="client-phone-input" value={form.phone} onChangeText={(v) => update("phone", v)} placeholder="+91 9XXXXXXXXX" keyboardType="phone-pad" />
      <Field label="WhatsApp Number" testID="client-whatsapp-input" value={form.whatsapp} onChangeText={(v) => update("whatsapp", v)} placeholder="If different from phone" keyboardType="phone-pad" />
      <Field label="Email" testID="client-email-input" value={form.email} onChangeText={(v) => update("email", v)} placeholder="client@example.com" autoCapitalize="none" keyboardType="email-address" />
      <Field label="Billing Address" testID="client-address-input" value={form.address} onChangeText={(v) => update("address", v)} placeholder="House no, street, city" multiline />
      <Field label="GSTIN" testID="client-gstin-input" value={form.gstin} onChangeText={(v) => update("gstin", v.toUpperCase())} placeholder="29ABCDE1234F1Z5" autoCapitalize="characters" />
      <Field label="Notes" testID="client-notes-input" value={form.notes} onChangeText={(v) => update("notes", v)} placeholder="Internal notes" multiline />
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
  label: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6, letterSpacing: 0.6, textTransform: "uppercase" },
  input: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.textPrimary, fontSize: 15 },
});
