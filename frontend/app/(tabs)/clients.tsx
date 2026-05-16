import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radius, spacing, shadows } from "@/src/theme";

export default function ClientsList() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (search = q) => {
    setLoading(true);
    try {
      const res = await api.listClients(search || undefined);
      setItems(res);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useFocusEffect(useCallback(() => { load(q); }, [load, q]));

  return (
    <SafeAreaView style={styles.container} edges={["top"]} testID="clients-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Clients</Text>
        <TouchableOpacity
          testID="new-client-btn"
          onPress={() => router.push("/client/new")}
          style={styles.newBtn}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.newBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <Feather name="search" size={16} color={colors.textTertiary} />
        <TextInput
          testID="client-search-input"
          value={q}
          onChangeText={setQ}
          placeholder="Search by name, phone, or GSTIN"
          placeholderTextColor={colors.textTertiary}
          style={styles.searchInput}
          returnKeyType="search"
        />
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
              <Feather name="users" size={32} color={colors.textTertiary} />
              <Text style={styles.emptyTitle}>No clients yet</Text>
              <Text style={styles.emptySub}>Tap “Add” to create your first client.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              testID={`client-row-${item.id}`}
              style={styles.row}
              onPress={() => router.push(`/client/${item.id}`)}
              activeOpacity={0.85}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{(item.name || "?").slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{item.name}</Text>
                <Text style={styles.rowMeta} numberOfLines={1}>
                  {item.phone || "—"}{item.gstin ? ` • ${item.gstin}` : ""}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.textTertiary} />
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
    flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceElevated,
    marginHorizontal: spacing.lg, marginTop: spacing.base, marginBottom: 4,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 12, color: colors.textPrimary },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", padding: 30, gap: 8 },
  emptyTitle: { color: colors.textPrimary, fontWeight: "700", fontSize: 16 },
  emptySub: { color: colors.textTertiary, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.borderLight, gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.primary, fontWeight: "700" },
  rowName: { color: colors.textPrimary, fontWeight: "700" },
  rowMeta: { color: colors.textTertiary, fontSize: 12, marginTop: 2 },
});
