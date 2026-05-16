import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, FlatList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { ClientForm } from "@/src/components/ClientForm";
import { StatusChip } from "@/src/components/StatusChip";
import { colors, radius, spacing, shadows, formatINR } from "@/src/theme";

export default function ClientDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", whatsapp: "", email: "", address: "", gstin: "", notes: "" });
  const [invoices, setInvoices] = useState<any[]>([]);
  const [totals, setTotals] = useState<any>({ billed: 0, paid: 0, pending: 0, count: 0 });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const c = await api.getClient(id!);
        setForm({
          name: c.name || "", phone: c.phone || "", whatsapp: c.whatsapp || "", email: c.email || "",
          address: c.address || "", gstin: c.gstin || "", notes: c.notes || "",
        });
        const inv = await api.clientInvoices(id!);
        setInvoices(inv.invoices || []);
        setTotals(inv.totals || { billed: 0, paid: 0, pending: 0, count: 0 });
      } catch (e: any) {
        Alert.alert("Error", e?.detail || "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const save = async () => {
    setSaving(true);
    try {
      await api.updateClient(id!, form);
      setEditing(false);
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    } finally {
      setSaving(false);
    }
  };

  const doDelete = () => {
    Alert.alert("Delete client", "This will permanently remove the client.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await api.deleteClient(id!); router.back(); } },
    ]);
  };

  if (loading) {
    return <SafeAreaView style={[styles.container, styles.center]}><ActivityIndicator color={colors.primary} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.container} testID="client-detail-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="arrow-left" size={22} color={colors.textPrimary} /></TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>{form.name || "Client"}</Text>
          <TouchableOpacity onPress={() => setEditing((e) => !e)} testID="toggle-edit-btn">
            <Feather name={editing ? "x" : "edit-2"} size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
          <View style={styles.statRow}>
            <View style={styles.statBox}><Text style={styles.statLabel}>Billed</Text><Text style={styles.statVal}>{formatINR(totals.billed)}</Text></View>
            <View style={styles.statBox}><Text style={styles.statLabel}>Paid</Text><Text style={[styles.statVal, { color: colors.success }]}>{formatINR(totals.paid)}</Text></View>
            <View style={styles.statBox}><Text style={styles.statLabel}>Pending</Text><Text style={[styles.statVal, { color: colors.warning }]}>{formatINR(totals.pending)}</Text></View>
          </View>

          {editing ? (
            <ClientForm form={form} setForm={setForm} />
          ) : (
            <View style={styles.card}>
              <InfoRow icon="phone" label="Phone" value={form.phone || "—"} />
              <InfoRow icon="message-circle" label="WhatsApp" value={form.whatsapp || form.phone || "—"} />
              <InfoRow icon="mail" label="Email" value={form.email || "—"} />
              <InfoRow icon="map-pin" label="Address" value={form.address || "—"} />
              <InfoRow icon="hash" label="GSTIN" value={form.gstin || "—"} />
              {!!form.notes && <InfoRow icon="file-text" label="Notes" value={form.notes} />}
            </View>
          )}

          <Text style={styles.sectionTitle}>Invoice History ({invoices.length})</Text>
          {invoices.length === 0 ? (
            <Text style={styles.empty}>No invoices yet for this client.</Text>
          ) : (
            invoices.map((inv) => (
              <TouchableOpacity
                key={inv.id}
                testID={`client-invoice-${inv.id}`}
                style={styles.invRow}
                onPress={() => router.push(`/invoice/${inv.id}`)}
                activeOpacity={0.85}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.invNo}>{inv.invoice_number}</Text>
                  <Text style={styles.invMeta}>{inv.invoice_date} • {formatINR(inv.grand_total)}</Text>
                </View>
                <StatusChip status={inv.payment_status} />
              </TouchableOpacity>
            ))
          )}
        </ScrollView>

        <View style={styles.footer}>
          {editing ? (
            <TouchableOpacity testID="save-client-btn" style={[styles.btnPrimary, saving && { opacity: 0.7 }]} onPress={save} disabled={saving} activeOpacity={0.85}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnPrimaryText}>Save Changes</Text>}
            </TouchableOpacity>
          ) : (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                testID="create-invoice-for-client-btn"
                style={[styles.btnPrimary, { flex: 1 }]}
                onPress={() => router.push({ pathname: "/invoice/new", params: { clientId: id } })}
                activeOpacity={0.85}
              >
                <Ionicons name="add-circle" size={18} color="#fff" />
                <Text style={styles.btnPrimaryText}>New Invoice</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="delete-client-btn" onPress={doDelete} style={styles.btnDanger} activeOpacity={0.85}>
                <Feather name="trash-2" size={18} color={colors.error} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function InfoRow({ icon, label, value }: any) {
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingVertical: 10, alignItems: "flex-start" }}>
      <Feather name={icon} size={16} color={colors.textTertiary} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.textTertiary, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.6 }}>{label}</Text>
        <Text style={{ color: colors.textPrimary, fontWeight: "500", marginTop: 2 }}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight, gap: 12 },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary, flex: 1 },
  statRow: { flexDirection: "row", gap: 10, marginBottom: spacing.base },
  statBox: { flex: 1, backgroundColor: colors.surfaceElevated, borderRadius: radius.md, padding: 12, borderWidth: 1, borderColor: colors.borderLight },
  statLabel: { color: colors.textTertiary, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.6 },
  statVal: { color: colors.textPrimary, fontWeight: "700", fontSize: 15, marginTop: 4 },
  card: { backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: spacing.base, borderWidth: 1, borderColor: colors.borderLight, ...shadows.sm },
  sectionTitle: { fontWeight: "700", color: colors.textPrimary, marginTop: spacing.lg, marginBottom: spacing.sm },
  empty: { color: colors.textTertiary, fontSize: 13 },
  invRow: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceElevated, borderRadius: radius.md, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.borderLight },
  invNo: { color: colors.textPrimary, fontWeight: "700" },
  invMeta: { color: colors.textTertiary, fontSize: 12, marginTop: 2 },
  footer: { padding: spacing.lg, backgroundColor: colors.surfaceElevated, borderTopWidth: 1, borderTopColor: colors.borderLight },
  btnPrimary: { flex: 1, backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, ...shadows.lg },
  btnPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  btnDanger: { backgroundColor: colors.errorBg, paddingHorizontal: 18, justifyContent: "center", alignItems: "center", borderRadius: radius.md },
});
