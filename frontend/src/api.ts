import { storage } from "@/src/utils/storage";

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = "rab_auth_token";

let inMemoryToken: string | null = null;

export async function setAuthToken(token: string | null) {
  inMemoryToken = token;
  if (token) await storage.secureSet(TOKEN_KEY, token);
  else await storage.secureRemove(TOKEN_KEY);
}

export async function loadAuthToken(): Promise<string | null> {
  if (inMemoryToken) return inMemoryToken;
  const t = await storage.secureGet<string>(TOKEN_KEY, "");
  if (t && typeof t === "string") {
    inMemoryToken = t;
    return t;
  }
  return null;
}

export async function clearAuthToken() {
  inMemoryToken = null;
  await storage.secureRemove(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  detail: string;
  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

async function request<T = any>(
  path: string,
  options: { method?: string; body?: any; auth?: boolean } = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = options;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) {
    const token = await loadAuthToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  const url = `${BASE_URL}/api${path}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get("content-type") || "";
  const parsed = ct.includes("application/json") ? await res.json().catch(() => ({})) : await res.text();
  if (!res.ok) {
    const detail = typeof parsed === "object" && parsed?.detail ? parsed.detail : `Request failed (${res.status})`;
    throw new ApiError(res.status, String(detail));
  }
  return parsed as T;
}

export const api = {
  // Auth
  verifyPin: (pin: string) => request<{ success: boolean; pin_token: string }>("/auth/verify-pin", { method: "POST", body: { pin }, auth: false }),
  login: (username: string, password: string) =>
    request<{ access_token: string; expires_in: number; has_signature: boolean }>("/auth/login", { method: "POST", body: { username, password }, auth: false }),
  me: () => request<{ username: string; has_signature: boolean }>("/auth/me"),
  saveSignature: (payload: { type: "drawn" | "uploaded"; paths?: string[]; image_base64?: string; width?: number; height?: number }) =>
    request<{ success: boolean }>("/auth/signature", { method: "POST", body: payload }),
  getSignature: () => request<{ has_signature: boolean; signature: any }>("/auth/signature"),
  deleteSignature: () => request<{ success: boolean }>("/auth/signature", { method: "DELETE" }),
  changePin: (current_pin: string, new_pin: string) => request("/auth/change-pin", { method: "POST", body: { current_pin, new_pin } }),
  changePassword: (current_password: string, new_password: string) =>
    request("/auth/change-password", { method: "POST", body: { current_password, new_password } }),

  // Settings
  getSettings: () => request<any>("/settings"),
  updateSettings: (data: any) => request<any>("/settings", { method: "PUT", body: data }),

  // Clients
  listClients: (q?: string) => request<any[]>(`/clients${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  createClient: (data: any) => request<any>("/clients", { method: "POST", body: data }),
  getClient: (id: string) => request<any>(`/clients/${id}`),
  updateClient: (id: string, data: any) => request<any>(`/clients/${id}`, { method: "PUT", body: data }),
  deleteClient: (id: string) => request<any>(`/clients/${id}`, { method: "DELETE" }),
  clientInvoices: (id: string) => request<{ invoices: any[]; totals: any }>(`/clients/${id}/invoices`),

  // Services
  listServices: (activeOnly = false) => request<any[]>(`/services${activeOnly ? "?active_only=true" : ""}`),
  createService: (data: any) => request<any>("/services", { method: "POST", body: data }),
  updateService: (id: string, data: any) => request<any>(`/services/${id}`, { method: "PUT", body: data }),
  deleteService: (id: string) => request<any>(`/services/${id}`, { method: "DELETE" }),

  // Invoices
  listInvoices: (params: Record<string, string | undefined> = {}) => {
    const qs = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`)
      .join("&");
    return request<any[]>(`/invoices${qs ? `?${qs}` : ""}`);
  },
  createInvoice: (data: any) => request<any>("/invoices", { method: "POST", body: data }),
  getInvoice: (id: string) => request<any>(`/invoices/${id}`),
  updateInvoice: (id: string, data: any) => request<any>(`/invoices/${id}`, { method: "PUT", body: data }),
  deleteInvoice: (id: string) => request<any>(`/invoices/${id}`, { method: "DELETE" }),
  duplicateInvoice: (id: string) => request<any>(`/invoices/${id}/duplicate`, { method: "POST" }),
  invoiceHtml: (id: string) => request<{ html: string; filename: string }>(`/invoices/${id}/html`),
  logShare: (id: string, body: { channel: string; message: string; to: string }) =>
    request(`/invoices/${id}/share-log`, { method: "POST", body }),

  // Dashboard & reports
  dashboard: () => request<any>("/dashboard/stats"),
  reports: (start?: string, end?: string) => {
    const qs = [start && `start_date=${start}`, end && `end_date=${end}`].filter(Boolean).join("&");
    return request<any>(`/reports/summary${qs ? `?${qs}` : ""}`);
  },
};

export { BASE_URL };
