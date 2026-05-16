import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, TextInput, Alert, Platform, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { api, BASE_URL, loadAuthToken } from "@/src/api";
import { colors, radius, spacing, shadows, formatINR } from "@/src/theme";
import { MiniBarChart } from "@/src/components/Chart";

export default function Reports() {
  const router = useRouter();
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  const [start, setStart] = useState(fmt(monthStart));
  const [end, setEnd] = useState(fmt(today));
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.reports(start, end);
      setData(r);
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const exportCsv = async () => {
    try {
      const token = await loadAuthToken();
      const url = `${BASE_URL}/api/reports/csv?start_date=${start}&end_date=${end}`;
      if (Platform.OS === "web") {
        // Browsers can't add auth headers via Linking; instruct user to use the share/download from server endpoint.
        Alert.alert("Export CSV", "Open this endpoint in a request with your auth token to download the CSV.");
        return;
      }
      const tmp = require("expo-file-system/legacy") as typeof import("expo-file-system/legacy");
      const dest = `${tmp.cacheDirectory}invoices_${start}_${end}.csv`;
      const res = await tmp.downloadAsync(url, dest, { headers: { Authorization: `Bearer ${token}` } });
      const Sharing = await import("expo-sharing");
      const ok = await Sharing.isAvailableAsync();
      if (ok) await Sharing.shareAsync(res.uri, { mimeType: "text/csv", dialogTitle: "Export CSV" });
      else Alert.alert("CSV ready", `Saved at ${res.uri}`);
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Could not export");
    }
  };

  return (
    <SafeAreaView style={styles.container} testID="reports-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="arrow-left" size={22} color={colors.textPrimary} /></TouchableOpacity>
        <Text style={styles.title}>Reports</Text>
        <TouchableOpacity onPress={exportCsv} testID="export-csv-btn"><Feather name="download" size={20} color={colors.primary} /></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Date Range</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Start</Text>
              <TextInput
                testID="report-start-input"
                value={start}
                onChangeText={setStart}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>End</Text>
              <TextInput
                testID="report-end-input"
                value={end}
                onChangeText={setEnd}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
              />
            </View>
          </View>
          <TouchableOpacity testID="apply-range-btn" style={styles.applyBtn} onPress={load} activeOpacity={0.85}>
            <Text style={styles.applyBtnText}>Apply</Text>
          </TouchableOpacity>
        </View>

        {loading || !data ? <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} /> : (
          <>
            <View style={styles.kpiRow}>
              <View style={styles.kpi}><Text style={styles.kpiLabel}>Invoices</Text><Text style={styles.kpiVal}>{data.totals.count}</Text></View>
              <View style={styles.kpi}><Text style={styles.kpiLabel}>Revenue</Text><Text style={styles.kpiVal}>{formatINR(data.totals.revenue)}</Text></View>
              <View style={styles.kpi}><Text style={styles.kpiLabel}>GST Tax</Text><Text style={styles.kpiVal}>{formatINR(data.totals.tax)}</Text></View>
            </View>
            <View style={styles.kpiRow}>
              <View style={styles.kpi}><Text style={styles.kpiLabel}>Paid</Text><Text style={[styles.kpiVal, { color: colors.success }]}>{formatINR(data.totals.paid)}</Text></View>
              <View style={styles.kpi}><Text style={styles.kpiLabel}>Pending</Text><Text style={[styles.kpiVal, { color: colors.warning }]}>{formatINR(data.totals.pending)}</Text></View>
              <View style={styles.kpi}><Text style={styles.kpiLabel}>Avg / Invoice</Text><Text style={styles.kpiVal}>{formatINR(data.totals.avg_invoice)}</Text></View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>By Payment Status</Text>
              {data.by_status.length === 0 ? <Text style={styles.empty}>No data</Text> : data.by_status.map((s: any) => (
                <View key={s.status} style={styles.row}>
                  <Text style={styles.rowLabel}>{(s.status || "").toUpperCase()}</Text>
                  <Text style={styles.rowVal}>{s.count} • {formatINR(s.total)}</Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Top Clients</Text>
              {data.top_clients.length === 0 ? <Text style={styles.empty}>No data</Text> : data.top_clients.map((c: any, idx: number) => (
                <View key={c.id || idx} style={styles.row}>
                  <Text style={styles.rowLabel} numberOfLines={1}>{idx + 1}. {c.name}</Text>
                  <Text style={styles.rowVal}>{formatINR(c.revenue)}</Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Top Services</Text>
              {data.top_services.length === 0 ? <Text style={styles.empty}>No data</Text> : (
                <>
                  <MiniBarChart data={data.top_services.map((s: any) => s.revenue)} height={80} />
                  {data.top_services.map((s: any, idx: number) => (
                    <View key={idx} style={styles.row}>
                      <Text style={styles.rowLabel} numberOfLines={1}>{idx + 1}. {s.name}</Text>
                      <Text style={styles.rowVal}>{formatINR(s.revenue)}</Text>
                    </View>
                  ))}
                </>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  card: { backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: spacing.base, borderWidth: 1, borderColor: colors.borderLight, marginBottom: spacing.base, ...shadows.sm },
  cardTitle: { fontSize: 13, fontWeight: "700", color: colors.textPrimary, marginBottom: 10 },
  label: { fontSize: 10, fontWeight: "700", color: colors.textTertiary, marginBottom: 6, letterSpacing: 0.6, textTransform: "uppercase" },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, color: colors.textPrimary, fontSize: 14 },
  applyBtn: { backgroundColor: colors.primary, paddingVertical: 12, borderRadius: radius.md, alignItems: "center", marginTop: 12 },
  applyBtnText: { color: "#fff", fontWeight: "700" },
  kpiRow: { flexDirection: "row", gap: 10, marginBottom: spacing.base },
  kpi: { flex: 1, backgroundColor: colors.surfaceElevated, borderRadius: radius.md, padding: 12, borderWidth: 1, borderColor: colors.borderLight },
  kpiLabel: { color: colors.textTertiary, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5 },
  kpiVal: { color: colors.textPrimary, fontWeight: "800", fontSize: 14, marginTop: 4 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  rowLabel: { color: colors.textSecondary, flex: 1, marginRight: 8 },
  rowVal: { color: colors.textPrimary, fontWeight: "700" },
  empty: { color: colors.textTertiary, fontSize: 13 },
});
