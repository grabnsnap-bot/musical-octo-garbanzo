import React from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { colors, radius, spacing, shadows } from "@/src/theme";

type Item = {
  testID: string;
  icon: keyof typeof Feather.glyphMap;
  label: string;
  desc: string;
  to: string;
};

const items: Item[] = [
  { testID: "settings-company", icon: "briefcase", label: "Company Profile", desc: "GSTIN, address, logo, invoice numbering", to: "/settings/company" },
  { testID: "settings-signature", icon: "edit-3", label: "Digital Signature", desc: "Update authorized signatory signature", to: "/settings/signature" },
  { testID: "settings-whatsapp", icon: "message-square", label: "WhatsApp Template", desc: "Edit default share message", to: "/settings/whatsapp" },
  { testID: "settings-security", icon: "shield", label: "Security", desc: "Change PIN and password", to: "/settings/security" },
  { testID: "settings-reports", icon: "bar-chart-2", label: "Reports & Analytics", desc: "Revenue, GST, top clients & services", to: "/reports" },
];

export default function SettingsTab() {
  const router = useRouter();
  const { user, signOut } = useAuth();

  const onLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          await signOut();
          router.replace("/pin");
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]} testID="settings-screen">
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Manage company profile, signature and preferences</Text>

        <View style={styles.userCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={24} color={colors.primary} />
          </View>
          <View>
            <Text style={styles.userName}>{user?.username || "Admin"}</Text>
            <Text style={styles.userRole}>Administrator</Text>
          </View>
        </View>

        {items.map((it) => (
          <TouchableOpacity
            key={it.to}
            testID={it.testID}
            style={styles.item}
            onPress={() => router.push(it.to as any)}
            activeOpacity={0.85}
          >
            <View style={styles.itemIcon}>
              <Feather name={it.icon} size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemLabel}>{it.label}</Text>
              <Text style={styles.itemDesc}>{it.desc}</Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.textTertiary} />
          </TouchableOpacity>
        ))}

        <TouchableOpacity
          testID="logout-btn"
          style={styles.logout}
          onPress={onLogout}
          activeOpacity={0.85}
        >
          <Feather name="log-out" size={18} color={colors.error} />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>

        <Text style={styles.version}>RAB Invoice Maker • v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  title: { fontSize: 26, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.4 },
  subtitle: { color: colors.textSecondary, marginTop: 4, marginBottom: spacing.lg, fontSize: 13 },
  userCard: {
    flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg, padding: spacing.base, borderWidth: 1, borderColor: colors.borderLight, marginBottom: spacing.base, ...shadows.sm,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  userName: { color: colors.textPrimary, fontWeight: "700", fontSize: 16 },
  userRole: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  item: {
    flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg, padding: spacing.base, marginBottom: 8, borderWidth: 1, borderColor: colors.borderLight,
  },
  itemIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  itemLabel: { color: colors.textPrimary, fontWeight: "700" },
  itemDesc: { color: colors.textTertiary, fontSize: 11, marginTop: 2 },
  logout: {
    flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.errorBg, paddingVertical: 14, borderRadius: radius.lg, marginTop: spacing.lg,
  },
  logoutText: { color: colors.error, fontWeight: "700" },
  version: { textAlign: "center", color: colors.textTertiary, fontSize: 11, marginTop: spacing.lg },
});
