import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, Platform, Linking, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";
import * as Clipboard from "expo-clipboard";
import { WebView } from "react-native-webview";
import { api } from "@/src/api";
import { StatusChip } from "@/src/components/StatusChip";
import { colors, radius, spacing, shadows, formatINR } from "@/src/theme";

export default function InvoicePreview() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [invoice, setInvoice] = useState<any>(null);
  const [html, setHtml] = useState<string>("");
  const [filename, setFilename] = useState<string>("invoice.pdf");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const inv = await api.getInvoice(id!);
        setInvoice(inv);
        const { html, filename } = await api.invoiceHtml(id!);
        setHtml(html);
        setFilename(filename || `${inv.invoice_number}.pdf`);
      } catch (e: any) {
        Alert.alert("Error", e?.detail || "Failed to load invoice");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const generatePdf = async (): Promise<string | null> => {
    try {
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      // Rename to the proper filename if possible
      if (Platform.OS !== "web") {
        const target = `${FileSystem.cacheDirectory}${filename}`;
        try {
          await FileSystem.moveAsync({ from: uri, to: target });
          return target;
        } catch {
          return uri;
        }
      }
      return uri;
    } catch (e: any) {
      Alert.alert("PDF Error", e?.message || "Failed to generate PDF");
      return null;
    }
  };

  const onDownload = async () => {
    setBusy("download");
    const uri = await generatePdf();
    setBusy(null);
    if (!uri) return;
    if (Platform.OS === "web") {
      Alert.alert("PDF ready", "PDF has been generated. Use print/save in your browser.");
      return;
    }
    const ok = await Sharing.isAvailableAsync();
    if (ok) await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Save / Share PDF" });
    else Alert.alert("Saved", `PDF generated at: ${uri}`);
  };

  const onSharePdf = async () => {
    setBusy("share");
    const uri = await generatePdf();
    setBusy(null);
    if (!uri) return;
    if (Platform.OS === "web") {
      Alert.alert("PDF ready", "PDF has been generated.");
      return;
    }
    const ok = await Sharing.isAvailableAsync();
    if (!ok) { Alert.alert("Sharing not available"); return; }
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Share Invoice" });
    try { await api.logShare(id!, { channel: "share-sheet", message: "", to: "" }); } catch { /* noop */ }
  };

  const onShareWhatsApp = async () => {
    if (!invoice) return;
    const clientPhone = (invoice.client_snapshot?.whatsapp || invoice.client_snapshot?.phone || "").replace(/\D/g, "");
    const tmpl: string = invoice.company_snapshot?.whatsapp_template ||
      "Namaste {client_name} 🙏\n\nThank you for choosing *R A B Enterprises*.\n\nPlease find attached your tax invoice *{invoice_number}* for ₹{grand_total}.\n\nWe appreciate your business and look forward to serving you again.\n\n— Team RAB Enterprises";
    const text = tmpl
      .replace("{client_name}", invoice.client_snapshot?.name || "there")
      .replace("{invoice_number}", invoice.invoice_number || "")
      .replace("{grand_total}", formatINR(invoice.grand_total).replace("₹", ""));

    setBusy("whatsapp");
    const uri = await generatePdf();
    setBusy(null);

    // Copy thank-you message to clipboard so user can paste into WhatsApp easily.
    try { await Clipboard.setStringAsync(text); } catch { /* noop */ }

    if (uri && Platform.OS !== "web") {
      const ok = await Sharing.isAvailableAsync();
      if (ok) {
        // Show share sheet so user can pick WhatsApp and attach the PDF.
        // The thank-you note has been copied to clipboard — they just long-press to paste.
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle: "Share invoice on WhatsApp (thank-you note copied to clipboard — paste it)",
          UTI: "com.adobe.pdf",
        });
        Alert.alert(
          "Thank-you note copied! 📋",
          clientPhone
            ? "Pick WhatsApp from the share sheet to attach the invoice, then long-press to paste the thank-you message."
            : "Pick WhatsApp from the share sheet to attach the invoice, then long-press in the chat to paste the thank-you message.",
        );
      }
    } else if (Platform.OS === "web") {
      // Fallback for web: open WhatsApp web with the text
      const webUrl = clientPhone
        ? `https://wa.me/${clientPhone}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;
      Linking.openURL(webUrl).catch(() => {});
    }

    try { await api.logShare(id!, { channel: "whatsapp", message: text, to: clientPhone }); } catch { /* noop */ }
  };

  const onDuplicate = async () => {
    try {
      const dup = await api.duplicateInvoice(id!);
      router.replace(`/invoice/${dup.id}`);
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    }
  };

  const onDelete = () => {
    Alert.alert("Delete invoice?", "This will permanently delete this invoice.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await api.deleteInvoice(id!); router.back(); } },
    ]);
  };

  const markPaid = async () => {
    if (!invoice) return;
    try {
      const payload = {
        client_id: invoice.client_id,
        items: invoice.items.map((it: any) => ({ ...it })),
        overall_discount_percent: invoice.overall_discount_percent || 0,
        is_interstate: invoice.is_interstate || false,
        notes: invoice.notes || "",
        terms: invoice.terms || "",
        payment_status: "paid",
        payment_mode: invoice.payment_mode || "Cash",
        amount_paid: invoice.grand_total,
        round_off_enabled: !!invoice.round_off_enabled,
        status: invoice.status || "final",
      };
      const updated = await api.updateInvoice(id!, payload);
      setInvoice(updated);
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed");
    }
  };

  if (loading || !invoice) {
    return <SafeAreaView style={[styles.container, styles.center]}><ActivityIndicator color={colors.primary} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.container} testID="invoice-preview-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="arrow-left" size={22} color={colors.textPrimary} /></TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{invoice.invoice_number}</Text>
          <Text style={styles.subtitle}>{invoice.client_snapshot?.name}</Text>
        </View>
        <TouchableOpacity onPress={onDuplicate} testID="duplicate-btn" style={{ paddingHorizontal: 6 }}><Feather name="copy" size={18} color={colors.textSecondary} /></TouchableOpacity>
        <TouchableOpacity onPress={onDelete} testID="delete-invoice-btn" style={{ paddingHorizontal: 6 }}><Feather name="trash-2" size={18} color={colors.error} /></TouchableOpacity>
      </View>

      <View style={styles.summaryRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.amount}>{formatINR(invoice.grand_total)}</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <StatusChip status={invoice.payment_status} />
            <StatusChip status={invoice.status} />
          </View>
        </View>
        {invoice.payment_status !== "paid" && (
          <TouchableOpacity testID="mark-paid-btn" onPress={markPaid} style={styles.markPaid} activeOpacity={0.85}>
            <Feather name="check" size={14} color={colors.success} />
            <Text style={styles.markPaidText}>Mark as Paid</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.previewBox}>
        {Platform.OS === "web" ? (
          <ScrollView contentContainerStyle={{ padding: 12 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              Tap “Download / Share” below to generate the printable Indian GST invoice PDF.
              On native devices, the invoice will render as a full-fidelity preview.
            </Text>
          </ScrollView>
        ) : (
          <WebView
            originWhitelist={["*"]}
            source={{ html }}
            style={{ flex: 1, backgroundColor: "#fff" }}
            scalesPageToFit
          />
        )}
      </View>

      <View style={styles.actionRow}>
        <TouchableOpacity
          testID="share-whatsapp-btn"
          style={[styles.actionPrimary, busy && { opacity: 0.7 }]}
          onPress={onShareWhatsApp}
          disabled={!!busy}
          activeOpacity={0.85}
        >
          {busy === "whatsapp" ? <ActivityIndicator color="#fff" /> : (
            <>
              <Ionicons name="logo-whatsapp" size={20} color="#fff" />
              <Text style={styles.actionPrimaryText}>Share on WhatsApp</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity testID="share-pdf-btn" style={styles.actionSec} onPress={onSharePdf} disabled={!!busy} activeOpacity={0.85}>
          {busy === "share" ? <ActivityIndicator color={colors.primary} /> : (<Feather name="share-2" size={20} color={colors.primary} />)}
        </TouchableOpacity>
        <TouchableOpacity testID="download-pdf-btn" style={styles.actionSec} onPress={onDownload} disabled={!!busy} activeOpacity={0.85}>
          {busy === "download" ? <ActivityIndicator color={colors.primary} /> : (<Feather name="download" size={20} color={colors.primary} />)}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  title: { fontSize: 17, fontWeight: "700", color: colors.textPrimary },
  subtitle: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  summaryRow: { flexDirection: "row", alignItems: "center", padding: spacing.lg, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight, gap: 12 },
  amount: { fontSize: 24, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.4 },
  markPaid: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.successBg, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.success + "40" },
  markPaidText: { color: colors.successText, fontWeight: "700", fontSize: 12 },
  previewBox: { flex: 1, backgroundColor: "#fff", margin: spacing.lg, borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.borderLight, ...shadows.md },
  actionRow: { flexDirection: "row", padding: spacing.lg, gap: 10, backgroundColor: colors.surfaceElevated, borderTopWidth: 1, borderTopColor: colors.borderLight },
  actionPrimary: { flex: 1, backgroundColor: "#25D366", paddingVertical: 14, borderRadius: radius.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, ...shadows.lg },
  actionPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  actionSec: { width: 50, height: 50, borderRadius: radius.md, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
});
