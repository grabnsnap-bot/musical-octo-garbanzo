import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons, Feather } from "@expo/vector-icons";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radius, spacing, shadows, formatINR, LOGO_URL } from "@/src/theme";
import { MiniLineChart } from "@/src/components/Chart";
import { StatusChip } from "@/src/components/StatusChip";

type Period = "today" | "week" | "month" | "year";

export default function Dashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState<Period>("today");

  const load = useCallback(async () => {
    try {
      const d = await api.dashboard();
      setData(d);
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.primary} />
      </SafeAreaView>
    );
  }

  const current = data?.[period] ?? { revenue: 0, paid: 0, pending: 0, count: 0 };

  return (
    <SafeAreaView style={styles.container} testID="dashboard-screen" edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.headerRow}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
            <Image source={{ uri: LOGO_URL }} style={styles.headerLogo} resizeMode="contain" />
            <View style={{ flex: 1 }}>
              <Text style={styles.hello}>Hello, {user?.username || "Admin"}</Text>
              <Text style={styles.brand}>R A B Enterprises</Text>
            </View>
          </View>
          <TouchableOpacity
            testID="dashboard-profile-btn"
            onPress={() => router.push("/(tabs)/settings")}
            style={styles.profileBtn}
            activeOpacity={0.7}
          >
            <Ionicons name="person-circle" size={32} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Revenue Card */}
        <View style={[styles.card, styles.revenueCard]}>
          <View style={styles.periodTabs}>
            {(["today", "week", "month", "year"] as Period[]).map((p) => (
              <TouchableOpacity
                key={p}
                testID={`period-${p}`}
                onPress={() => setPeriod(p)}
                style={[styles.periodTab, period === p && styles.periodTabActive]}
                activeOpacity={0.7}
              >
                <Text style={[styles.periodText, period === p && styles.periodTextActive]}>{p.toUpperCase()}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.revenueLabel}>Revenue {period}</Text>
          <Text style={styles.revenueValue} testID="revenue-value">{formatINR(current.revenue)}</Text>
          <View style={styles.revRow}>
            <View style={styles.revPill}>
              <View style={[styles.dot, { backgroundColor: colors.success }]} />
              <Text style={styles.revText}>Paid {formatINR(current.paid)}</Text>
            </View>
            <View style={styles.revPill}>
              <View style={[styles.dot, { backgroundColor: colors.warning }]} />
              <Text style={styles.revText}>Pending {formatINR(current.pending)}</Text>
            </View>
          </View>
          <MiniLineChart data={(data?.daily_revenue || []).map((d: any) => d.revenue)} height={70} />
        </View>

        {/* Stats grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Feather name="users" size={20} color={colors.primary} />
            <Text style={styles.statValue}>{data?.total_clients ?? 0}</Text>
            <Text style={styles.statLabel}>Total Clients</Text>
          </View>
          <View style={styles.statCard}>
            <Feather name="file-text" size={20} color={colors.primary} />
            <Text style={styles.statValue}>{data?.total_invoices ?? 0}</Text>
            <Text style={styles.statLabel}>Total Invoices</Text>
          </View>
        </View>

        {/* Quick Actions */}
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickRow}>
          <TouchableOpacity
            testID="quick-create-invoice"
            style={[styles.quick, styles.quickPrimary]}
            onPress={() => router.push("/invoice/new")}
            activeOpacity={0.85}
          >
            <Ionicons name="add-circle" size={24} color="#fff" />
            <Text style={styles.quickPrimaryText}>Create Invoice</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="quick-add-client"
            style={styles.quickSecondary}
            onPress={() => router.push("/client/new")}
            activeOpacity={0.85}
          >
            <Feather name="user-plus" size={22} color={colors.primary} />
            <Text style={styles.quickSecondaryText}>Add Client</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.quickRow}>
          <TouchableOpacity
            testID="quick-reports"
            style={styles.quickSecondary}
            onPress={() => router.push("/reports")}
            activeOpacity={0.85}
          >
            <Feather name="bar-chart-2" size={22} color={colors.primary} />
            <Text style={styles.quickSecondaryText}>Reports</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="quick-services"
            style={styles.quickSecondary}
            onPress={() => router.push("/(tabs)/services")}
            activeOpacity={0.85}
          >
            <Feather name="layers" size={22} color={colors.primary} />
            <Text style={styles.quickSecondaryText}>Services</Text>
          </TouchableOpacity>
        </View>

        {/* Recent Invoices */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Recent Invoices</Text>
          <TouchableOpacity testID="see-all-invoices" onPress={() => router.push("/(tabs)/invoices")}>
            <Text style={styles.seeAll}>See all</Text>
          </TouchableOpacity>
        </View>
        {(data?.recent_invoices || []).length === 0 ? (
          <View style={styles.emptyCard}>
            <Feather name="inbox" size={28} color={colors.textTertiary} />
            <Text style={styles.emptyText}>No invoices yet</Text>
            <Text style={styles.emptySub}>Tap “Create Invoice” to get started.</Text>
          </View>
        ) : (
          (data?.recent_invoices || []).map((inv: any) => (
            <TouchableOpacity
              key={inv.id}
              testID={`recent-invoice-${inv.id}`}
              style={styles.invoiceItem}
              onPress={() => router.push(`/invoice/${inv.id}`)}
              activeOpacity={0.85}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.invoiceName}>{inv.client_snapshot?.name || "Client"}</Text>
                <Text style={styles.invoiceMeta}>
                  {inv.invoice_number} • {inv.invoice_date}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.invoiceAmount}>{formatINR(inv.grand_total)}</Text>
                <StatusChip status={inv.payment_status} />
              </View>
            </TouchableOpacity>
          ))
        )}

        {/* Top Services */}
        {(data?.top_services || []).length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>Top Services This Month</Text>
            {data.top_services.map((s: any, idx: number) => (
              <View key={idx} style={styles.topServiceRow}>
                <Text style={styles.topServiceName} numberOfLines={1}>{idx + 1}. {s.name}</Text>
                <Text style={styles.topServiceVal}>{formatINR(s.revenue)}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.lg },
  headerLogo: { width: 48, height: 48 },
  hello: { color: colors.textSecondary, fontSize: 13 },
  brand: { fontSize: 22, fontWeight: "800", color: colors.textPrimary, marginTop: 2, letterSpacing: -0.3 },
  profileBtn: { padding: 4 },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sm,
  },
  revenueCard: { marginBottom: spacing.base, borderLeftWidth: 4, borderLeftColor: colors.yellow },
  periodTabs: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4, marginBottom: spacing.base },
  periodTab: { flex: 1, paddingVertical: 8, borderRadius: radius.pill, alignItems: "center" },
  periodTabActive: { backgroundColor: colors.primary },
  periodText: { fontSize: 10, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.6 },
  periodTextActive: { color: "#fff" },
  revenueLabel: { color: colors.textSecondary, fontSize: 12, textTransform: "capitalize" },
  revenueValue: { fontSize: 32, fontWeight: "800", color: colors.textPrimary, marginTop: 4, letterSpacing: -0.5 },
  revRow: { flexDirection: "row", gap: 10, marginTop: 12, marginBottom: 4 },
  revPill: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  revText: { color: colors.textSecondary, fontSize: 11, fontWeight: "600" },
  statsGrid: { flexDirection: "row", gap: 12, marginVertical: spacing.base },
  statCard: {
    flex: 1, backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: 16,
    borderWidth: 1, borderColor: colors.borderLight, ...shadows.sm, gap: 8,
  },
  statValue: { fontSize: 22, fontWeight: "800", color: colors.textPrimary, marginTop: 2 },
  statLabel: { color: colors.textSecondary, fontSize: 12 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.textPrimary, marginVertical: spacing.base },
  sectionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  seeAll: { color: colors.primary, fontWeight: "600", fontSize: 12 },
  quickRow: { flexDirection: "row", gap: 12, marginBottom: 12 },
  quick: { flex: 1 },
  quickPrimary: {
    backgroundColor: colors.primary, borderRadius: radius.lg, paddingVertical: 18, alignItems: "center", gap: 6, ...shadows.lg,
  },
  quickPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  quickSecondary: {
    flex: 1, backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, paddingVertical: 18,
    alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.borderLight,
  },
  quickSecondaryText: { color: colors.textPrimary, fontWeight: "600", fontSize: 13 },
  emptyCard: {
    backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: 24, alignItems: "center",
    borderWidth: 1, borderColor: colors.borderLight, gap: 6,
  },
  emptyText: { color: colors.textPrimary, fontWeight: "700", marginTop: 6 },
  emptySub: { color: colors.textTertiary, fontSize: 12, textAlign: "center" },
  invoiceItem: {
    flexDirection: "row", backgroundColor: colors.surfaceElevated, borderRadius: radius.lg,
    padding: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.borderLight, alignItems: "center",
  },
  invoiceName: { color: colors.textPrimary, fontWeight: "700" },
  invoiceMeta: { color: colors.textTertiary, fontSize: 11, marginTop: 2 },
  invoiceAmount: { color: colors.textPrimary, fontWeight: "700", marginBottom: 4 },
  topServiceRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: colors.surfaceElevated, borderRadius: radius.md, padding: 12, marginBottom: 6,
    borderWidth: 1, borderColor: colors.borderLight,
  },
  topServiceName: { flex: 1, color: colors.textPrimary, fontWeight: "600", marginRight: 8 },
  topServiceVal: { color: colors.primary, fontWeight: "700" },
});
