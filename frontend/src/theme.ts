// Premium light theme constants for RAB Invoice Maker
export const colors = {
  background: "#FFFFFF",
  surface: "#F8FAFC",
  surfaceElevated: "#FFFFFF",
  primary: "#0369A1",
  primaryLight: "#E0F2FE",
  primaryDark: "#075985",
  accent: "#06B6D4",
  // Yellow accent inspired by the logo's hard hats
  yellow: "#FBBF24",
  yellowDark: "#D97706",
  yellowLight: "#FEF3C7",
  textPrimary: "#0F172A",
  textSecondary: "#64748B",
  textTertiary: "#94A3B8",
  border: "#E2E8F0",
  borderLight: "#F1F5F9",
  success: "#10B981",
  successBg: "#D1FAE5",
  successText: "#065F46",
  warning: "#F59E0B",
  warningBg: "#FEF3C7",
  warningText: "#92400E",
  error: "#EF4444",
  errorBg: "#FEE2E2",
  errorText: "#991B1B",
};

export const LOGO_URL = "https://customer-assets.emergentagent.com/job_invoicehub-rab/artifacts/jrg137dn_logo.png";

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };
export const spacing = { xs: 4, sm: 8, md: 12, base: 16, lg: 20, xl: 24, xxl: 32 };

export const shadows = {
  sm: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  md: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
  },
  lg: {
    shadowColor: "#0369A1",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
};

export function formatINR(n: number | string | undefined | null): string {
  const v = typeof n === "string" ? parseFloat(n) : (n ?? 0);
  if (Number.isNaN(v)) return "0.00";
  const neg = v < 0;
  const abs = Math.abs(v);
  const integer = Math.floor(abs).toString();
  const decimal = abs.toFixed(2).split(".")[1];
  let grouped = integer;
  if (integer.length > 3) {
    const last3 = integer.slice(-3);
    const rest = integer.slice(0, -3);
    const parts: string[] = [];
    let r = rest;
    while (r.length > 2) {
      parts.unshift(r.slice(-2));
      r = r.slice(0, -2);
    }
    if (r) parts.unshift(r);
    grouped = parts.join(",") + "," + last3;
  }
  return (neg ? "-" : "") + "₹" + grouped + "." + decimal;
}
