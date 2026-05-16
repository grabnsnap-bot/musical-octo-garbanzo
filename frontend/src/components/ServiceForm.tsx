import React from "react";
import { View, Text, TextInput, StyleSheet, Switch } from "react-native";
import { colors, radius, spacing } from "@/src/theme";

export type ServiceFields = {
  name: string;
  description: string;
  unit: string;
  price: number;
  gst_percent: number;
  taxable: boolean;
  sac_code: string;
  default_discount_percent: number;
  active: boolean;
  id?: string;
};

export function ServiceForm({ form, setForm }: { form: ServiceFields; setForm: (f: ServiceFields) => void }) {
  const upd = (k: keyof ServiceFields, v: any) => setForm({ ...form, [k]: v });
  return (
    <View style={{ gap: spacing.base }}>
      <Field label="Service Name *" testID="service-name-input" value={form.name} onChangeText={(v: string) => upd("name", v)} placeholder="e.g. Sofa Cleaning" />
      <Field label="Description" testID="service-desc-input" value={form.description} onChangeText={(v: string) => upd("description", v)} placeholder="Short description" multiline />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Unit Price (₹) *" testID="service-price-input" value={String(form.price ?? "")} onChangeText={(v: string) => upd("price", parseFloat(v) || 0)} placeholder="0" keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Unit" testID="service-unit-input" value={form.unit} onChangeText={(v: string) => upd("unit", v)} placeholder="Service" />
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="GST %" testID="service-gst-input" value={String(form.gst_percent ?? "")} onChangeText={(v: string) => upd("gst_percent", parseFloat(v) || 0)} placeholder="18" keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="SAC Code" testID="service-sac-input" value={form.sac_code} onChangeText={(v: string) => upd("sac_code", v)} placeholder="9987" />
        </View>
      </View>
      <Field label="Default Discount %" testID="service-discount-input" value={String(form.default_discount_percent ?? "")} onChangeText={(v: string) => upd("default_discount_percent", parseFloat(v) || 0)} placeholder="0" keyboardType="decimal-pad" />
      <View style={styles.switchRow}>
        <Text style={styles.label}>Taxable</Text>
        <Switch
          testID="service-taxable-switch"
          value={form.taxable}
          onValueChange={(v) => upd("taxable", v)}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor="#fff"
        />
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.label}>Active (shown in invoice builder)</Text>
        <Switch
          testID="service-active-switch"
          value={form.active}
          onValueChange={(v) => upd("active", v)}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor="#fff"
        />
      </View>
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
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surfaceElevated, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
});
