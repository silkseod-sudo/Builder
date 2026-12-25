import { Router } from "express";
import {
  checkBankAIQuota,
  fetchBankAIModels,
  validateExternalHttpsUrl,
} from "../adapters/bankai.ts";
import { createNeetPayAdapter } from "../adapters/neetpay.ts";
import {
  requirePermission,
  type AuthedRequest,
} from "../auth.ts";
import { decryptSecret, encryptSecret, maskSecret, newId } from "../crypto.ts";
import {
  applyWalletLedgerEntry,
  createNotification,
  db,
  logAudit,
  setSetting,
  type UserRole,
} from "../db.ts";

export const adminRouter = Router();

const VALID_ROLES: UserRole[] = [
  "user",
  "moderator",
  "support_admin",
  "finance_admin",
  "admin",
  "super_admin",
];

// 1. Real Analytics Overview (zero dummy numbers!)
adminRouter.get("/overview", requirePermission("admin.dashboard"), (_req, res) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const todayMs = startOfDay.getTime();
  const fourteenDaysAgo = todayMs - 13 * 86400000;

  const totalUsers = (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c;
  const activeUsers = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE status = 'active'").get() as { c: number }
  ).c;
  const newUsersToday = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE created_at >= ?").get(todayMs) as { c: number }
  ).c;
  const totalProjects = (
    db.prepare("SELECT COUNT(*) as c FROM projects WHERE status != 'deleted'").get() as { c: number }
  ).c;

  const aiAgg = db
    .prepare(`
      SELECT COUNT(*) as requests,
             COALESCE(SUM(input_tokens + output_tokens), 0) as tokens,
             COALESCE(SUM(provider_cost_idr), 0) as provider_cost,
             COALESCE(SUM(billed_credits), 0) as billed_credits,
             SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_count
      FROM ai_requests
    `)
    .get() as {
    requests: number;
    tokens: number;
    provider_cost: number;
    billed_credits: number;
    success_count: number;
  };

  const orderAgg = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'success' THEN total_idr ELSE 0 END), 0) as total_revenue,
        COALESCE(SUM(CASE WHEN status = 'success' AND paid_at >= ? THEN total_idr ELSE 0 END), 0) as revenue_today,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_orders,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_orders,
        SUM(CASE WHEN status IN ('failed', 'expired', 'cancelled') THEN 1 ELSE 0 END) as failed_orders
      FROM topup_orders
    `)
    .get(todayMs) as {
    total_revenue: number;
    revenue_today: number;
    success_orders: number;
    pending_orders: number;
    failed_orders: number;
  };

  const totalUserBalance = (
    db.prepare("SELECT COALESCE(SUM(balance_credits), 0) as s FROM wallets").get() as { s: number }
  ).s;
  const activeSubs = (
    db.prepare("SELECT COUNT(*) as c FROM subscriptions WHERE status = 'active'").get() as { c: number }
  ).c;

  // Daily series (last 14 days from real DB rows)
  const dayBuckets: Array<{
    date: string;
    revenue: number;
    requests: number;
    tokens: number;
    signups: number;
  }> = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(fourteenDaysAgo + i * 86400000);
    dayBuckets.push({
      date: d.toISOString().slice(0, 10),
      revenue: 0,
      requests: 0,
      tokens: 0,
      signups: 0,
    });
  }
  const bucketMap = new Map(dayBuckets.map((b) => [b.date, b]));

  const revRows = db
    .prepare(
      "SELECT paid_at, total_idr FROM topup_orders WHERE status = 'success' AND paid_at >= ?"
    )
    .all(fourteenDaysAgo) as Array<{ paid_at: number; total_idr: number }>;
  for (const r of revRows) {
    const key = new Date(r.paid_at).toISOString().slice(0, 10);
    const b = bucketMap.get(key);
    if (b) b.revenue += r.total_idr;
  }

  const aiRows = db
    .prepare(
      "SELECT created_at, input_tokens, output_tokens FROM ai_requests WHERE created_at >= ?"
    )
    .all(fourteenDaysAgo) as Array<{ created_at: number; input_tokens: number; output_tokens: number }>;
  for (const r of aiRows) {
    const key = new Date(r.created_at).toISOString().slice(0, 10);
    const b = bucketMap.get(key);
    if (b) {
      b.requests += 1;
      b.tokens += r.input_tokens + r.output_tokens;
    }
  }

  const signupRows = db
    .prepare("SELECT created_at FROM users WHERE created_at >= ?")
    .all(fourteenDaysAgo) as Array<{ created_at: number }>;
  for (const r of signupRows) {
    const key = new Date(r.created_at).toISOString().slice(0, 10);
    const b = bucketMap.get(key);
    if (b) b.signups += 1;
  }

  const topModels = db
    .prepare(`
      SELECT model_id, provider_slug, COUNT(*) as calls,
             COALESCE(SUM(input_tokens + output_tokens), 0) as tokens,
             COALESCE(SUM(billed_credits), 0) as revenue_credits
      FROM ai_requests
      GROUP BY model_id, provider_slug
      ORDER BY calls DESC
      LIMIT 8
    `)
    .all();

  const providers = db
    .prepare("SELECT slug, name, is_enabled, is_default, health_status, last_checked_at FROM ai_providers")
    .all();
  const payRow = db
    .prepare("SELECT is_enabled, api_key_masked, webhook_secret_masked FROM payment_settings WHERE provider = 'neetpay'")
    .get() as { is_enabled: number; api_key_masked: string; webhook_secret_masked: string } | undefined;

  res.json({
    kpis: {
      totalUsers,
      activeUsers,
      newUsersToday,
      totalProjects,
      totalAiRequests: aiAgg.requests,
      totalTokens: aiAgg.tokens,
      aiSuccessRate:
        aiAgg.requests > 0 ? Math.round(((aiAgg.success_count || 0) / aiAgg.requests) * 100) : 100,
      providerCostIdr: Math.round(aiAgg.provider_cost),
      billedCredits: Math.round(aiAgg.billed_credits),
      totalRevenueIdr: orderAgg.total_revenue,
      revenueTodayIdr: orderAgg.revenue_today,
      successOrders: orderAgg.success_orders || 0,
      pendingOrders: orderAgg.pending_orders || 0,
      failedOrders: orderAgg.failed_orders || 0,
      totalUserBalance,
      activeSubs,
    },
    charts: {
      daily: dayBuckets,
      topModels,
    },
    services: {
      database: "healthy",
      providers,
      neetpay: {
        enabled: Boolean(payRow?.is_enabled),
        configured: Boolean(payRow?.api_key_masked),
        webhookConfigured: Boolean(payRow?.webhook_secret_masked),
      },
      sandbox: "browser-preview",
    },
  });
});

// 2. Users Management
adminRouter.get("/users", requirePermission("admin.users.read"), (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  const roleFilter = typeof req.query.role === "string" ? req.query.role : "";
  const statusFilter = typeof req.query.status === "string" ? req.query.status : "";

  const rows = db
    .prepare(`
      SELECT u.id, u.email, u.name, u.role, u.status, u.daily_limit_credits, u.monthly_limit_credits,
             u.created_at, u.last_login_at,
             COALESCE(w.balance_credits, 0) as balance_credits,
             (SELECT COUNT(*) FROM projects p WHERE p.user_id = u.id AND p.status != 'deleted') as project_count,
             (SELECT COUNT(*) FROM ai_requests a WHERE a.user_id = u.id) as ai_requests
      FROM users u
      LEFT JOIN wallets w ON w.user_id = u.id
      ORDER BY u.created_at DESC
      LIMIT 200
    `)
    .all() as Array<Record<string, unknown>>;

  const filtered = rows.filter((u) => {
    if (q && !String(u.email).toLowerCase().includes(q) && !String(u.name).toLowerCase().includes(q)) {
      return false;
    }
    if (roleFilter && u.role !== roleFilter) return false;
    if (statusFilter && u.status !== statusFilter) return false;
    return true;
  });

  res.json({ users: filtered });
});

adminRouter.patch("/users/:id", requirePermission("admin.users.write"), (req: AuthedRequest, res) => {
  const targetId = req.params.id;
  const target = db.prepare("SELECT id, email, role, status FROM users WHERE id = ?").get(targetId) as
    | { id: string; email: string; role: UserRole; status: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: "Pengguna tidak ditemukan." });
    return;
  }

  const nextStatus = req.body?.status;
  const nextRole = req.body?.role;
  const dailyLimit = req.body?.dailyLimitCredits;
  const monthlyLimit = req.body?.monthlyLimitCredits;

  const updates: string[] = [];
  const params: (string | number)[] = [];
  const changes: Record<string, unknown> = {};

  if (nextStatus === "active" || nextStatus === "suspended" || nextStatus === "banned") {
    updates.push("status = ?");
    params.push(nextStatus);
    changes.status = nextStatus;
  }
  if (typeof nextRole === "string" && VALID_ROLES.includes(nextRole as UserRole)) {
    if (req.user!.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat mengubah role pengguna." });
      return;
    }
    updates.push("role = ?");
    params.push(nextRole);
    changes.role = nextRole;
  }
  if (typeof dailyLimit === "number" && dailyLimit >= 0) {
    updates.push("daily_limit_credits = ?");
    params.push(Math.round(dailyLimit));
    changes.dailyLimitCredits = Math.round(dailyLimit);
  }
  if (typeof monthlyLimit === "number" && monthlyLimit >= 0) {
    updates.push("monthly_limit_credits = ?");
    params.push(Math.round(monthlyLimit));
    changes.monthlyLimitCredits = Math.round(monthlyLimit);
  }

  if (updates.length === 0) {
    res.status(400).json({ error: "Tidak ada perubahan valid." });
    return;
  }

  updates.push("updated_at = ?");
  params.push(Date.now());
  params.push(targetId);

  db.prepare(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`).run(...params);

  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "user.updated",
    targetType: "user",
    targetId,
    details: { email: target.email, ...changes },
  });

  res.json({ ok: true });
});

adminRouter.post(
  "/users/:id/adjust-balance",
  requirePermission("admin.users.balance"),
  (req: AuthedRequest, res) => {
    const targetId = req.params.id;
    const amount = Number(req.body?.amountCredits);
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    if (!Number.isFinite(amount) || amount === 0) {
      res.status(400).json({ error: "Nominal kredit harus berupa angka selain 0." });
      return;
    }
    if (!reason || reason.length < 4) {
      res.status(400).json({ error: "Alasan penyesuaian saldo wajib diisi." });
      return;
    }

    const target = db.prepare("SELECT id, email FROM users WHERE id = ?").get(targetId) as
      | { id: string; email: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }

    try {
      const result = applyWalletLedgerEntry({
        userId: targetId,
        type: "admin_adjustment",
        amountCredits: Math.round(amount),
        refType: "admin_adjustment",
        refId: req.user!.id,
        description: `Penyesuaian admin: ${reason}`,
        createdBy: req.user!.email,
      });

      createNotification(
        targetId,
        "Pembaruan Saldo Kredit",
        `Saldo Anda disesuaikan ${amount > 0 ? "+" : ""}${Math.round(amount).toLocaleString("id-ID")} kredit (${reason}).`,
        amount > 0 ? "success" : "warning"
      );

      logAudit({
        adminId: req.user!.id,
        adminEmail: req.user!.email,
        action: "wallet.adjusted",
        targetType: "user",
        targetId,
        details: { email: target.email, amountCredits: Math.round(amount), reason, balanceAfter: result.balanceAfter },
      });

      res.json({ ok: true, balanceAfter: result.balanceAfter });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menyesuaikan saldo." });
    }
  }
);

// 3. AI Engine & BankAI Management
adminRouter.get("/ai/providers", requirePermission("admin.ai.manage"), (_req, res) => {
  const rows = db
    .prepare(
      "SELECT id, slug, name, base_url, api_key_masked, is_enabled, is_default, timeout_ms, max_retries, health_status, last_checked_at, last_error, updated_at FROM ai_providers ORDER BY slug ASC"
    )
    .all();
  res.json({ providers: rows });
});

adminRouter.patch("/ai/providers/:slug", requirePermission("admin.ai.manage"), (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  const existing = db.prepare("SELECT * FROM ai_providers WHERE slug = ?").get(slug) as
    | { id: string; slug: string; base_url: string; api_key_enc: string; api_key_masked: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Provider tidak ditemukan." });
    return;
  }

  let baseUrl = existing.base_url;
  if (typeof req.body?.baseUrl === "string" && slug !== "gemini") {
    try {
      baseUrl = validateExternalHttpsUrl(req.body.baseUrl.trim());
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Base URL tidak valid." });
      return;
    }
  }

  let apiKeyEnc = existing.api_key_enc;
  let apiKeyMasked = existing.api_key_masked;
  if (typeof req.body?.apiKey === "string" && req.body.apiKey.trim()) {
    const rawKey = req.body.apiKey.trim();
    apiKeyEnc = encryptSecret(rawKey);
    apiKeyMasked = maskSecret(rawKey);
  }

  const isEnabled = req.body?.isEnabled !== undefined ? (req.body.isEnabled ? 1 : 0) : undefined;
  const isDefault = req.body?.isDefault === true;
  const timeoutMs =
    typeof req.body?.timeoutMs === "number"
      ? Math.max(5000, Math.min(180000, Math.round(req.body.timeoutMs)))
      : undefined;
  const maxRetries =
    typeof req.body?.maxRetries === "number"
      ? Math.max(0, Math.min(4, Math.round(req.body.maxRetries)))
      : undefined;

  if (isDefault) {
    db.prepare("UPDATE ai_providers SET is_default = 0").run();
  }

  db.prepare(`
    UPDATE ai_providers
    SET base_url = ?,
        api_key_enc = ?,
        api_key_masked = ?,
        is_enabled = COALESCE(?, is_enabled),
        is_default = CASE WHEN ? = 1 THEN 1 ELSE is_default END,
        timeout_ms = COALESCE(?, timeout_ms),
        max_retries = COALESCE(?, max_retries),
        updated_at = ?
    WHERE slug = ?
  `).run(
    baseUrl,
    apiKeyEnc,
    apiKeyMasked,
    isEnabled ?? null,
    isDefault ? 1 : 0,
    timeoutMs ?? null,
    maxRetries ?? null,
    Date.now(),
    slug
  );

  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "ai_provider.updated",
    targetType: "ai_provider",
    targetId: slug,
    details: { baseUrl, updatedKey: Boolean(req.body?.apiKey), isEnabled, isDefault },
  });

  res.json({ ok: true });
});

adminRouter.post("/ai/providers/:slug/test", requirePermission("admin.ai.manage"), async (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  const row = db.prepare("SELECT * FROM ai_providers WHERE slug = ?").get(slug) as
    | { base_url: string; api_key_enc: string; timeout_ms: number; max_retries: number }
    | undefined;
  if (!row) {
    res.status(404).json({ error: "Provider tidak ditemukan." });
    return;
  }

  const now = Date.now();
  if (slug === "gemini") {
    const hasKey = Boolean(process.env.GEMINI_API_KEY);
    db.prepare(
      "UPDATE ai_providers SET health_status = ?, last_checked_at = ?, last_error = ? WHERE slug = 'gemini'"
    ).run(hasKey ? "healthy" : "unconfigured", now, hasKey ? null : "GEMINI_API_KEY belum diset.");
    res.json({
      ok: hasKey,
      message: hasKey
        ? "Gemini bawaan siap digunakan (GEMINI_API_KEY tersedia)."
        : "GEMINI_API_KEY belum tersedia di Secrets.",
    });
    return;
  }

  const apiKey = row.api_key_enc ? decryptSecret(row.api_key_enc) : process.env.BANKAI_API_KEY || "";
  const result = await checkBankAIQuota({
    baseUrl: row.base_url,
    apiKey,
    timeoutMs: row.timeout_ms,
    maxRetries: row.max_retries,
  });

  db.prepare(
    "UPDATE ai_providers SET health_status = ?, last_checked_at = ?, last_error = ? WHERE slug = ?"
  ).run(result.ok ? "healthy" : "error", now, result.error ?? null, slug);

  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "ai_provider.tested",
    targetType: "ai_provider",
    targetId: slug,
    details: { ok: result.ok, error: result.error },
  });

  res.json(result);
});

adminRouter.post(
  "/ai/providers/:slug/fetch-models",
  requirePermission("admin.ai.manage"),
  async (req, res) => {
    const row = db.prepare("SELECT * FROM ai_providers WHERE slug = ?").get(req.params.slug) as
      | { base_url: string; api_key_enc: string; timeout_ms: number; max_retries: number }
      | undefined;
    if (!row) {
      res.status(404).json({ error: "Provider tidak ditemukan." });
      return;
    }
    const apiKey = row.api_key_enc ? decryptSecret(row.api_key_enc) : process.env.BANKAI_API_KEY || "";
    const result = await fetchBankAIModels({
      baseUrl: row.base_url,
      apiKey,
      timeoutMs: row.timeout_ms,
      maxRetries: row.max_retries,
    });
    res.json(result);
  }
);

adminRouter.get("/ai/models", requirePermission("admin.ai.manage"), (_req, res) => {
  const models = db.prepare("SELECT * FROM ai_models ORDER BY is_default DESC, provider_slug ASC, display_name ASC").all();
  res.json({ models });
});

adminRouter.post("/ai/models", requirePermission("admin.ai.manage"), (req: AuthedRequest, res) => {
  const providerSlug = typeof req.body?.providerSlug === "string" ? req.body.providerSlug.trim() : "bankai";
  const modelId = typeof req.body?.modelId === "string" ? req.body.modelId.trim() : "";
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim() : modelId;
  const category = typeof req.body?.category === "string" ? req.body.category.trim() : "coding";
  if (!modelId) {
    res.status(400).json({ error: "Model ID wajib diisi." });
    return;
  }

  const isDefault = req.body?.isDefault === true;
  if (isDefault) {
    db.prepare("UPDATE ai_models SET is_default = 0").run();
  }

  const id = newId("mdl");
  try {
    db.prepare(`
      INSERT INTO ai_models
      (id, provider_slug, model_id, display_name, category, input_price_per_1k, output_price_per_1k, provider_input_cost_per_1k, provider_output_cost_per_1k, fixed_fee_credits, max_tokens, is_enabled, is_default, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      providerSlug,
      modelId,
      displayName,
      category,
      Number(req.body?.inputPricePer1k ?? 2),
      Number(req.body?.outputPricePer1k ?? 6),
      Number(req.body?.providerInputCostPer1k ?? 1),
      Number(req.body?.providerOutputCostPer1k ?? 3),
      Number(req.body?.fixedFeeCredits ?? 150),
      Number(req.body?.maxTokens ?? 8192),
      isDefault ? 1 : 0,
      Date.now()
    );
  } catch {
    res.status(409).json({ error: "Model ID tersebut sudah ada untuk provider ini." });
    return;
  }

  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "ai_model.created",
    targetType: "ai_model",
    targetId: id,
    details: { providerSlug, modelId, displayName },
  });

  res.status(201).json({ id });
});

adminRouter.patch("/ai/models/:id", requirePermission("admin.ai.manage"), (req: AuthedRequest, res) => {
  const existing = db.prepare("SELECT id, model_id FROM ai_models WHERE id = ?").get(req.params.id) as
    | { id: string; model_id: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Model tidak ditemukan." });
    return;
  }
  if (req.body?.isDefault === true) {
    db.prepare("UPDATE ai_models SET is_default = 0").run();
  }
  db.prepare(`
    UPDATE ai_models
    SET display_name = COALESCE(?, display_name),
        category = COALESCE(?, category),
        input_price_per_1k = COALESCE(?, input_price_per_1k),
        output_price_per_1k = COALESCE(?, output_price_per_1k),
        provider_input_cost_per_1k = COALESCE(?, provider_input_cost_per_1k),
        provider_output_cost_per_1k = COALESCE(?, provider_output_cost_per_1k),
        fixed_fee_credits = COALESCE(?, fixed_fee_credits),
        is_enabled = COALESCE(?, is_enabled),
        is_default = CASE WHEN ? = 1 THEN 1 ELSE is_default END
    WHERE id = ?
  `).run(
    typeof req.body?.displayName === "string" ? req.body.displayName : null,
    typeof req.body?.category === "string" ? req.body.category : null,
    typeof req.body?.inputPricePer1k === "number" ? req.body.inputPricePer1k : null,
    typeof req.body?.outputPricePer1k === "number" ? req.body.outputPricePer1k : null,
    typeof req.body?.providerInputCostPer1k === "number" ? req.body.providerInputCostPer1k : null,
    typeof req.body?.providerOutputCostPer1k === "number" ? req.body.providerOutputCostPer1k : null,
    typeof req.body?.fixedFeeCredits === "number" ? req.body.fixedFeeCredits : null,
    req.body?.isEnabled !== undefined ? (req.body.isEnabled ? 1 : 0) : null,
    req.body?.isDefault === true ? 1 : 0,
    req.params.id
  );

  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "ai_model.updated",
    targetType: "ai_model",
    targetId: req.params.id,
    details: { modelId: existing.model_id },
  });

  res.json({ ok: true });
});

adminRouter.get("/ai/requests", requirePermission("admin.ai.manage"), (_req, res) => {
  const rows = db
    .prepare(`
      SELECT r.id, r.request_id, r.provider_slug, r.model_id, r.prompt_preview, r.status,
             r.input_tokens, r.output_tokens, r.provider_cost_idr, r.billed_credits,
             r.duration_ms, r.error_message, r.created_at, u.email as user_email
      FROM ai_requests r
      LEFT JOIN users u ON u.id = r.user_id
      ORDER BY r.created_at DESC
      LIMIT 150
    `)
    .all();
  res.json({ requests: rows });
});

// 4. Payment Gateway (NeetPay)
adminRouter.get("/payments/settings", requirePermission("admin.payments.manage"), (_req, res) => {
  const row = db
    .prepare(
      "SELECT provider, is_enabled, api_url, api_key_masked, webhook_secret_masked, currency, min_topup_idr, max_topup_idr, expiry_minutes, updated_at FROM payment_settings WHERE provider = 'neetpay'"
    )
    .get();
  res.json({ settings: row });
});

adminRouter.patch("/payments/settings", requirePermission("admin.payments.manage"), (req: AuthedRequest, res) => {
  const existing = db.prepare("SELECT * FROM payment_settings WHERE provider = 'neetpay'").get() as {
    api_url: string;
    api_key_enc: string;
    api_key_masked: string;
    webhook_secret_enc: string;
    webhook_secret_masked: string;
  };

  let apiUrl = existing.api_url;
  if (typeof req.body?.apiUrl === "string" && req.body.apiUrl.trim()) {
    try {
      apiUrl = validateExternalHttpsUrl(req.body.apiUrl.trim());
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : "URL NeetPay tidak valid." });
      return;
    }
  }

  let apiKeyEnc = existing.api_key_enc;
  let apiKeyMasked = existing.api_key_masked;
  if (typeof req.body?.apiKey === "string" && req.body.apiKey.trim()) {
    apiKeyEnc = encryptSecret(req.body.apiKey.trim());
    apiKeyMasked = maskSecret(req.body.apiKey.trim());
  }

  let secretEnc = existing.webhook_secret_enc;
  let secretMasked = existing.webhook_secret_masked;
  if (typeof req.body?.webhookSecret === "string" && req.body.webhookSecret.trim()) {
    secretEnc = encryptSecret(req.body.webhookSecret.trim());
    secretMasked = maskSecret(req.body.webhookSecret.trim());
  }

  db.prepare(`
    UPDATE payment_settings
    SET is_enabled = COALESCE(?, is_enabled),
        api_url = ?,
        api_key_enc = ?,
        api_key_masked = ?,
        webhook_secret_enc = ?,
        webhook_secret_masked = ?,
        min_topup_idr = COALESCE(?, min_topup_idr),
        max_topup_idr = COALESCE(?, max_topup_idr),
        expiry_minutes = COALESCE(?, expiry_minutes),
        updated_at = ?
    WHERE provider = 'neetpay'
  `).run(
    req.body?.isEnabled !== undefined ? (req.body.isEnabled ? 1 : 0) : null,
    apiUrl,
    apiKeyEnc,
    apiKeyMasked,
    secretEnc,
    secretMasked,
    typeof req.body?.minTopupIdr === "number" ? Math.max(1000, Math.round(req.body.minTopupIdr)) : null,
    typeof req.body?.maxTopupIdr === "number" ? Math.max(10000, Math.round(req.body.maxTopupIdr)) : null,
    typeof req.body?.expiryMinutes === "number" ? Math.max(5, Math.round(req.body.expiryMinutes)) : null,
    Date.now()
  );

  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "payment.neetpay_updated",
    targetType: "payment_settings",
    targetId: "neetpay",
    details: { apiUrl, updatedKey: Boolean(req.body?.apiKey), updatedSecret: Boolean(req.body?.webhookSecret) },
  });

  res.json({ ok: true });
});

adminRouter.post("/payments/test", requirePermission("admin.payments.manage"), async (_req, res) => {
  const row = db.prepare("SELECT * FROM payment_settings WHERE provider = 'neetpay'").get() as {
    api_url: string;
    api_key_enc: string;
    webhook_secret_enc: string;
  };
  const adapter = createNeetPayAdapter({
    apiUrl: row.api_url,
    apiKey: row.api_key_enc ? decryptSecret(row.api_key_enc) : process.env.NEETPAY_API_KEY || "",
    webhookSecret: row.webhook_secret_enc
      ? decryptSecret(row.webhook_secret_enc)
      : process.env.NEETPAY_WEBHOOK_SECRET || "",
  });
  const result = await adapter.testConnection();
  res.json(result);
});

adminRouter.get("/payments/webhooks", requirePermission("admin.payments.manage"), (_req, res) => {
  const events = db
    .prepare("SELECT * FROM payment_webhook_events ORDER BY created_at DESC LIMIT 100")
    .all();
  res.json({ events });
});

// 5. Orders & Top Up Management
adminRouter.get("/orders", requirePermission("admin.orders.read"), (_req, res) => {
  const orders = db
    .prepare(`
      SELECT o.*, u.email as user_email, u.name as user_name
      FROM topup_orders o
      LEFT JOIN users u ON u.id = o.user_id
      ORDER BY o.created_at DESC
      LIMIT 150
    `)
    .all();
  res.json({ orders });
});

adminRouter.post(
  "/orders/:orderId/mark-status",
  requirePermission("admin.orders.reconcile"),
  (req: AuthedRequest, res) => {
    const orderId = req.params.orderId;
    const status = req.body?.status;
    const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    if (!["failed", "expired", "cancelled", "refunded"].includes(status)) {
      res.status(400).json({
        error:
          "Demi keamanan, status 'success' hanya diberikan lewat webhook NeetPay terverifikasi. Status yang diizinkan di sini: failed, expired, cancelled, refunded.",
      });
      return;
    }

    const order = db.prepare("SELECT * FROM topup_orders WHERE order_id = ?").get(orderId) as
      | { id: string; user_id: string; status: string; credits_to_add: number }
      | undefined;
    if (!order) {
      res.status(404).json({ error: "Order tidak ditemukan." });
      return;
    }

    db.prepare("UPDATE topup_orders SET status = ?, updated_at = ? WHERE id = ?").run(
      status,
      Date.now(),
      order.id
    );

    logAudit({
      adminId: req.user!.id,
      adminEmail: req.user!.email,
      action: "order.status_updated",
      targetType: "topup_order",
      targetId: orderId,
      details: { previousStatus: order.status, newStatus: status, note },
    });

    res.json({ ok: true });
  }
);

// 6. Packages, Plans & Coupons
adminRouter.get("/packages", requirePermission("admin.packages.manage"), (_req, res) => {
  res.json({
    packages: db.prepare("SELECT * FROM credit_packages ORDER BY sort_order ASC").all(),
    plans: db.prepare("SELECT * FROM subscription_plans ORDER BY sort_order ASC").all(),
    coupons: db.prepare("SELECT * FROM coupons ORDER BY code ASC").all(),
  });
});

adminRouter.patch("/packages/:id", requirePermission("admin.packages.manage"), (req: AuthedRequest, res) => {
  db.prepare(`
    UPDATE credit_packages
    SET name = COALESCE(?, name),
        price_idr = COALESCE(?, price_idr),
        credits = COALESCE(?, credits),
        bonus_credits = COALESCE(?, bonus_credits),
        is_active = COALESCE(?, is_active)
    WHERE id = ?
  `).run(
    typeof req.body?.name === "string" ? req.body.name : null,
    typeof req.body?.priceIdr === "number" ? Math.round(req.body.priceIdr) : null,
    typeof req.body?.credits === "number" ? Math.round(req.body.credits) : null,
    typeof req.body?.bonusCredits === "number" ? Math.round(req.body.bonusCredits) : null,
    req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : null,
    req.params.id
  );
  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "package.updated",
    targetType: "credit_package",
    targetId: req.params.id,
  });
  res.json({ ok: true });
});

adminRouter.post("/coupons", requirePermission("admin.packages.manage"), (req: AuthedRequest, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim().toUpperCase() : "";
  if (!code) {
    res.status(400).json({ error: "Kode kupon wajib diisi." });
    return;
  }
  const id = newId("cpn");
  try {
    db.prepare(`
      INSERT INTO coupons (id, code, discount_type, discount_value, bonus_credits, max_uses, used_count, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 0, 1)
    `).run(
      id,
      code,
      req.body?.discountType === "fixed" ? "fixed" : "percent",
      Number(req.body?.discountValue ?? 10),
      Math.round(Number(req.body?.bonusCredits ?? 0)),
      Math.round(Number(req.body?.maxUses ?? 100))
    );
  } catch {
    res.status(409).json({ error: "Kode kupon sudah ada." });
    return;
  }
  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "coupon.created",
    targetType: "coupon",
    targetId: code,
  });
  res.status(201).json({ id, code });
});

// 7. Projects Monitoring
adminRouter.get("/projects", requirePermission("admin.projects.manage"), (_req, res) => {
  const projects = db
    .prepare(`
      SELECT p.id, p.name, p.bundle_id, p.platform, p.status, p.created_at, p.updated_at,
             u.email as owner_email, u.name as owner_name,
             (SELECT COUNT(*) FROM project_versions v WHERE v.project_id = p.id) as version_count
      FROM projects p
      LEFT JOIN users u ON u.id = p.user_id
      WHERE p.status != 'deleted'
      ORDER BY p.updated_at DESC
      LIMIT 150
    `)
    .all();
  res.json({ projects });
});

adminRouter.patch("/projects/:id", requirePermission("admin.projects.manage"), (req: AuthedRequest, res) => {
  const status = req.body?.status === "disabled" ? "disabled" : "active";
  db.prepare("UPDATE projects SET status = ?, updated_at = ? WHERE id = ?").run(
    status,
    Date.now(),
    req.params.id
  );
  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "project.status_updated",
    targetType: "project",
    targetId: req.params.id,
    details: { status },
  });
  res.json({ ok: true });
});

// 8. Support Tickets
adminRouter.get("/support", requirePermission("admin.support.manage"), (_req, res) => {
  const tickets = db
    .prepare(`
      SELECT t.*, u.email as user_email, u.name as user_name
      FROM support_tickets t
      LEFT JOIN users u ON u.id = t.user_id
      ORDER BY t.updated_at DESC
      LIMIT 100
    `)
    .all() as Array<Record<string, unknown>>;
  const enriched = tickets.map((t) => ({
    ...t,
    messages: db
      .prepare("SELECT id, sender_role, message, created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC")
      .all(String(t.id)),
  }));
  res.json({ tickets: enriched });
});

adminRouter.post("/support/:id/reply", requirePermission("admin.support.manage"), (req: AuthedRequest, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const nextStatus =
    req.body?.status === "resolved" || req.body?.status === "closed" ? req.body.status : "answered";
  const ticket = db
    .prepare("SELECT id, user_id, subject FROM support_tickets WHERE id = ?")
    .get(req.params.id) as { id: string; user_id: string; subject: string } | undefined;
  if (!ticket) {
    res.status(404).json({ error: "Tiket tidak ditemukan." });
    return;
  }
  if (!message) {
    res.status(400).json({ error: "Pesan balasan wajib diisi." });
    return;
  }
  const now = Date.now();
  db.prepare(
    "INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, message, created_at) VALUES (?, ?, ?, 'admin', ?, ?)"
  ).run(newId("tmsg"), ticket.id, req.user!.id, message, now);
  db.prepare("UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?").run(
    nextStatus,
    now,
    ticket.id
  );
  createNotification(
    ticket.user_id,
    "Balasan Tim Support",
    `Tiket "${ticket.subject}" telah mendapat balasan baru dari admin.`,
    "info"
  );
  res.json({ ok: true });
});

// 9. Audit Logs
adminRouter.get("/audit-logs", requirePermission("admin.audit.read"), (_req, res) => {
  const logs = db
    .prepare("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 200")
    .all();
  res.json({ logs });
});

// 10. System Settings (Super Admin only!)
adminRouter.get("/settings", requirePermission("admin.settings.manage"), (_req, res) => {
  const rows = db.prepare("SELECT key, value, updated_at FROM system_settings ORDER BY key ASC").all() as Array<{
    key: string;
    value: string;
    updated_at: number;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  res.json({ settings: map });
});

adminRouter.patch("/settings", requirePermission("admin.settings.manage"), (req: AuthedRequest, res) => {
  const allowed = [
    "platform_name",
    "support_email",
    "telegram_url",
    "maintenance_mode",
    "registration_enabled",
    "default_currency",
    "default_language",
    "timezone",
    "default_plan",
    "signup_bonus_credits",
  ];
  const updated: string[] = [];
  for (const key of allowed) {
    if (req.body && req.body[key] !== undefined) {
      setSetting(key, String(req.body[key]).slice(0, 200));
      updated.push(key);
    }
  }
  logAudit({
    adminId: req.user!.id,
    adminEmail: req.user!.email,
    action: "system.settings_updated",
    targetType: "system_settings",
    targetId: "global",
    details: { keys: updated },
  });
  res.json({ ok: true });
});
