import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import Svg, { Path } from "react-native-svg";
import { SignaturePad, SignaturePadHandle } from "@/src/components/SignaturePad";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radius, spacing, shadows } from "@/src/theme";

export default function SignatureSettings() {
  const router = useRouter();
  const { refresh } = useAuth();
  const padRef = useRef<SignaturePadHandle>(null);
  const [existing, setExisting] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"view" | "draw" | "upload">("view");
  const [uploadedBase64, setUploadedBase64] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await api.getSignature();
        if (r.has_signature) setExisting(r.signature);
        else setMode("draw");
      } finally { setLoading(false); }
    })();
  }, []);

  const onUpload = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permission needed", "Please allow photo library access."); return; }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [3, 1], quality: 0.7, base64: true,
    });
    if (res.canceled || !res.assets?.[0]?.base64) return;
    setUploadedBase64(`data:image/png;base64,${res.assets[0].base64}`);
    setMode("upload");
  };

  const save = async () => {
    setSaving(true);
    try {
      if (mode === "upload" && uploadedBase64) {
        await api.saveSignature({ type: "uploaded", image_base64: uploadedBase64 });
      } else {
        const paths = padRef.current?.getPaths() || [];
        if (paths.length === 0) { Alert.alert("No signature", "Please draw your signature."); setSaving(false); return; }
        const dim = padRef.current?.getDimensions() || { width: 320, height: 200 };
        await api.saveSignature({ type: "drawn", paths, width: dim.width, height: dim.height });
      }
      await refresh();
      const r = await api.getSignature();
      setExisting(r.signature);
      setMode("view");
      setUploadedBase64(null);
      Alert.alert("Saved", "Signature updated successfully.");
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    } finally { setSaving(false); }
  };

  const remove = () => {
    Alert.alert("Remove signature?", "Invoices will not show signature until you add one.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => { await api.deleteSignature(); await refresh(); setExisting(null); setMode("draw"); } },
    ]);
  };

  if (loading) return <SafeAreaView style={[styles.container, styles.center]}><ActivityIndicator color={colors.primary} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} testID="signature-settings-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="arrow-left" size={22} color={colors.textPrimary} /></TouchableOpacity>
        <Text style={styles.title}>Digital Signature</Text>
        <View style={{ width: 22 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
        {mode === "view" && existing ? (
          <View style={styles.card}>
            <Text style={styles.label}>Current Signature ({existing.type})</Text>
            <View style={styles.preview}>
              {existing.type === "drawn" && existing.paths?.length > 0 ? (
                <Svg width="100%" height="100%" viewBox={`0 0 ${existing.width || 320} ${existing.height || 200}`}>
                  {existing.paths.map((p: string, i: number) => (
                    <Path key={i} d={p} stroke={colors.textPrimary} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  ))}
                </Svg>
              ) : (
                <Text style={{ color: colors.textTertiary }}>Uploaded image signature</Text>
              )}
            </View>
            <View style={styles.btnRow}>
              <TouchableOpacity testID="redraw-btn" style={styles.btnOutline} onPress={() => setMode("draw")} activeOpacity={0.85}>
                <Feather name="edit-3" size={16} color={colors.textPrimary} />
                <Text style={styles.btnOutlineText}>Redraw</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="upload-new-btn" style={styles.btnOutline} onPress={onUpload} activeOpacity={0.85}>
                <Feather name="upload" size={16} color={colors.textPrimary} />
                <Text style={styles.btnOutlineText}>Upload</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="remove-signature-btn" style={[styles.btnOutline, { backgroundColor: colors.errorBg, borderColor: colors.errorBg }]} onPress={remove} activeOpacity={0.85}>
                <Feather name="trash-2" size={16} color={colors.error} />
                <Text style={[styles.btnOutlineText, { color: colors.error }]}>Remove</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            {mode === "upload" && uploadedBase64 ? (
              <>
                <Text style={styles.label}>Uploaded preview</Text>
                <View style={styles.preview}><Text style={{ color: colors.textSecondary, fontSize: 12 }}>Image attached ({uploadedBase64.length.toLocaleString()} bytes)</Text></View>
              </>
            ) : (
              <>
                <Text style={styles.label}>Draw new signature</Text>
                <SignaturePad ref={padRef} height={220} testID="signature-pad" />
              </>
            )}
            <View style={styles.btnRow}>
              <TouchableOpacity testID="clear-btn" style={styles.btnOutline} onPress={() => { padRef.current?.clear(); setUploadedBase64(null); setMode("draw"); }} activeOpacity={0.85}>
                <Feather name="refresh-ccw" size={16} color={colors.textPrimary} />
                <Text style={styles.btnOutlineText}>Clear</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="upload-instead-btn" style={styles.btnOutline} onPress={onUpload} activeOpacity={0.85}>
                <Feather name="upload" size={16} color={colors.textPrimary} />
                <Text style={styles.btnOutlineText}>Upload Image</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity testID="save-signature-btn" style={[styles.primary, saving && { opacity: 0.7 }]} onPress={save} disabled={saving} activeOpacity={0.85}>
              {saving ? <ActivityIndicator color="#fff" /> : (<><Ionicons name="checkmark-circle" size={18} color="#fff" /><Text style={styles.primaryText}>Save Signature</Text></>)}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  card: { backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: spacing.base, borderWidth: 1, borderColor: colors.borderLight, ...shadows.sm },
  label: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 10 },
  preview: { height: 220, backgroundColor: "#fff", borderRadius: radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border, alignItems: "center", justifyContent: "center", padding: 10 },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  btnOutline: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 8 },
  btnOutlineText: { color: colors.textPrimary, fontWeight: "600", fontSize: 13 },
  primary: { backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, marginTop: 14, ...shadows.lg },
  primaryText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
