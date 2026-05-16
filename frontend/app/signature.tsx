import React, { useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { SignaturePad, SignaturePadHandle } from "@/src/components/SignaturePad";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radius, spacing, shadows } from "@/src/theme";

export default function SignatureSetup() {
  const router = useRouter();
  const { refresh } = useAuth();
  const padRef = useRef<SignaturePadHandle>(null);
  const [saving, setSaving] = useState(false);
  const [uploadedBase64, setUploadedBase64] = useState<string | null>(null);

  const onClear = () => {
    padRef.current?.clear();
    setUploadedBase64(null);
  };

  const onUpload = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Please allow photo library access to upload a signature.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [3, 1],
      quality: 0.7,
      base64: true,
    });
    if (res.canceled || !res.assets?.[0]?.base64) return;
    setUploadedBase64(`data:image/png;base64,${res.assets[0].base64}`);
  };

  const onSave = async () => {
    setSaving(true);
    try {
      if (uploadedBase64) {
        await api.saveSignature({ type: "uploaded", image_base64: uploadedBase64 });
      } else {
        const paths = padRef.current?.getPaths() || [];
        if (paths.length === 0) {
          Alert.alert("No signature", "Please draw your signature or upload one.");
          setSaving(false);
          return;
        }
        const dim = padRef.current?.getDimensions() || { width: 320, height: 200 };
        await api.saveSignature({ type: "drawn", paths, width: dim.width, height: dim.height });
      }
      await refresh();
      router.replace("/(tabs)");
    } catch (e: any) {
      Alert.alert("Error", e?.detail || e?.message || "Could not save signature");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} testID="signature-screen">
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
        <View style={styles.headerIcon}>
          <Ionicons name="create-outline" size={26} color={colors.primary} />
        </View>
        <Text style={styles.title}>Setup Digital Signature</Text>
        <Text style={styles.subtitle}>
          This signature will appear on every invoice you create as the authorized signatory.
        </Text>

        <View style={styles.card}>
          {uploadedBase64 ? (
            <View style={styles.uploaded}>
              <Text style={styles.label}>Uploaded signature</Text>
              <View style={styles.uploadPreview}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    Image attached ({uploadedBase64.length.toLocaleString()} bytes)
                  </Text>
                </ScrollView>
              </View>
            </View>
          ) : (
            <>
              <Text style={styles.label}>Draw signature</Text>
              <SignaturePad ref={padRef} height={220} testID="signature-pad" />
            </>
          )}

          <View style={styles.btnRow}>
            <TouchableOpacity
              testID="signature-clear-btn"
              onPress={onClear}
              style={[styles.btn, styles.btnOutline]}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh" size={16} color={colors.textPrimary} />
              <Text style={styles.btnOutlineText}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="signature-upload-btn"
              onPress={onUpload}
              style={[styles.btn, styles.btnOutline]}
              activeOpacity={0.7}
            >
              <Ionicons name="cloud-upload-outline" size={16} color={colors.textPrimary} />
              <Text style={styles.btnOutlineText}>Upload</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          testID="signature-save-btn"
          onPress={onSave}
          disabled={saving}
          style={[styles.primaryBtn, saving && { opacity: 0.7 }]}
          activeOpacity={0.85}
        >
          {saving ? <ActivityIndicator color="#fff" /> : (
            <>
              <Text style={styles.primaryBtnText}>Save Signature</Text>
              <Ionicons name="checkmark-circle" size={18} color="#fff" />
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  headerIcon: {
    width: 56, height: 56, borderRadius: 18, backgroundColor: colors.primaryLight,
    alignItems: "center", justifyContent: "center", marginBottom: spacing.base,
  },
  title: { fontSize: 24, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.3 },
  subtitle: { color: colors.textSecondary, marginTop: 6, marginBottom: spacing.lg, fontSize: 13, lineHeight: 18 },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sm,
  },
  label: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 10 },
  uploaded: { marginBottom: 4 },
  uploadPreview: {
    borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border, borderRadius: radius.lg, height: 220,
    alignItems: "center", justifyContent: "center", padding: 12,
  },
  btnRow: { flexDirection: "row", gap: 12, marginTop: 14 },
  btn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 12, borderRadius: radius.md, gap: 8 },
  btnOutline: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  btnOutlineText: { color: colors.textPrimary, fontWeight: "600" },
  primaryBtn: {
    marginTop: spacing.xl, backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.md,
    alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, ...shadows.lg,
  },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 16, letterSpacing: 0.3 },
});
