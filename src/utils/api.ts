// In-memory session token holder (never stored in localStorage/sessionStorage).
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export async function apiFetch<T = Record<string, unknown>>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (memoryToken) {
    headers.set("Authorization", `Bearer ${memoryToken}`);
  }
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { error: `HTTP ${res.status}` };
  }
  if (!res.ok) {
    throw new Error(String(data.error || `Request gagal (HTTP ${res.status})`));
  }
  return data as T;
}

export function formatIdr(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}

export function formatCredits(amount: number): string {
  return Math.round(amount).toLocaleString("id-ID");
}

export function formatDateTime(ts?: number | null): string {
  if (!ts) return "-";
  return new Date(ts).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
