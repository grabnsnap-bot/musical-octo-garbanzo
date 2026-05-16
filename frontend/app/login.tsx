import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { ApiError } from "@/src/api";
import { colors, radius, spacing, shadows, LOGO_URL } from "@/src/theme";

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async () => {
    if (!username || !password) {
      setError("Enter username and password");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await signIn(username.trim(), password);
      const { api } = await import("@/src/api");
      const me = await api.me();
      if (!me.has_signature) router.replace("/signature");
      else router.replace("/(tabs)");
    } catch (e) {
      setError(e instanceof ApiError ? e.detail : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} testID="login-screen">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Image source={{ uri: LOGO_URL }} style={styles.logoImg} resizeMode="contain" />
          <Text style={styles.brand}>R A B Enterprises</Text>
          <Text style={styles.title}>Admin Login</Text>
          <Text style={styles.subtitle}>Sign in to manage invoices and clients</Text>

          <View style={styles.card}>
            <Text style={styles.label}>Email or Username</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="mail-outline" size={18} color={colors.textTertiary} />
              <TextInput
                testID="login-username-input"
                value={username}
                onChangeText={setUsername}
                placeholder="admin or your@email.com"
                placeholderTextColor={colors.textTertiary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={styles.input}
              />
            </View>

            <Text style={[styles.label, { marginTop: spacing.base }]}>Password</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.textTertiary} />
              <TextInput
                testID="login-password-input"
                value={password}
                onChangeText={setPassword}
                placeholder="Enter password"
                placeholderTextColor={colors.textTertiary}
                secureTextEntry={!showPw}
                autoCapitalize="none"
                style={styles.input}
              />
              <TouchableOpacity onPress={() => setShowPw((s) => !s)} testID="login-toggle-password">
                <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textTertiary} />
              </TouchableOpacity>
            </View>

            {!!error && (
              <Text testID="login-error" style={styles.error}>
                {error}
              </Text>
            )}

            <TouchableOpacity
              testID="login-submit-button"
              style={[styles.button, loading && { opacity: 0.7 }]}
              onPress={onSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Text style={styles.buttonText}>Secure Login</Text>
                  <Ionicons name="arrow-forward" size={18} color="#fff" />
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.hint}>Default: admin / RabAdmin@123 (change in Settings)</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingTop: 24, paddingBottom: 60 },
  logoImg: { width: 80, height: 80, alignSelf: "center", marginBottom: 12 },
  brand: { textAlign: "center", color: colors.primary, fontWeight: "700", letterSpacing: 1.2, fontSize: 12 },
  title: { textAlign: "center", fontSize: 28, fontWeight: "800", color: colors.textPrimary, marginTop: 4, letterSpacing: -0.4 },
  subtitle: { textAlign: "center", color: colors.textSecondary, marginTop: 8, marginBottom: 28, fontSize: 13 },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.md,
  },
  label: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 8 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  input: { flex: 1, fontSize: 16, color: colors.textPrimary, paddingVertical: 2 },
  error: { color: colors.error, marginTop: 12, fontSize: 13, fontWeight: "600" },
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: spacing.lg,
    ...shadows.lg,
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700", letterSpacing: 0.3 },
  hint: { textAlign: "center", color: colors.textTertiary, marginTop: 14, fontSize: 11 },
});
