import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert,
  ActivityIndicator, Modal, FlatList, KeyboardAvoidingView, Platform, Switch
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radius, spacing, shadows, formatINR } from "@/src/theme";

type LineItem = {
  service_id?: string;
  name: string;
  description: string;
  sac_code: string;
  unit: string;
  quantity: number;
  unit_price: number;
  discount_percent: number;
  gst_percent: number;
  taxable: boolean;
};

type Customer = { name: string; phone: string; whatsapp: string; email: string; address: string; gstin: string };

export default function InvoiceBuilder() {
  const router = useRouter();
  const { clientId: paramClientId } = useLocalSearchParams<{ clientId?: string }>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [clients, setClients] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({});

  const [customer, setCustomer] = useState<Customer>({ name: "", phone: "", whatsapp: "", email: "", address: "", gstin: "" });
  const [linkedClientId, setLinkedClientId] = useState<string | null>(null);

  const [items, setItems] = useState<LineItem[]>([]);
  const [overallDiscount, setOverallDiscount] = useState("0");
  const [interstate, setInterstate] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<"pending" | "paid" | "partial">("pending");
  const [paymentMode, setPaymentMode] = useState("");
  const [amountPaid, setAmountPaid] = useState("0");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [roundOff, setRoundOff] = useState(true);
  const [saveAsClient, setSaveAsClient] = useState(false);

  const [showSavedClients, setShowSavedClients] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [showServicePicker, setShowServicePicker] = useState(false);
  const [serviceSearch, setServiceSearch] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [c, s, st] = await Promise.all([api.listClients(), api.listServices(true), api.getSettings()]);
        setClients(c); setServices(s); setSettings(st);
        setNotes(st.default_notes || "");
        setTerms(st.default_terms || "");
        if (paramClientId) {
          const found = c.find((x: any) => x.id === paramClientId);
          if (found) {
            setCustomer({
              name: found.name || "", phone: found.phone || "", whatsapp: found.whatsapp || "",
              email: found.email || "", address: found.address || "", gstin: found.gstin || "",
            });
            setLinkedClientId(found.id);
          }
        }
      } catch (e: any) {
        Alert.alert("Error", e?.detail || "Failed to load data");
      } finally {
        setLoading(false);
      }
    })();
  }, [paramClientId]);

  const pickClient = (cli: any) => {
    setCustomer({
      name: cli.name || "", phone: cli.phone || "", whatsapp: cli.whatsapp || "",
      email: cli.email || "", address: cli.address || "", gstin: cli.gstin || "",
    });
    setLinkedClientId(cli.id);
    setSaveAsClient(false);
    setShowSavedClients(false);
    setClientSearch("");
  };

  const updateCustomer = (k: keyof Customer, v: string) => {
    setCustomer((c) => ({ ...c, [k]: v }));
    if (linkedClientId) setLinkedClientId(null);
  };

  const totals = useMemo(() => {
    let subtotal = 0, lineDiscount = 0, taxable = 0, cgst = 0, sgst = 0, igst = 0;
    const expanded = items.map((it) => {
      const lineAmount = it.quantity * it.unit_price;
      const lineDisc = (lineAmount * it.discount_percent) / 100;
      subtotal += lineAmount; lineDiscount += lineDisc;
      return { ...it, lineAmount, lineDisc, lineTaxable: lineAmount - lineDisc };
    });
    const afterLine = subtotal - lineDiscount;
    const oDisc = Math.max(0, parseFloat(overallDiscount) || 0);
    const overallDiscAmt = (afterLine * oDisc) / 100;
    const factor = afterLine > 0 ? (afterLine - overallDiscAmt) / afterLine : 1;
    for (const it of expanded) {
      const t = it.taxable ? it.lineTaxable * factor : 0;
      taxable += t;
      const g = (t * it.gst_percent) / 100;
      if (interstate) igst += g; else { cgst += g / 2; sgst += g / 2; }
    }
    const tax = cgst + sgst + igst;
    const raw = afterLine - overallDiscAmt + tax;
    const grand = roundOff ? Math.round(raw) : raw;
    return { subtotal, lineDiscount, overallDiscAmt, taxable, cgst, sgst, igst, tax, roundOff: roundOff ? grand - raw : 0, grand };
  }, [items, overallDiscount, interstate, roundOff]);

  const addServiceItem = (svc: any) => {
    setItems((arr) => [...arr, {
      service_id: svc.id, name: svc.name, description: svc.description || "",
      sac_code: svc.sac_code || "9987", unit: svc.unit || "Service",
      quantity: 1, unit_price: svc.price || 0,
      discount_percent: svc.default_discount_percent || 0,
      gst_percent: svc.gst_percent ?? 18, taxable: svc.taxable ?? true,
    }]);
    setShowServicePicker(false); setServiceSearch("");
  };

  const addCustomItem = () => {
    setItems((arr) => [...arr, {
      name: "Custom Item", description: "", sac_code: "9987", unit: "Service",
      quantity: 1, unit_price: 0, discount_percent: 0, gst_percent: settings.default_gst_percent || 18, taxable: true,
    }]);
    setShowServicePicker(false);
  };

  const updateItem = (idx: number, patch: Partial<LineItem>) => setItems((arr) => arr.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  const removeItem = (idx: number) => setItems((arr) => arr.filter((_, i) => i !== idx));

  const filteredClients = clients.filter((c) =>
    !clientSearch || (c.name || "").toLowerCase().includes(clientSearch.toLowerCase()) || (c.phone || "").includes(clientSearch)
  );
  const filteredServices = services.filter((s) =>
    !serviceSearch || (s.name || "").toLowerCase().includes(serviceSearch.toLowerCase())
  );

  const save = async (status: "draft" | "final") => {
    if (items.length === 0) { Alert.alert("No items", "Add at least one line item to the invoice."); return; }

    let clientId = linkedClientId;

    // If no linked client, optionally save the customer to the backend client list,
    // else create a "lightweight" client doc inline so the invoice has a customer to point at.
    if (!clientId) {
      const customerName = customer.name.trim() || "Walk-in Customer";
      try {
        const created = await api.createClient({
          name: customerName,
          phone: customer.phone || "",
          whatsapp: customer.whatsapp || customer.phone || "",
          email: customer.email || "",
          address: customer.address || "",
          gstin: customer.gstin || "",
          notes: saveAsClient ? "" : "Created from invoice",
        });
        clientId = created.id;
      } catch (e: any) {
        Alert.alert("Error", e?.detail || "Failed to save customer");
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        client_id: clientId!,
        items, overall_discount_percent: parseFloat(overallDiscount) || 0,
        is_interstate: interstate, notes, terms,
        payment_status: paymentStatus, payment_mode: paymentMode,
        amount_paid: parseFloat(amountPaid) || 0,
        due_date: dueDate || undefined,
        round_off_enabled: roundOff, status,
      };
      const created = await api.createInvoice(payload);
      router.replace(`/invoice/${created.id}`);
    } catch (e: any) {
      Alert.alert("Error", e?.detail || "Failed to save invoice");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <SafeAreaView style={[styles.container, styles.center]}><ActivityIndicator color={colors.primary} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.container} testID="invoice-builder-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} testID="back-btn"><Feather name="x" size={22} color={colors.textPrimary} /></TouchableOpacity>
          <Text style={styles.title}>New Invoice</Text>
          <TouchableOpacity onPress={() => save("draft")} testID="save-draft-btn" disabled={saving}>
            <Text style={styles.draftLink}>Save Draft</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 200 }} keyboardShouldPersistTaps="handled">
          {/* ─── Customer / Bill To ─── */}
          <SectionHeader icon="user" title="Bill To" right={
            <TouchableOpacity testID="pick-saved-client-btn" onPress={() => setShowSavedClients(true)} activeOpacity={0.7}>
              <Text style={styles.link}>Use saved client</Text>
            </TouchableOpacity>
          } />
          {linkedClientId && (
            <View style={styles.linkedBanner}>
              <Feather name="check-circle" size={14} color={colors.success} />
              <Text style={styles.linkedText}>Linked to saved client</Text>
              <TouchableOpacity testID="unlink-client-btn" onPress={() => setLinkedClientId(null)}>
                <Text style={styles.linkSmall}>Unlink</Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={styles.card}>
            <Field testID="cust-name" label="Customer Name (optional)" value={customer.name} onChangeText={(v: string) => updateCustomer("name", v)} placeholder="e.g. Mr. Rohan Patel" />
            <Row2>
              <Field testID="cust-phone" label="Phone" value={customer.phone} onChangeText={(v: string) => updateCustomer("phone", v)} placeholder="+91 9XXXXXXXXX" keyboardType="phone-pad" />
              <Field testID="cust-whatsapp" label="WhatsApp" value={customer.whatsapp} onChangeText={(v: string) => updateCustomer("whatsapp", v)} placeholder="If different" keyboardType="phone-pad" />
            </Row2>
            <Field testID="cust-address" label="Service / Billing Address" value={customer.address} onChangeText={(v: string) => updateCustomer("address", v)} placeholder="Flat, building, area, city" multiline />
            <Row2>
              <Field testID="cust-email" label="Email" value={customer.email} onChangeText={(v: string) => updateCustomer("email", v)} placeholder="optional@example.com" keyboardType="email-address" autoCapitalize="none" />
              <Field testID="cust-gstin" label="GSTIN" value={customer.gstin} onChangeText={(v: string) => updateCustomer("gstin", v.toUpperCase())} placeholder="If business" autoCapitalize="characters" />
            </Row2>
            {!linkedClientId && (
              <View style={[styles.switchRow, { marginTop: 6 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label2}>Save customer to client list</Text>
                  <Text style={styles.subdued}>Reuse for future invoices</Text>
                </View>
                <Switch
                  testID="save-as-client-switch"
                  value={saveAsClient}
                  onValueChange={setSaveAsClient}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#fff"
                />
              </View>
            )}
          </View>

          {/* ─── Items ─── */}
          <SectionHeader icon="layers" title={`Line Items (${items.length})`} right={
            <TouchableOpacity testID="add-item-btn" onPress={() => setShowServicePicker(true)} activeOpacity={0.7}>
              <Text style={styles.link}>+ Add Item</Text>
            </TouchableOpacity>
          } />
          {items.length === 0 ? (
            <TouchableOpacity onPress={() => setShowServicePicker(true)} style={styles.emptyItems} activeOpacity={0.85} testID="empty-add-item">
              <Feather name="plus-circle" size={24} color={colors.primary} />
              <Text style={styles.emptyItemsText}>Add your first service</Text>
            </TouchableOpacity>
          ) : items.map((it, idx) => (
            <View key={idx} style={styles.itemCard} testID={`item-card-${idx}`}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <TextInput
                  testID={`item-name-${idx}`}
                  value={it.name}
                  onChangeText={(v) => updateItem(idx, { name: v })}
                  style={styles.itemName}
                  placeholder="Item name"
                  placeholderTextColor={colors.textTertiary}
                />
                <TouchableOpacity onPress={() => removeItem(idx)} testID={`item-remove-${idx}`}>
                  <Feather name="trash-2" size={16} color={colors.error} />
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                <SmallField testID={`item-qty-${idx}`} label="Qty" value={String(it.quantity)} onChangeText={(v) => updateItem(idx, { quantity: parseFloat(v) || 0 })} keyboardType="decimal-pad" />
                <SmallField testID={`item-rate-${idx}`} label="Rate" value={String(it.unit_price)} onChangeText={(v) => updateItem(idx, { unit_price: parseFloat(v) || 0 })} keyboardType="decimal-pad" />
                <SmallField testID={`item-discount-${idx}`} label="Disc %" value={String(it.discount_percent)} onChangeText={(v) => updateItem(idx, { discount_percent: parseFloat(v) || 0 })} keyboardType="decimal-pad" />
                <SmallField testID={`item-gst-${idx}`} label="GST %" value={String(it.gst_percent)} onChangeText={(v) => updateItem(idx, { gst_percent: parseFloat(v) || 0 })} keyboardType="decimal-pad" />
              </View>
              <View style={styles.itemFooter}>
                <Text style={styles.itemTotal}>Amount: {formatINR(it.quantity * it.unit_price * (1 - it.discount_percent / 100))}</Text>
              </View>
            </View>
          ))}

          {/* ─── Tax & discount ─── */}
          <SectionHeader icon="percent" title="Tax & Discount" />
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View>
                <Text style={styles.label2}>Interstate (IGST)</Text>
                <Text style={styles.subdued}>If client is from a different state</Text>
              </View>
              <Switch testID="interstate-switch" value={interstate} onValueChange={setInterstate}
                trackColor={{ false: colors.border, true: colors.primary }} thumbColor="#fff" />
            </View>
            <View style={[styles.switchRow, { marginTop: 8 }]}>
              <View>
                <Text style={styles.label2}>Round Off</Text>
                <Text style={styles.subdued}>Round grand total to nearest rupee</Text>
              </View>
              <Switch testID="round-off-switch" value={roundOff} onValueChange={setRoundOff}
                trackColor={{ false: colors.border, true: colors.primary }} thumbColor="#fff" />
            </View>
            <View style={{ marginTop: spacing.base }}>
              <Text style={styles.label2}>Overall Discount %</Text>
              <TextInput testID="overall-discount-input" value={overallDiscount} onChangeText={setOverallDiscount}
                keyboardType="decimal-pad" style={styles.input} placeholder="0" placeholderTextColor={colors.textTertiary} />
            </View>
          </View>

          {/* ─── Payment ─── */}
          <SectionHeader icon="credit-card" title="Payment" />
          <View style={styles.card}>
            <Text style={styles.label2}>Payment Status</Text>
            <View style={styles.statusRow}>
              {(["pending", "paid", "partial"] as const).map((s) => (
                <TouchableOpacity key={s} testID={`payment-status-${s}`}
                  style={[styles.statusBtn, paymentStatus === s && styles.statusBtnActive]}
                  onPress={() => setPaymentStatus(s)} activeOpacity={0.7}>
                  <Text style={[styles.statusBtnText, paymentStatus === s && styles.statusBtnTextActive]}>{s.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Row2>
              <Field testID="payment-mode-input" label="Payment Mode" value={paymentMode} onChangeText={setPaymentMode} placeholder="Cash / UPI / Bank" />
              <Field testID="amount-paid-input" label="Amount Paid (₹)" value={amountPaid} onChangeText={setAmountPaid} keyboardType="decimal-pad" placeholder="0" />
            </Row2>
            <Field testID="due-date-input" label="Due Date (YYYY-MM-DD)" value={dueDate} onChangeText={setDueDate} placeholder="2026-12-31" />
          </View>

          {/* ─── Notes & Terms ─── */}
          <SectionHeader icon="file-text" title="Notes & Terms" />
          <View style={styles.card}>
            <Field testID="notes-input" label="Notes (visible on invoice)" value={notes} onChangeText={setNotes} multiline />
            <Field testID="terms-input" label="Terms & Conditions" value={terms} onChangeText={setTerms} multiline />
          </View>

          {/* ─── Totals preview ─── */}
          <View style={styles.totalsCard}>
            <Text style={styles.totalsTitle}>Live Preview</Text>
            <SumRow label="Subtotal" value={formatINR(totals.subtotal)} />
            <SumRow label="Line Discount" value={formatINR(totals.lineDiscount)} />
            <SumRow label="Overall Discount" value={formatINR(totals.overallDiscAmt)} />
            <SumRow label="Taxable" value={formatINR(totals.taxable)} />
            {interstate ? <SumRow label="IGST" value={formatINR(totals.igst)} /> : (
              <>
                <SumRow label="CGST" value={formatINR(totals.cgst)} />
                <SumRow label="SGST" value={formatINR(totals.sgst)} />
              </>
            )}
            {!!totals.roundOff && <SumRow label="Round Off" value={formatINR(totals.roundOff)} />}
            <View style={styles.grandRow}>
              <Text style={styles.grandLabel}>Grand Total</Text>
              <Text testID="builder-grand-total" style={styles.grandValue}>{formatINR(totals.grand)}</Text>
            </View>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <View style={{ flex: 1 }}>
            <Text style={styles.footerLabel}>Total</Text>
            <Text style={styles.footerTotal}>{formatINR(totals.grand)}</Text>
          </View>
          <TouchableOpacity testID="create-invoice-final-btn" style={[styles.btn, saving && { opacity: 0.7 }]}
            onPress={() => save("final")} disabled={saving} activeOpacity={0.85}>
            {saving ? <ActivityIndicator color="#fff" /> : (
              <>
                <Text style={styles.btnText}>Create Invoice</Text>
                <Feather name="arrow-right" size={18} color="#fff" />
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Saved-client picker */}
        <Modal visible={showSavedClients} animationType="slide" presentationStyle="pageSheet">
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowSavedClients(false)} testID="close-client-picker"><Feather name="x" size={22} color={colors.textPrimary} /></TouchableOpacity>
              <Text style={styles.modalTitle}>Pick Saved Client</Text>
              <View style={{ width: 22 }} />
            </View>
            <View style={styles.searchWrap}>
              <Feather name="search" size={16} color={colors.textTertiary} />
              <TextInput value={clientSearch} onChangeText={setClientSearch} placeholder="Search saved clients" placeholderTextColor={colors.textTertiary} style={styles.searchInput} />
            </View>
            <FlatList
              data={filteredClients}
              keyExtractor={(i) => i.id}
              contentContainerStyle={{ padding: spacing.lg }}
              renderItem={({ item }) => (
                <TouchableOpacity testID={`pick-client-${item.id}`} style={styles.pickRow} onPress={() => pickClient(item)} activeOpacity={0.85}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{(item.name || "?").slice(0, 1).toUpperCase()}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickName}>{item.name}</Text>
                    <Text style={styles.pickMeta}>{item.phone || "—"}{item.gstin ? ` • ${item.gstin}` : ""}</Text>
                  </View>
                  <Feather name="chevron-right" size={16} color={colors.textTertiary} />
                </TouchableOpacity>
              )}
              ListEmptyComponent={<Text style={{ textAlign: "center", color: colors.textTertiary, marginTop: 30 }}>No saved clients. Just fill the form above.</Text>}
            />
          </SafeAreaView>
        </Modal>

        {/* Service picker */}
        <Modal visible={showServicePicker} animationType="slide" presentationStyle="pageSheet">
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowServicePicker(false)} testID="close-service-picker"><Feather name="x" size={22} color={colors.textPrimary} /></TouchableOpacity>
              <Text style={styles.modalTitle}>Add Service</Text>
              <TouchableOpacity onPress={addCustomItem} testID="add-custom-item">
                <Text style={{ color: colors.primary, fontWeight: "700" }}>+ Custom</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.searchWrap}>
              <Feather name="search" size={16} color={colors.textTertiary} />
              <TextInput value={serviceSearch} onChangeText={setServiceSearch} placeholder="Search services" placeholderTextColor={colors.textTertiary} style={styles.searchInput} />
            </View>
            <FlatList
              data={filteredServices}
              keyExtractor={(i) => i.id}
              contentContainerStyle={{ padding: spacing.lg }}
              renderItem={({ item }) => (
                <TouchableOpacity testID={`pick-service-${item.id}`} style={styles.pickRow} onPress={() => addServiceItem(item)} activeOpacity={0.85}>
                  <View style={[styles.avatar, { backgroundColor: colors.primaryLight }]}>
                    <Feather name="layers" size={16} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.pickMeta}>{formatINR(item.price)} • GST {item.gst_percent}%</Text>
                  </View>
                  <Feather name="plus-circle" size={20} color={colors.primary} />
                </TouchableOpacity>
              )}
            />
          </SafeAreaView>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function SectionHeader({ icon, title, right }: any) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionIcon}><Feather name={icon} size={14} color={colors.primary} /></View>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

function Row2({ children }: any) {
  return <View style={{ flexDirection: "row", gap: 10 }}>{children}</View>;
}

function SumRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
      <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: colors.textPrimary, fontWeight: "600", fontSize: 13 }}>{value}</Text>
    </View>
  );
}

function Field({ label, ...rest }: any) {
  return (
    <View style={{ flex: 1, marginBottom: 12 }}>
      <Text style={styles.label2}>{label}</Text>
      <TextInput
        {...rest}
        placeholderTextColor={colors.textTertiary}
        style={[styles.input, rest.multiline && { minHeight: 60, textAlignVertical: "top" }]}
      />
    </View>
  );
}

function SmallField({ label, ...rest }: any) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={smallStyles.label}>{label}</Text>
      <TextInput {...rest} style={smallStyles.input} placeholderTextColor={colors.textTertiary} />
    </View>
  );
}

const smallStyles = StyleSheet.create({
  label: { fontSize: 10, color: colors.textTertiary, marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 8, color: colors.textPrimary, textAlign: "center", fontWeight: "600" },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  draftLink: { color: colors.primary, fontWeight: "600" },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.lg, marginBottom: 10 },
  sectionIcon: { width: 28, height: 28, borderRadius: 10, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: colors.textPrimary, textTransform: "uppercase", letterSpacing: 0.6 },
  link: { color: colors.primary, fontWeight: "700", fontSize: 12 },
  linkSmall: { color: colors.error, fontSize: 11, fontWeight: "700" },
  linkedBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.successBg, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, alignSelf: "flex-start", marginBottom: 8 },
  linkedText: { color: colors.successText, fontSize: 12, fontWeight: "600" },
  label2: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6, letterSpacing: 0.6, textTransform: "uppercase" },
  card: { backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: spacing.base, borderWidth: 1, borderColor: colors.borderLight, ...shadows.sm },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  subdued: { color: colors.textTertiary, fontSize: 11, marginTop: 2 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, color: colors.textPrimary, fontSize: 14 },
  emptyItems: { alignItems: "center", padding: 24, gap: 8, backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border },
  emptyItemsText: { color: colors.primary, fontWeight: "700" },
  itemCard: { backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: colors.borderLight, ...shadows.sm },
  itemName: { fontSize: 15, fontWeight: "700", color: colors.textPrimary, flex: 1 },
  itemFooter: { marginTop: 8 },
  itemTotal: { color: colors.primary, fontWeight: "700", fontSize: 13, textAlign: "right" },
  statusRow: { flexDirection: "row", gap: 8, marginTop: 4, marginBottom: 12 },
  statusBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: "center", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  statusBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  statusBtnText: { fontSize: 11, fontWeight: "700", color: colors.textSecondary },
  statusBtnTextActive: { color: "#fff" },
  totalsCard: { backgroundColor: colors.yellowLight, borderRadius: radius.lg, padding: spacing.base, marginTop: spacing.lg, borderWidth: 1, borderColor: colors.yellow + "60", borderLeftWidth: 4, borderLeftColor: colors.yellow },
  totalsTitle: { fontSize: 11, fontWeight: "700", color: colors.yellowDark, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6 },
  grandRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.yellow + "60", alignItems: "center" },
  grandLabel: { color: colors.yellowDark, fontWeight: "700" },
  grandValue: { color: colors.primaryDark, fontWeight: "800", fontSize: 22 },
  footer: { flexDirection: "row", alignItems: "center", gap: 12, padding: spacing.lg, backgroundColor: colors.surfaceElevated, borderTopWidth: 1, borderTopColor: colors.borderLight },
  footerLabel: { color: colors.textTertiary, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.6 },
  footerTotal: { color: colors.textPrimary, fontWeight: "800", fontSize: 20 },
  btn: { backgroundColor: colors.primary, paddingHorizontal: 18, paddingVertical: 14, borderRadius: radius.md, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 2, borderColor: colors.yellow, ...shadows.lg },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  modalContainer: { flex: 1, backgroundColor: colors.surface },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.base, backgroundColor: colors.surfaceElevated, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  modalTitle: { fontSize: 17, fontWeight: "700", color: colors.textPrimary },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.surfaceElevated, marginHorizontal: spacing.lg, marginTop: spacing.base, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.textPrimary },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surfaceElevated, borderRadius: radius.md, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.borderLight },
  pickName: { color: colors.textPrimary, fontWeight: "700" },
  pickMeta: { color: colors.textTertiary, fontSize: 12, marginTop: 2 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.primary, fontWeight: "700" },
});
