import React, { useEffect } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Image } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/src/auth";
import { colors, LOGO_URL } from "@/src/theme";

export default function SplashIndex() {
  const router = useRouter();
  const { ready, user, pinVerified } = useAuth();

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      if (user && pinVerified) {
        if (!user.has_signature) router.replace("/signature");
        else router.replace("/(tabs)");
      } else if (pinVerified) {
        router.replace("/login");
      } else {
        router.replace("/pin");
      }
    }, 700);
    return () => clearTimeout(t);
  }, [ready, user, pinVerified, router]);

  return (
    <View style={styles.container} testID="splash-screen">
      <LinearGradient colors={["#F0F9FF", "#FFFFFF", "#FFFFFF"]} style={StyleSheet.absoluteFill} />
      <View style={styles.brand}>
        <Image source={{ uri: LOGO_URL }} style={styles.logoImg} resizeMode="contain" />
        <Text style={styles.title}>RAB Invoice Maker</Text>
        <Text style={styles.subtitle}>R A B Enterprises • Bangalore</Text>
      </View>
      <View style={styles.spinner}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.loadingText}>Preparing your workspace…</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    backgroundColor: colors.background,
  },
  brand: { alignItems: "center", marginBottom: 60 },
  logoImg: { width: 110, height: 110, marginBottom: 20 },
  title: { fontSize: 26, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.4 },
  subtitle: { fontSize: 13, fontWeight: "500", color: colors.textSecondary, marginTop: 6, letterSpacing: 0.4 },
  spinner: { position: "absolute", bottom: 60, alignItems: "center", gap: 10 },
  loadingText: { color: colors.textTertiary, fontSize: 12, marginTop: 8 },
});
