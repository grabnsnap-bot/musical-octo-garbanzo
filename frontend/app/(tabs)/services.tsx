import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Switch, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radius, spacing, shadows, formatINR } from "@/src/theme";

export default function ServicesList() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listServices(false);
      setItems(res);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggleActive = async (item: any) => {
    try {
      await api.updateService(item.id, { ...item, active: !item.active });
      load();
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed to update");
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]} testID="services-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Services</Text>
        <TouchableOpacity
          testID="new-service-btn"
          onPress={() => router.push("/service/new")}
          style={styles.newBtn}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.newBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="layers" size={32} color={colors.textTertiary} />
              <Text style={styles.emptyTitle}>No services</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <TouchableOpacity
                testID={`service-row-${item.id}`}
                style={{ flex: 1 }}
                onPress={() => router.push(`/service/${item.id}`)}
                activeOpacity={0.85}
              >
                <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.rowMeta}>
                  {formatINR(item.price)} / {item.unit} • GST {item.gst_percent}% • SAC {item.sac_code}
                </Text>
              </TouchableOpacity>
              <Switch
                testID={`service-toggle-${item.id}`}
                value={!!item.active}
                onValueChange={() => toggleActive(item)}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={"#fff"}
              />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.lg, paddingTop: spacing.base, paddingBottom: spacing.sm },
  title: { fontSize: 26, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.4 },
  newBtn: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", gap: 6, ...shadows.md },
  newBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", padding: 30, gap: 8 },
  emptyTitle: { color: colors.textPrimary, fontWeight: "700", fontSize: 16 },
  row: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.borderLight, gap: 12,
  },
  rowName: { color: colors.textPrimary, fontWeight: "700" },
  rowMeta: { color: colors.textTertiary, fontSize: 11, marginTop: 3 },
});
