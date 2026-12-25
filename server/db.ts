import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { encryptSecret, maskSecret, newId } from "./crypto.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, "..", "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.SQLITE_DB_PATH || path.join(dataDir, "vibracode.sqlite");
export const db = new DatabaseSync(dbPath);

db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA busy_timeout = 5000;");

export type UserRole =
  | "user"
  | "moderator"
  | "support_admin"
  | "finance_admin"
  | "admin"
  | "super_admin";

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      status TEXT NOT NULL DEFAULT 'active',
      daily_limit_credits INTEGER NOT NULL DEFAULT 250000,
      monthly_limit_credits INTEGER NOT NULL DEFAULT 2500000,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      last_login_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wallets (
      user_id TEXT PRIMARY KEY,
      balance_credits REAL NOT NULL DEFAULT 0,
      promo_credits REAL NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      amount_credits REAL NOT NULL,
      balance_after REAL NOT NULL,
      idempotency_key TEXT UNIQUE,
      ref_type TEXT,
      ref_id TEXT,
      description TEXT NOT NULL,
      created_by TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_wallet_tx_user_time
      ON wallet_transactions(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS ai_providers (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      base_url TEXT NOT NULL,
      api_key_enc TEXT NOT NULL DEFAULT '',
      api_key_masked TEXT NOT NULL DEFAULT '',
      is_enabled INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      timeout_ms INTEGER NOT NULL DEFAULT 45000,
      max_retries INTEGER NOT NULL DEFAULT 2,
      health_status TEXT NOT NULL DEFAULT 'unknown',
      last_checked_at INTEGER,
      last_error TEXT,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_models (
      id TEXT PRIMARY KEY,
      provider_slug TEXT NOT NULL,
      model_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'coding',
      input_price_per_1k REAL NOT NULL DEFAULT 2,
      output_price_per_1k REAL NOT NULL DEFAULT 6,
      provider_input_cost_per_1k REAL NOT NULL DEFAULT 1,
      provider_output_cost_per_1k REAL NOT NULL DEFAULT 3,
      fixed_fee_credits REAL NOT NULL DEFAULT 100,
      max_tokens INTEGER NOT NULL DEFAULT 8192,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      UNIQUE(provider_slug, model_id)
    );

    CREATE TABLE IF NOT EXISTS ai_requests (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      project_id TEXT,
      provider_slug TEXT NOT NULL,
      model_id TEXT NOT NULL,
      prompt_preview TEXT NOT NULL,
      status TEXT NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      provider_cost_idr REAL NOT NULL DEFAULT 0,
      billed_credits REAL NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_ai_req_user_time ON ai_requests(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ai_req_created ON ai_requests(created_at DESC);

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      bundle_id TEXT NOT NULL,
      description TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'ios',
      accent_color TEXT NOT NULL DEFAULT '#3B82F6',
      preview_html TEXT NOT NULL,
      files_json TEXT NOT NULL DEFAULT '[]',
      current_snapshot_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS project_versions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      label TEXT NOT NULL,
      preview_html TEXT NOT NULL,
      files_json TEXT NOT NULL,
      changed_files_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS project_messages (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      changed_files_json TEXT NOT NULL DEFAULT '[]',
      snapshot_id TEXT,
      error INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS credit_packages (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      price_idr INTEGER NOT NULL,
      credits INTEGER NOT NULL,
      bonus_credits INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      monthly_price_idr INTEGER NOT NULL,
      yearly_price_idr INTEGER NOT NULL,
      monthly_credits INTEGER NOT NULL,
      max_projects INTEGER NOT NULL,
      features_json TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      plan_code TEXT NOT NULL,
      billing_cycle TEXT NOT NULL DEFAULT 'monthly',
      status TEXT NOT NULL DEFAULT 'active',
      starts_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      discount_type TEXT NOT NULL DEFAULT 'percent',
      discount_value REAL NOT NULL DEFAULT 0,
      bonus_credits INTEGER NOT NULL DEFAULT 0,
      max_uses INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS topup_orders (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      package_id TEXT,
      package_name TEXT NOT NULL,
      amount_idr INTEGER NOT NULL,
      discount_idr INTEGER NOT NULL DEFAULT 0,
      admin_fee_idr INTEGER NOT NULL DEFAULT 0,
      total_idr INTEGER NOT NULL,
      credits_to_add INTEGER NOT NULL,
      coupon_code TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      payment_url TEXT,
      qr_string TEXT,
      provider_tx_id TEXT,
      expires_at INTEGER NOT NULL,
      paid_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payment_webhook_events (
      id TEXT PRIMARY KEY,
      event_key TEXT NOT NULL UNIQUE,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL,
      order_id TEXT,
      signature_valid INTEGER NOT NULL DEFAULT 0,
      processed INTEGER NOT NULL DEFAULT 0,
      payload_summary TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_settings (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL UNIQUE,
      is_enabled INTEGER NOT NULL DEFAULT 0,
      api_url TEXT NOT NULL,
      api_key_enc TEXT NOT NULL DEFAULT '',
      api_key_masked TEXT NOT NULL DEFAULT '',
      webhook_secret_enc TEXT NOT NULL DEFAULT '',
      webhook_secret_masked TEXT NOT NULL DEFAULT '',
      currency TEXT NOT NULL DEFAULT 'IDR',
      min_topup_idr INTEGER NOT NULL DEFAULT 10000,
      max_topup_idr INTEGER NOT NULL DEFAULT 10000000,
      expiry_minutes INTEGER NOT NULL DEFAULT 60,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      last_used_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'open',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_id TEXT,
      admin_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  seedInitialCatalog();
}

function seedInitialCatalog(): void {
  const now = Date.now();

  // Credit packages (exact table from requirements)
  const pkgCount = (db.prepare("SELECT COUNT(*) as c FROM credit_packages").get() as { c: number }).c;
  if (pkgCount === 0) {
    const insertPkg = db.prepare(`
      INSERT INTO credit_packages (id, code, name, price_idr, credits, bonus_credits, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const pkgs: [string, string, number, number, number, number][] = [
      ["mini", "Mini", 10000, 10000, 0, 1],
      ["basic", "Basic", 25000, 25000, 2500, 2],
      ["standard", "Standard", 50000, 50000, 7500, 3],
      ["pro", "Pro", 100000, 100000, 20000, 4],
      ["premium", "Premium", 250000, 250000, 65000, 5],
      ["ultimate", "Ultimate", 500000, 500000, 150000, 6],
    ];
    for (const [code, name, price, credits, bonus, order] of pkgs) {
      insertPkg.run(newId("pkg"), code, name, price, credits, bonus, order);
    }
  }

  // Subscription plans
  const planCount = (db.prepare("SELECT COUNT(*) as c FROM subscription_plans").get() as { c: number }).c;
  if (planCount === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO subscription_plans
      (id, code, name, description, monthly_price_idr, yearly_price_idr, monthly_credits, max_projects, features_json, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const plans = [
      {
        code: "free",
        name: "Free",
        description: "Cocok untuk eksplorasi awal dan prototipe cepat.",
        monthly: 0,
        yearly: 0,
        credits: 5000,
        maxProjects: 3,
        features: ["Akses model AI dasar", "Maksimal 3 proyek", "Live preview iOS, Android & Web", "Ekspor HTML mandiri"],
        order: 1,
      },
      {
        code: "starter",
        name: "Starter",
        description: "Untuk indie builder yang aktif membangun aplikasi.",
        monthly: 49000,
        yearly: 490000,
        credits: 60000,
        maxProjects: 15,
        features: ["60.000 kredit AI / bulan", "Maksimal 15 proyek", "Akses model Coding & Fast", "Riwayat versi & diff lengkap"],
        order: 2,
      },
      {
        code: "pro",
        name: "Pro",
        description: "Untuk tim kecil dan developer profesional.",
        monthly: 149000,
        yearly: 1490000,
        credits: 200000,
        maxProjects: 50,
        features: ["200.000 kredit AI / bulan", "Maksimal 50 proyek", "Akses semua model premium & BankAI", "Dukungan prioritas"],
        order: 3,
      },
      {
        code: "ultimate",
        name: "Ultimate",
        description: "Kapasitas tinggi untuk produksi SaaS & agensi.",
        monthly: 399000,
        yearly: 3990000,
        credits: 650000,
        maxProjects: 250,
        features: ["650.000 kredit AI / bulan", "Proyek tak terbatas praktis", "Akses Reasoning & Advanced model", "Integrasi API Keys & dukungan khusus"],
        order: 4,
      },
    ];
    for (const p of plans) {
      insertPlan.run(
        newId("plan"),
        p.code,
        p.name,
        p.description,
        p.monthly,
        p.yearly,
        p.credits,
        p.maxProjects,
        JSON.stringify(p.features),
        p.order
      );
    }
  }

  // AI Providers (Gemini built-in + BankAI adapter ready to configure)
  const geminiKey = process.env.GEMINI_API_KEY || "";
  db.prepare(`
    INSERT OR IGNORE INTO ai_providers
    (id, slug, name, base_url, api_key_enc, api_key_masked, is_enabled, is_default, timeout_ms, max_retries, health_status, updated_at)
    VALUES (?, 'gemini', 'Google Gemini (Built-in)', 'interactions-api', '', ?, ?, ?, 60000, 1, ?, ?)
  `).run(
    newId("prov"),
    geminiKey ? "env:GEMINI_API_KEY" : "",
    geminiKey ? 1 : 0,
    geminiKey ? 1 : 0,
    geminiKey ? "healthy" : "unconfigured",
    now
  );

  const envBankaiKey = process.env.BANKAI_API_KEY || "";
  const envBankaiUrl = process.env.BANKAI_BASE_URL || "https://bankai.web.id/api";
  db.prepare(`
    INSERT OR IGNORE INTO ai_providers
    (id, slug, name, base_url, api_key_enc, api_key_masked, is_enabled, is_default, timeout_ms, max_retries, health_status, updated_at)
    VALUES (?, 'bankai', 'BankAI (OpenAI-Compatible)', ?, ?, ?, ?, 0, 45000, 2, ?, ?)
  `).run(
    newId("prov"),
    envBankaiUrl,
    envBankaiKey ? encryptSecret(envBankaiKey) : "",
    envBankaiKey ? maskSecret(envBankaiKey) : "",
    envBankaiKey ? 1 : 0,
    envBankaiKey ? "unknown" : "unconfigured",
    now
  );

  // Default built-in model only (never invent fake BankAI models!)
  db.prepare(`
    INSERT OR IGNORE INTO ai_models
    (id, provider_slug, model_id, display_name, category, input_price_per_1k, output_price_per_1k, provider_input_cost_per_1k, provider_output_cost_per_1k, fixed_fee_credits, max_tokens, is_enabled, is_default, created_at)
    VALUES (?, 'gemini', 'gemini-helium', 'Gemini Helium (Default)', 'coding', 2, 6, 1, 3, 150, 8192, 1, 1, ?)
  `).run(newId("mdl"), now);

  // NeetPay settings row (unconfigured until admin supplies credentials)
  const envNeetKey = process.env.NEETPAY_API_KEY || "";
  const envNeetUrl = process.env.NEETPAY_API_URL || "https://api.neetpay.web.id/v1";
  const envNeetSecret = process.env.NEETPAY_WEBHOOK_SECRET || "";
  db.prepare(`
    INSERT OR IGNORE INTO payment_settings
    (id, provider, is_enabled, api_url, api_key_enc, api_key_masked, webhook_secret_enc, webhook_secret_masked, currency, min_topup_idr, max_topup_idr, expiry_minutes, updated_at)
    VALUES (?, 'neetpay', ?, ?, ?, ?, ?, ?, 'IDR', 10000, 10000000, 60, ?)
  `).run(
    newId("payset"),
    envNeetKey ? 1 : 0,
    envNeetUrl,
    envNeetKey ? encryptSecret(envNeetKey) : "",
    envNeetKey ? maskSecret(envNeetKey) : "",
    envNeetSecret ? encryptSecret(envNeetSecret) : "",
    envNeetSecret ? maskSecret(envNeetSecret) : "",
    now
  );

  // Default system settings
  const defaultSettings: [string, string][] = [
    ["platform_name", "Vibra Code"],
    ["support_email", "support@vibracode.local"],
    ["telegram_url", ""],
    ["maintenance_mode", "false"],
    ["registration_enabled", "true"],
    ["default_currency", "IDR"],
    ["default_language", "id"],
    ["timezone", "Asia/Jakarta"],
    ["default_plan", "free"],
    ["signup_bonus_credits", "5000"],
  ];
  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)"
  );
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, v, now);
  }
}

export function runInTransaction<T>(fn: () => T): T {
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn();
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}

export function getSetting(key: string, fallback = ""): string {
  const row = db.prepare("SELECT value FROM system_settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string): void {
  db.prepare(`
    INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, value, Date.now());
}

export function logAudit(params: {
  adminId: string | null;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}): void {
  db.prepare(`
    INSERT INTO admin_audit_logs (id, admin_id, admin_email, action, target_type, target_id, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId("aud"),
    params.adminId,
    params.adminEmail,
    params.action,
    params.targetType,
    params.targetId ?? null,
    JSON.stringify(params.details ?? {}),
    Date.now()
  );
}

export function createNotification(
  userId: string,
  title: string,
  message: string,
  type: "info" | "success" | "warning" | "error" = "info"
): void {
  db.prepare(`
    INSERT INTO notifications (id, user_id, title, message, type, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(newId("notif"), userId, title, message, type, Date.now());
}

/**
 * Atomic, idempotent wallet ledger operation.
 * Throws if insufficient balance on debit or duplicate idempotency_key is ignored gracefully.
 */
export function applyWalletLedgerEntry(params: {
  userId: string;
  type: "topup" | "bonus" | "ai_usage" | "refund" | "admin_adjustment" | "reserve" | "release";
  amountCredits: number;
  idempotencyKey?: string;
  refType?: string;
  refId?: string;
  description: string;
  createdBy?: string;
  allowNegative?: boolean;
}): { applied: boolean; balanceAfter: number; txId?: string } {
  return runInTransaction(() => {
    if (params.idempotencyKey) {
      const existing = db
        .prepare("SELECT id, balance_after FROM wallet_transactions WHERE idempotency_key = ?")
        .get(params.idempotencyKey) as { id: string; balance_after: number } | undefined;
      if (existing) {
        return { applied: false, balanceAfter: existing.balance_after, txId: existing.id };
      }
    }

    const now = Date.now();
    db.prepare(
      "INSERT OR IGNORE INTO wallets (user_id, balance_credits, promo_credits, updated_at) VALUES (?, 0, 0, ?)"
    ).run(params.userId, now);

    const wallet = db
      .prepare("SELECT balance_credits FROM wallets WHERE user_id = ?")
      .get(params.userId) as { balance_credits: number };

    const nextBalance = Math.round((wallet.balance_credits + params.amountCredits) * 100) / 100;
    if (!params.allowNegative && nextBalance < 0) {
      throw new Error("Saldo kredit tidak mencukupi.");
    }

    const txId = newId("wtx");
    db.prepare("UPDATE wallets SET balance_credits = ?, updated_at = ? WHERE user_id = ?").run(
      nextBalance,
      now,
      params.userId
    );
    db.prepare(`
      INSERT INTO wallet_transactions
      (id, user_id, type, amount_credits, balance_after, idempotency_key, ref_type, ref_id, description, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      txId,
      params.userId,
      params.type,
      params.amountCredits,
      nextBalance,
      params.idempotencyKey ?? null,
      params.refType ?? null,
      params.refId ?? null,
      params.description,
      params.createdBy ?? null,
      now
    );

    return { applied: true, balanceAfter: nextBalance, txId };
  });
}
