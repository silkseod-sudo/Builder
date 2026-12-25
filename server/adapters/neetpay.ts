import crypto from "node:crypto";
import { safeEqualHex } from "../crypto.ts";
import { validateExternalHttpsUrl } from "./bankai.ts";

export interface PaymentCreateInput {
  orderId: string;
  amount: number;
  customerName: string;
  customerPhone?: string;
  description?: string;
}

export interface PaymentCreateResult {
  ok: boolean;
  providerTxId?: string;
  paymentUrl?: string;
  qrString?: string;
  rawStatus?: string;
  error?: string;
  httpStatus?: number;
}

export interface NeetPayConfig {
  apiUrl: string;
  apiKey: string;
  webhookSecret: string;
}

export interface PaymentGatewayAdapter {
  createTransaction(input: PaymentCreateInput): Promise<PaymentCreateResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean;
  testConnection(): Promise<{ ok: boolean; message: string }>;
}

/**
 * Adapter for NeetPay REST API (verified endpoint: POST https://api.neetpay.web.id/v1/transactions
 * with X-API-KEY header; webhook event: transaction.paid).
 */
export function createNeetPayAdapter(config: NeetPayConfig): PaymentGatewayAdapter {
  return {
    async createTransaction(input: PaymentCreateInput): Promise<PaymentCreateResult> {
      if (!config.apiKey.trim()) {
        return {
          ok: false,
          error:
            "Payment gateway NeetPay belum dikonfigurasi. Admin harus menambahkan API Key NeetPay terlebih dahulu di /admin.",
          httpStatus: 503,
        };
      }
      try {
        const base = validateExternalHttpsUrl(config.apiUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          const res = await fetch(`${base}/transactions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-API-KEY": config.apiKey,
            },
            body: JSON.stringify({
              orderId: input.orderId,
              amount: Math.round(input.amount),
              customerName: input.customerName || "Pelanggan",
              customerPhone: input.customerPhone || "080000000000",
            }),
            signal: controller.signal,
          });
          const rawText = await res.text();
          let data: Record<string, unknown> = {};
          try {
            data = JSON.parse(rawText) as Record<string, unknown>;
          } catch {
            return {
              ok: false,
              error: `Respons NeetPay tidak valid (HTTP ${res.status}).`,
              httpStatus: 502,
            };
          }
          if (!res.ok) {
            return {
              ok: false,
              error: String(
                data.message || data.error || `Gagal membuat transaksi NeetPay (HTTP ${res.status}).`
              ),
              httpStatus: res.status >= 400 && res.status < 500 ? res.status : 502,
            };
          }

          const nested = (data.data && typeof data.data === "object"
            ? data.data
            : data) as Record<string, unknown>;

          return {
            ok: true,
            providerTxId: String(nested.id || nested.transactionId || nested.reference || input.orderId),
            paymentUrl:
              typeof nested.paymentUrl === "string"
                ? nested.paymentUrl
                : typeof nested.checkoutUrl === "string"
                  ? nested.checkoutUrl
                  : typeof nested.url === "string"
                    ? nested.url
                    : undefined,
            qrString:
              typeof nested.qrString === "string"
                ? nested.qrString
                : typeof nested.qris === "string"
                  ? nested.qris
                  : undefined,
            rawStatus: typeof nested.status === "string" ? nested.status : "pending",
          };
        } finally {
          clearTimeout(timer);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Gagal menghubungi NeetPay.";
        return { ok: false, error: message, httpStatus: 502 };
      }
    },

    verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
      if (!config.webhookSecret.trim() || !signatureHeader.trim()) {
        return false;
      }
      const cleanedSig = signatureHeader.trim().replace(/^sha256=/i, "");
      const expected = crypto
        .createHmac("sha256", config.webhookSecret)
        .update(rawBody, "utf8")
        .digest("hex");
      return safeEqualHex(cleanedSig, expected);
    },

    async testConnection(): Promise<{ ok: boolean; message: string }> {
      if (!config.apiKey.trim()) {
        return { ok: false, message: "API Key NeetPay belum diisi." };
      }
      try {
        const base = validateExternalHttpsUrl(config.apiUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          const res = await fetch(`${base}/health`, {
            method: "GET",
            headers: { "X-API-KEY": config.apiKey },
            signal: controller.signal,
          });
          if (res.ok) {
            return { ok: true, message: "Koneksi ke NeetPay berhasil diverifikasi." };
          }
          return {
            ok: false,
            message: `Server NeetPay merespons HTTP ${res.status}. Periksa URL API dan kredensial sesuai dokumentasi resmi NeetPay.`,
          };
        } finally {
          clearTimeout(timer);
        }
      } catch (err: unknown) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : "Gagal menghubungi server NeetPay.",
        };
      }
    },
  };
}
