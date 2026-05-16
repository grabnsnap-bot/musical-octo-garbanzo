import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radius, spacing, shadows, formatINR } from "@/src/theme";
import { StatusChip } from "@/src/components/StatusChip";

export default function InvoicesList() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("");

  const load = useCallback(async (search = q, filter = statusFilter) => {
    try {
      const res = await api.listInvoices({ q: search || undefined, payment_status: filter || undefined });
      setItems(res);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q, statusFilter]);

  useFocusEffect(useCallback(() => { load(q, statusFilter); }, [load, q, statusFilter]));

  return (
    <SafeAreaView style={styles.container} edges={["top"]} testID="invoices-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Invoices</Text>
        <TouchableOpacity
          testID="new-invoice-btn"
          onPress={() => router.push("/invoice/new")}
          style={styles.newBtn}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.newBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <Feather name="search" size={16} color={colors.textTertiary} />
        <TextInput
          testID="invoice-search-input"
          value={q}
          onChangeText={setQ}
          placeholder="Search invoice #, client name, phone"
          placeholderTextColor={colors.textTertiary}
          style={styles.searchInput}
          returnKeyType="search"
        />
      </View>

      <View style={styles.filterRow}>
        {["", "pending", "paid"].map((f) => (
          <TouchableOpacity
            key={f || "all"}
            testID={`invoice-filter-${f || "all"}`}
            style={[styles.filterChip, statusFilter === f && styles.filterChipActive]}
            onPress={() => setStatusFilter(f)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterText, statusFilter === f && styles.filterTextActive]}>
              {f === "" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(q, statusFilter); }} tintColor={colors.primary} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="inbox" size={32} color={colors.textTertiary} />
              <Text style={styles.emptyTitle}>No invoices found</Text>
              <Text style={styles.emptySub}>Create your first invoice in seconds.</Text>
              <TouchableOpacity onPress={() => router.push("/invoice/new")} style={styles.emptyBtn} testID="empty-create-invoice">
                <Text style={styles.emptyBtnText}>Create Invoice</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              testID={`invoice-row-${item.id}`}
              style={styles.row}
              onPress={() => router.push(`/invoice/${item.id}`)}
              activeOpacity={0.85}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{item.client_snapshot?.name || "Client"}</Text>
                <Text style={styles.rowMeta}>{item.invoice_number} • {item.invoice_date}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.rowAmount}>{formatINR(item.grand_total)}</Text>
                <StatusChip status={item.payment_status} />
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.lg, paddingTop: spacing.base },
  title: { fontSize: 26, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.4 },
  newBtn: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", gap: 6, ...shadows.md },
  newBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  searchWrap: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceElevated, marginHorizontal: spacing.lg, marginTop: spacing.base,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 12, color: colors.textPrimary },
  filterRow: { flexDirection: "row", gap: 8, paddingHorizontal: spacing.lg, marginTop: 10 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border },
  filterChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { color: colors.textSecondary, fontSize: 12, fontWeight: "600" },
  filterTextActive: { color: "#fff" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", padding: 30, gap: 8 },
  emptyTitle: { color: colors.textPrimary, fontWeight: "700", fontSize: 16 },
  emptySub: { color: colors.textTertiary, textAlign: "center" },
  emptyBtn: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: radius.pill, marginTop: 8 },
  emptyBtnText: { color: "#fff", fontWeight: "700" },
  row: { flexDirection: "row", backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.borderLight, alignItems: "center" },
  rowName: { color: colors.textPrimary, fontWeight: "700", fontSize: 14 },
  rowMeta: { color: colors.textTertiary, fontSize: 11, marginTop: 3 },
  rowAmount: { color: colors.textPrimary, fontWeight: "700", marginBottom: 4 },
});
