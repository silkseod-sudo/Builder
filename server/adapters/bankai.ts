export interface BankAIConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  maxRetries: number;
}

export interface BankAIChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface BankAICompletionResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  modelUsed: string;
  raw?: unknown;
}

export interface BankAIQuotaResult {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

export function validateExternalHttpsUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Format URL tidak valid.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("URL provider harus menggunakan HTTP atau HTTPS.");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "169.254.169.254" ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error("Alamat host internal/privat tidak diizinkan.");
  }
  return parsed.toString().replace(/\/+$/, "");
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(5000, timeoutMs));
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks remaining BankAI quota via GET /api/v1/quota (documented at bankai.web.id/docs).
 */
export async function checkBankAIQuota(config: BankAIConfig): Promise<BankAIQuotaResult> {
  if (!config.apiKey.trim()) {
    return { ok: false, error: "API Key BankAI belum dikonfigurasi." };
  }
  try {
    const base = validateExternalHttpsUrl(config.baseUrl);
    const res = await fetchWithTimeout(
      `${base}/v1/quota`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          Accept: "application/json",
        },
      },
      Math.min(config.timeoutMs, 15000)
    );
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return { ok: false, error: `Respons BankAI bukan JSON valid (HTTP ${res.status}).` };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: String(json.error || json.message || `BankAI HTTP ${res.status}`),
      };
    }
    return { ok: true, data: json };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal terhubung ke BankAI.";
    return { ok: false, error: message };
  }
}

/**
 * Optionally fetches models if the configured provider supports GET /v1/models.
 */
export async function fetchBankAIModels(
  config: BankAIConfig
): Promise<{ ok: boolean; models?: { id: string; ownedBy?: string }[]; error?: string }> {
  if (!config.apiKey.trim()) {
    return { ok: false, error: "API Key BankAI belum dikonfigurasi." };
  }
  try {
    const base = validateExternalHttpsUrl(config.baseUrl);
    const res = await fetchWithTimeout(
      `${base}/v1/models`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          Accept: "application/json",
        },
      },
      12000
    );
    if (!res.ok) {
      return {
        ok: false,
        error: `Endpoint daftar model mengembalikan HTTP ${res.status}. Tambahkan model secara manual jika diperlukan.`,
      };
    }
    const json = (await res.json()) as { data?: Array<{ id?: string; owned_by?: string }> };
    const list = Array.isArray(json.data)
      ? json.data
          .filter((item) => typeof item.id === "string" && item.id.trim().length > 0)
          .map((item) => ({ id: item.id!.trim(), ownedBy: item.owned_by }))
      : [];
    return { ok: true, models: list };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal mengambil daftar model.";
    return { ok: false, error: msg };
  }
}

/**
 * Calls POST /chat/completions on BankAI (OpenAI-compatible) with retry and token usage extraction.
 */
export async function callBankAIChatCompletion(
  config: BankAIConfig,
  model: string,
  messages: BankAIChatMessage[],
  jsonMode = false
): Promise<BankAICompletionResult> {
  if (!config.apiKey.trim()) {
    throw new Error("API Key BankAI belum dikonfigurasi oleh admin.");
  }
  const base = validateExternalHttpsUrl(config.baseUrl);
  const endpoint = `${base}/chat/completions`;
  const maxAttempts = Math.max(1, Math.min(3, config.maxRetries + 1));

  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const payload: Record<string, unknown> = {
        model,
        messages,
      };
      if (jsonMode) {
        payload.response_format = { type: "json_object" };
      }

      const res = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify(payload),
        },
        config.timeoutMs
      );

      const rawText = await res.text();
      if (!res.ok) {
        // Retry only on transient 429 or 5xx responses
        if ((res.status === 429 || res.status >= 500) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, attempt * 800));
          continue;
        }
        throw new Error(`BankAI HTTP ${res.status}: ${rawText.slice(0, 260)}`);
      }

      const data = JSON.parse(rawText) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const text = data.choices?.[0]?.message?.content ?? "";
      if (!text.trim()) {
        throw new Error("BankAI mengembalikan respons kosong.");
      }

      const inputTokens =
        typeof data.usage?.prompt_tokens === "number"
          ? data.usage.prompt_tokens
          : Math.ceil(messages.map((m) => m.content).join(" ").length / 4);
      const outputTokens =
        typeof data.usage?.completion_tokens === "number"
          ? data.usage.completion_tokens
          : Math.ceil(text.length / 4);

      return {
        text,
        inputTokens,
        outputTokens,
        modelUsed: data.model || model,
        raw: data,
      };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error("Koneksi ke BankAI gagal.");
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 800));
      }
    }
  }

  throw lastError ?? new Error("BankAI tidak merespons setelah percobaan ulang.");
}
