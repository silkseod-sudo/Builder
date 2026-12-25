import { Router } from "express";
import { createNeetPayAdapter } from "../adapters/neetpay.ts";
import { requireAuth, type AuthedRequest } from "../auth.ts";
import { decryptSecret, generateOpaqueToken, newId, sha256Hex } from "../crypto.ts";
import {
  applyWalletLedgerEntry,
  createNotification,
  db,
  getSetting,
} from "../db.ts";

export const userRouter = Router();
export const publicRouter = Router();
export const webhookRouter = Router();

function getNeetPayRuntimeConfig() {
  const row = db.prepare("SELECT * FROM payment_settings WHERE provider = 'neetpay'").get() as
    | {
        is_enabled: number;
        api_url: string;
        api_key_enc: string;
        webhook_secret_enc: string;
        currency: string;
        min_topup_idr: number;
        max_topup_idr: number;
        expiry_minutes: number;
      }
    | undefined;
  return {
    enabled: Boolean(row?.is_enabled),
    apiUrl: row?.api_url || process.env.NEETPAY_API_URL || "https://api.neetpay.web.id/v1",
    apiKey: row?.api_key_enc ? decryptSecret(row.api_key_enc) : process.env.NEETPAY_API_KEY || "",
    webhookSecret: row?.webhook_secret_enc
      ? decryptSecret(row.webhook_secret_enc)
      : process.env.NEETPAY_WEBHOOK_SECRET || "",
    currency: row?.currency || "IDR",
    minTopup: row?.min_topup_idr ?? 10000,
    maxTopup: row?.max_topup_idr ?? 10000000,
    expiryMinutes: row?.expiry_minutes ?? 60,
  };
}

// Public catalog (safe, non-secret data for landing page & pricing)
publicRouter.get("/catalog", (_req, res) => {
  const packages = db
    .prepare(
      "SELECT id, code, name, price_idr, credits, bonus_credits FROM credit_packages WHERE is_active = 1 ORDER BY sort_order ASC"
    )
    .all();
  const plans = db
    .prepare(
      "SELECT id, code, name, description, monthly_price_idr, yearly_price_idr, monthly_credits, max_projects, features_json FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC"
    )
    .all()
    .map((p) => {
      const row = p as Record<string, unknown>;
      return {
        ...row,
        features: JSON.parse(String(row.features_json || "[]")),
      };
    });
  const models = db
    .prepare(
      "SELECT id, provider_slug, model_id, display_name, category, input_price_per_1k, output_price_per_1k, fixed_fee_credits, is_default FROM ai_models WHERE is_enabled = 1 ORDER BY is_default DESC, display_name ASC"
    )
    .all();
  const neet = getNeetPayRuntimeConfig();

  res.json({
    platformName: getSetting("platform_name", "Vibra Code"),
    supportEmail: getSetting("support_email", ""),
    telegramUrl: getSetting("telegram_url", ""),
    maintenanceMode: getSetting("maintenance_mode", "false") === "true",
    registrationEnabled: getSetting("registration_enabled", "true") === "true",
    packages,
    plans,
    models,
    paymentConfigured: neet.enabled && Boolean(neet.apiKey),
  });
});

// Authenticated user routes
userRouter.use(requireAuth);

userRouter.get("/overview", (req: AuthedRequest, res) => {
  const uid = req.user!.id;
  const wallet = db
    .prepare("SELECT balance_credits, promo_credits FROM wallets WHERE user_id = ?")
    .get(uid) as { balance_credits: number; promo_credits: number } | undefined;
  const projectCount = (
    db.prepare("SELECT COUNT(*) as c FROM projects WHERE user_id = ? AND status = 'active'").get(uid) as {
      c: number;
    }
  ).c;
  const aiStats = db
    .prepare(`
      SELECT COUNT(*) as requests,
             COALESCE(SUM(input_tokens + output_tokens), 0) as tokens,
             COALESCE(SUM(billed_credits), 0) as spent_credits
      FROM ai_requests WHERE user_id = ?
    `)
    .get(uid) as { requests: number; tokens: number; spent_credits: number };
  const unreadNotifications = (
    db.prepare("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0").get(uid) as {
      c: number;
    }
  ).c;
  const recentRequests = db
    .prepare(
      "SELECT id, request_id, provider_slug, model_id, prompt_preview, status, input_tokens, output_tokens, billed_credits, duration_ms, created_at FROM ai_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 6"
    )
    .all(uid);
  const recentOrders = db
    .prepare(
      "SELECT order_id, package_name, total_idr, credits_to_add, status, created_at FROM topup_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 5"
    )
    .all(uid);

  res.json({
    balanceCredits: wallet?.balance_credits ?? 0,
    promoCredits: wallet?.promo_credits ?? 0,
    projectCount,
    totalRequests: aiStats.requests,
    totalTokens: aiStats.tokens,
    totalSpentCredits: aiStats.spent_credits,
    unreadNotifications,
    recentRequests,
    recentOrders,
  });
});

userRouter.get("/models", (_req, res) => {
  const models = db
    .prepare(`
      SELECT m.id, m.provider_slug, m.model_id, m.display_name, m.category,
             m.input_price_per_1k, m.output_price_per_1k, m.fixed_fee_credits,
             m.max_tokens, m.is_default, p.name as provider_name, p.is_enabled as provider_enabled
      FROM ai_models m
      LEFT JOIN ai_providers p ON p.slug = m.provider_slug
      WHERE m.is_enabled = 1 AND p.is_enabled = 1
      ORDER BY m.is_default DESC, m.display_name ASC
    `)
    .all();
  res.json({ models });
});

// Projects CRUD (persistent in SQLite per user!)
userRouter.get("/projects", (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      "SELECT id, name, bundle_id, description, platform, accent_color, preview_html, files_json, current_snapshot_id, status, created_at, updated_at FROM projects WHERE user_id = ? AND status != 'deleted' ORDER BY updated_at DESC"
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const projects = rows.map((row) => {
    const pid = String(row.id);
    const versions = db
      .prepare(
        "SELECT id, label, preview_html, files_json, changed_files_json, created_at FROM project_versions WHERE project_id = ? ORDER BY created_at ASC"
      )
      .all(pid)
      .map((v) => {
        const vr = v as Record<string, unknown>;
        return {
          id: vr.id,
          label: vr.label,
          previewHtml: vr.preview_html,
          files: JSON.parse(String(vr.files_json || "[]")),
          changedFiles: JSON.parse(String(vr.changed_files_json || "[]")),
          createdAt: vr.created_at,
        };
      });

    const messages = db
      .prepare(
        "SELECT id, role, content, changed_files_json, snapshot_id, error, created_at FROM project_messages WHERE project_id = ? ORDER BY created_at ASC"
      )
      .all(pid)
      .map((m) => {
        const mr = m as Record<string, unknown>;
        return {
          id: mr.id,
          role: mr.role,
          content: mr.content,
          changedFiles: JSON.parse(String(mr.changed_files_json || "[]")),
          snapshotId: mr.snapshot_id || undefined,
          error: Boolean(mr.error),
          createdAt: mr.created_at,
        };
      });

    return {
      id: row.id,
      name: row.name,
      bundleId: row.bundle_id,
      description: row.description,
      platform: row.platform,
      accentColor: row.accent_color,
      previewHtml: row.preview_html,
      files: JSON.parse(String(row.files_json || "[]")),
      currentSnapshotId: row.current_snapshot_id,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      snapshots: versions,
      messages,
    };
  });

  res.json({ projects });
});

userRouter.post("/projects", (req: AuthedRequest, res) => {
  const uid = req.user!.id;
  const name = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 80) : "Untitled App";
  const bundleId =
    typeof req.body?.bundleId === "string" ? req.body.bundleId.trim().slice(0, 120) : "com.vibracode.app";
  const description = typeof req.body?.description === "string" ? req.body.description.slice(0, 600) : "";
  const platform =
    req.body?.platform === "android" || req.body?.platform === "web" ? req.body.platform : "ios";
  const accentColor =
    typeof req.body?.accentColor === "string" ? req.body.accentColor.slice(0, 20) : "#3B82F6";
  const previewHtml = typeof req.body?.previewHtml === "string" ? req.body.previewHtml : "";
  const files = Array.isArray(req.body?.files) ? req.body.files : [];

  const now = Date.now();
  const projectId = newId("proj");
  const snapId = newId("snap");
  const filesJson = JSON.stringify(files);
  const changedFiles = Array.isArray(req.body?.changedFiles)
    ? req.body.changedFiles
    : ["preview.html", ...files.map((f: { path?: string }) => f.path || "")].filter(Boolean);

  db.prepare(`
    INSERT INTO projects (id, user_id, name, bundle_id, description, platform, accent_color, preview_html, files_json, current_snapshot_id, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `).run(projectId, uid, name, bundleId, description, platform, accentColor, previewHtml, filesJson, snapId, now, now);

  db.prepare(`
    INSERT INTO project_versions (id, project_id, label, preview_html, files_json, changed_files_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(snapId, projectId, "Initial snapshot", previewHtml, filesJson, JSON.stringify(changedFiles), now);

  if (typeof req.body?.introMessage === "string" && req.body.introMessage.trim()) {
    db.prepare(`
      INSERT INTO project_messages (id, project_id, role, content, changed_files_json, snapshot_id, error, created_at)
      VALUES (?, ?, 'assistant', ?, ?, ?, 0, ?)
    `).run(newId("msg"), projectId, req.body.introMessage, JSON.stringify(changedFiles), snapId, now);
  }

  res.status(201).json({ id: projectId, snapshotId: snapId });
});

userRouter.patch("/projects/:id", (req: AuthedRequest, res) => {
  const pid = req.params.id;
  const owned = db
    .prepare("SELECT id FROM projects WHERE id = ? AND user_id = ? AND status != 'deleted'")
    .get(pid, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: "Proyek tidak ditemukan." });
    return;
  }

  const updates: string[] = [];
  const params: (string | number)[] = [];
  if (typeof req.body?.name === "string") {
    updates.push("name = ?");
    params.push(req.body.name.trim().slice(0, 80));
  }
  if (typeof req.body?.bundleId === "string") {
    updates.push("bundle_id = ?");
    params.push(req.body.bundleId.trim().slice(0, 120));
  }
  if (typeof req.body?.description === "string") {
    updates.push("description = ?");
    params.push(req.body.description.slice(0, 600));
  }
  if (req.body?.platform === "ios" || req.body?.platform === "android" || req.body?.platform === "web") {
    updates.push("platform = ?");
    params.push(req.body.platform);
  }
  if (typeof req.body?.accentColor === "string") {
    updates.push("accent_color = ?");
    params.push(req.body.accentColor.slice(0, 20));
  }
  if (typeof req.body?.previewHtml === "string") {
    updates.push("preview_html = ?");
    params.push(req.body.previewHtml);
  }
  if (Array.isArray(req.body?.files)) {
    updates.push("files_json = ?");
    params.push(JSON.stringify(req.body.files));
  }
  if (typeof req.body?.currentSnapshotId === "string") {
    updates.push("current_snapshot_id = ?");
    params.push(req.body.currentSnapshotId);
  }
  updates.push("updated_at = ?");
  params.push(Date.now());
  params.push(pid, req.user!.id);

  db.prepare(`UPDATE projects SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`).run(...params);
  res.json({ ok: true });
});

userRouter.delete("/projects/:id", (req: AuthedRequest, res) => {
  const result = db
    .prepare("UPDATE projects SET status = 'deleted', updated_at = ? WHERE id = ? AND user_id = ?")
    .run(Date.now(), req.params.id, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: "Proyek tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

// Wallet & Ledger
userRouter.get("/wallet", (req: AuthedRequest, res) => {
  const uid = req.user!.id;
  const wallet = db
    .prepare("SELECT balance_credits, promo_credits, updated_at FROM wallets WHERE user_id = ?")
    .get(uid) as { balance_credits: number; promo_credits: number; updated_at: number } | undefined;
  const transactions = db
    .prepare(
      "SELECT id, type, amount_credits, balance_after, ref_type, ref_id, description, created_at FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 100"
    )
    .all(uid);
  res.json({
    wallet: wallet ?? { balance_credits: 0, promo_credits: 0, updated_at: Date.now() },
    transactions,
  });
});

// AI Usage History
userRouter.get("/usage", (req: AuthedRequest, res) => {
  const uid = req.user!.id;
  const requests = db
    .prepare(
      "SELECT id, request_id, project_id, provider_slug, model_id, prompt_preview, status, input_tokens, output_tokens, billed_credits, duration_ms, error_message, created_at FROM ai_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 100"
    )
    .all(uid);
  const byModel = db
    .prepare(`
      SELECT model_id, provider_slug,
             COUNT(*) as calls,
             COALESCE(SUM(input_tokens), 0) as input_tokens,
             COALESCE(SUM(output_tokens), 0) as output_tokens,
             COALESCE(SUM(billed_credits), 0) as credits
      FROM ai_requests WHERE user_id = ?
      GROUP BY model_id, provider_slug
      ORDER BY credits DESC
    `)
    .all(uid);
  res.json({ requests, byModel });
});

// Top Up orders & real NeetPay invoice creation
userRouter.get("/orders", (req: AuthedRequest, res) => {
  const orders = db
    .prepare(
      "SELECT id, order_id, package_name, amount_idr, discount_idr, admin_fee_idr, total_idr, credits_to_add, coupon_code, status, payment_url, qr_string, provider_tx_id, expires_at, paid_at, created_at FROM topup_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
    )
    .all(req.user!.id);
  res.json({ orders });
});

userRouter.post("/topup", async (req: AuthedRequest, res) => {
  const uid = req.user!.id;
  const packageId = typeof req.body?.packageId === "string" ? req.body.packageId : "";
  const customAmount = typeof req.body?.customAmount === "number" ? Math.round(req.body.customAmount) : 0;
  const couponCode = typeof req.body?.couponCode === "string" ? req.body.couponCode.trim().toUpperCase() : "";
  const customerPhone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";

  const neetCfg = getNeetPayRuntimeConfig();
  if (!neetCfg.enabled || !neetCfg.apiKey) {
    res.status(503).json({
      error:
        "Payment gateway NeetPay belum diaktifkan atau API Key belum diisi oleh admin. Hubungi administrator atau konfigurasikan di /admin.",
    });
    return;
  }

  let pkgName = "Top Up Custom";
  let amountIdr = customAmount;
  let baseCredits = customAmount;
  let bonusCredits = 0;
  let matchedPackageId: string | null = null;

  if (packageId) {
    const pkg = db
      .prepare(
        "SELECT id, name, price_idr, credits, bonus_credits FROM credit_packages WHERE id = ? AND is_active = 1"
      )
      .get(packageId) as
      | { id: string; name: string; price_idr: number; credits: number; bonus_credits: number }
      | undefined;
    if (!pkg) {
      res.status(404).json({ error: "Paket top up tidak ditemukan." });
      return;
    }
    matchedPackageId = pkg.id;
    pkgName = pkg.name;
    amountIdr = pkg.price_idr;
    baseCredits = pkg.credits;
    bonusCredits = pkg.bonus_credits;
  }

  if (amountIdr < neetCfg.minTopup || amountIdr > neetCfg.maxTopup) {
    res.status(400).json({
      error: `Nominal top up harus antara Rp${neetCfg.minTopup.toLocaleString("id-ID")} dan Rp${neetCfg.maxTopup.toLocaleString("id-ID")}.`,
    });
    return;
  }

  let discountIdr = 0;
  let appliedCoupon: string | null = null;
  if (couponCode) {
    const cpn = db
      .prepare("SELECT * FROM coupons WHERE code = ? AND is_active = 1")
      .get(couponCode) as
      | {
          id: string;
          code: string;
          discount_type: string;
          discount_value: number;
          bonus_credits: number;
          max_uses: number;
          used_count: number;
          expires_at: number | null;
        }
      | undefined;
    if (!cpn) {
      res.status(400).json({ error: "Kode kupon tidak valid atau tidak aktif." });
      return;
    }
    if (cpn.expires_at && cpn.expires_at < Date.now()) {
      res.status(400).json({ error: "Kode kupon sudah kedaluwarsa." });
      return;
    }
    if (cpn.used_count >= cpn.max_uses) {
      res.status(400).json({ error: "Kuota kode kupon sudah habis." });
      return;
    }
    appliedCoupon = cpn.code;
    if (cpn.discount_type === "percent") {
      discountIdr = Math.round((amountIdr * Math.min(90, cpn.discount_value)) / 100);
    } else {
      discountIdr = Math.min(amountIdr - 1000, Math.round(cpn.discount_value));
    }
    bonusCredits += cpn.bonus_credits;
  }

  const totalIdr = Math.max(1000, amountIdr - discountIdr);
  const creditsToAdd = baseCredits + bonusCredits;
  const orderId = `VC-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const now = Date.now();
  const expiresAt = now + neetCfg.expiryMinutes * 60 * 1000;

  const adapter = createNeetPayAdapter({
    apiUrl: neetCfg.apiUrl,
    apiKey: neetCfg.apiKey,
    webhookSecret: neetCfg.webhookSecret,
  });

  const payRes = await adapter.createTransaction({
    orderId,
    amount: totalIdr,
    customerName: req.user!.name,
    customerPhone,
    description: `Top Up ${pkgName} - ${creditsToAdd.toLocaleString("id-ID")} kredit`,
  });

  if (!payRes.ok) {
    res.status(payRes.httpStatus || 502).json({
      error: payRes.error || "Gagal membuat tagihan pada NeetPay.",
    });
    return;
  }

  const dbOrderId = newId("ord");
  db.prepare(`
    INSERT INTO topup_orders
    (id, order_id, user_id, package_id, package_name, amount_idr, discount_idr, admin_fee_idr, total_idr, credits_to_add, coupon_code, status, payment_url, qr_string, provider_tx_id, expires_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)
  `).run(
    dbOrderId,
    orderId,
    uid,
    matchedPackageId,
    pkgName,
    amountIdr,
    discountIdr,
    totalIdr,
    creditsToAdd,
    appliedCoupon,
    payRes.paymentUrl ?? null,
    payRes.qrString ?? null,
    payRes.providerTxId ?? null,
    expiresAt,
    now,
    now
  );

  if (appliedCoupon) {
    db.prepare("UPDATE coupons SET used_count = used_count + 1 WHERE code = ?").run(appliedCoupon);
  }

  createNotification(
    uid,
    "Invoice Top Up Dibuat",
    `Order ${orderId} sebesar Rp${totalIdr.toLocaleString("id-ID")} menunggu pembayaran.`,
    "info"
  );

  res.status(201).json({
    order: {
      id: dbOrderId,
      order_id: orderId,
      package_name: pkgName,
      total_idr: totalIdr,
      credits_to_add: creditsToAdd,
      status: "pending",
      payment_url: payRes.paymentUrl ?? null,
      qr_string: payRes.qrString ?? null,
      expires_at: expiresAt,
    },
  });
});

// Subscriptions
userRouter.get("/subscriptions", (req: AuthedRequest, res) => {
  const current = db
    .prepare(
      "SELECT id, plan_code, billing_cycle, status, starts_at, ends_at FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
    )
    .get(req.user!.id);
  const plans = db
    .prepare("SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC")
    .all()
    .map((p) => {
      const r = p as Record<string, unknown>;
      return { ...r, features: JSON.parse(String(r.features_json || "[]")) };
    });
  res.json({ current, plans });
});

// Personal API keys (hashed at rest, shown once on creation)
userRouter.get("/api-keys", (req: AuthedRequest, res) => {
  const keys = db
    .prepare(
      "SELECT id, name, key_prefix, status, last_used_at, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC"
    )
    .all(req.user!.id);
  res.json({ keys });
});

userRouter.post("/api-keys", (req: AuthedRequest, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 60) : "";
  if (!name) {
    res.status(400).json({ error: "Nama API Key wajib diisi." });
    return;
  }
  const plaintext = generateOpaqueToken("vc_live");
  const keyHash = sha256Hex(plaintext);
  const prefix = `${plaintext.slice(0, 12)}••••`;
  const id = newId("key");
  db.prepare(
    "INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)"
  ).run(id, req.user!.id, name, prefix, keyHash, Date.now());
  res.status(201).json({
    id,
    name,
    keyPrefix: prefix,
    plaintextKey: plaintext, // Returned ONCE only!
  });
});

userRouter.delete("/api-keys/:id", (req: AuthedRequest, res) => {
  db.prepare("UPDATE api_keys SET status = 'revoked' WHERE id = ? AND user_id = ?").run(
    req.params.id,
    req.user!.id
  );
  res.json({ ok: true });
});

// Notifications
userRouter.get("/notifications", (req: AuthedRequest, res) => {
  const items = db
    .prepare(
      "SELECT id, title, message, type, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
    )
    .all(req.user!.id);
  res.json({ notifications: items });
});

userRouter.post("/notifications/read-all", (req: AuthedRequest, res) => {
  db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(req.user!.id);
  res.json({ ok: true });
});

// Support Tickets
userRouter.get("/support", (req: AuthedRequest, res) => {
  const tickets = db
    .prepare(
      "SELECT id, subject, category, priority, status, created_at, updated_at FROM support_tickets WHERE user_id = ? ORDER BY updated_at DESC"
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const enriched = tickets.map((t) => ({
    ...t,
    messages: db
      .prepare(
        "SELECT id, sender_role, message, created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC"
      )
      .all(String(t.id)),
  }));
  res.json({ tickets: enriched });
});

userRouter.post("/support", (req: AuthedRequest, res) => {
  const subject = typeof req.body?.subject === "string" ? req.body.subject.trim().slice(0, 120) : "";
  const category = typeof req.body?.category === "string" ? req.body.category.trim().slice(0, 40) : "general";
  const priority =
    req.body?.priority === "high" || req.body?.priority === "low" ? req.body.priority : "normal";
  const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 2000) : "";
  if (!subject || !message) {
    res.status(400).json({ error: "Subjek dan pesan wajib diisi." });
    return;
  }
  const now = Date.now();
  const ticketId = newId("tkt");
  db.prepare(
    "INSERT INTO support_tickets (id, user_id, subject, category, priority, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)"
  ).run(ticketId, req.user!.id, subject, category, priority, now, now);
  db.prepare(
    "INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, message, created_at) VALUES (?, ?, ?, 'user', ?, ?)"
  ).run(newId("tmsg"), ticketId, req.user!.id, message, now);
  res.status(201).json({ id: ticketId });
});

userRouter.post("/support/:id/reply", (req: AuthedRequest, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 2000) : "";
  const ticket = db
    .prepare("SELECT id FROM support_tickets WHERE id = ? AND user_id = ?")
    .get(req.params.id, req.user!.id);
  if (!ticket) {
    res.status(404).json({ error: "Tiket tidak ditemukan." });
    return;
  }
  if (!message) {
    res.status(400).json({ error: "Pesan tidak boleh kosong." });
    return;
  }
  const now = Date.now();
  db.prepare(
    "INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, message, created_at) VALUES (?, ?, ?, 'user', ?, ?)"
  ).run(newId("tmsg"), req.params.id, req.user!.id, message, now);
  db.prepare("UPDATE support_tickets SET updated_at = ?, status = 'open' WHERE id = ?").run(
    now,
    req.params.id
  );
  res.status(201).json({ ok: true });
});

/**
 * Verified, idempotent NeetPay webhook handler.
 * Never credits balance on unverified signatures, mismatched amounts, or duplicate deliveries.
 */
webhookRouter.post("/neetpay", (req, res) => {
  const neetCfg = getNeetPayRuntimeConfig();
  if (!neetCfg.webhookSecret) {
    res.status(503).json({ error: "Webhook secret NeetPay belum dikonfigurasi." });
    return;
  }

  const rawBody =
    typeof (req as { rawBody?: string }).rawBody === "string"
      ? (req as { rawBody?: string }).rawBody!
      : JSON.stringify(req.body ?? {});

  const sigHeader = String(
    req.headers["x-signature"] ||
      req.headers["x-neetpay-signature"] ||
      req.headers["x-webhook-signature"] ||
      ""
  );

  const adapter = createNeetPayAdapter({
    apiUrl: neetCfg.apiUrl,
    apiKey: neetCfg.apiKey,
    webhookSecret: neetCfg.webhookSecret,
  });

  const sigValid = adapter.verifyWebhookSignature(rawBody, sigHeader);
  const payload = (req.body ?? {}) as Record<string, unknown>;
  const data = (payload.data && typeof payload.data === "object"
    ? payload.data
    : payload) as Record<string, unknown>;

  const eventType = String(payload.event || payload.type || "unknown");
  const orderId = String(data.orderId || data.order_id || payload.orderId || "");
  const providerTxId = String(data.id || data.transactionId || "");
  const paidAmount = Number(data.amount ?? data.total ?? 0);
  const eventKey = `${eventType}:${orderId}:${providerTxId}`;

  // Store webhook delivery event (idempotency guard)
  try {
    db.prepare(`
      INSERT INTO payment_webhook_events
      (id, event_key, provider, event_type, order_id, signature_valid, processed, payload_summary, created_at)
      VALUES (?, ?, 'neetpay', ?, ?, ?, 0, ?, ?)
    `).run(
      newId("whk"),
      eventKey,
      eventType,
      orderId || null,
      sigValid ? 1 : 0,
      JSON.stringify({ eventType, orderId, paidAmount }).slice(0, 500),
      Date.now()
    );
  } catch {
    // Duplicate event delivery -> acknowledge idempotently
    res.status(200).json({ ok: true, duplicate: true });
    return;
  }

  if (!sigValid) {
    res.status(401).json({ error: "Signature webhook tidak valid." });
    return;
  }

  if (eventType !== "transaction.paid" || !orderId) {
    res.status(200).json({ ok: true, ignored: true });
    return;
  }

  const order = db
    .prepare("SELECT * FROM topup_orders WHERE order_id = ?")
    .get(orderId) as
    | {
        id: string;
        order_id: string;
        user_id: string;
        total_idr: number;
        credits_to_add: number;
        status: string;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: "Order tidak ditemukan." });
    return;
  }

  if (order.status === "success") {
    res.status(200).json({ ok: true, alreadyPaid: true });
    return;
  }

  if (paidAmount > 0 && Math.abs(paidAmount - order.total_idr) > 1) {
    res.status(400).json({ error: "Nominal pembayaran tidak sesuai dengan tagihan." });
    return;
  }

  const now = Date.now();
  const ledger = applyWalletLedgerEntry({
    userId: order.user_id,
    type: "topup",
    amountCredits: order.credits_to_add,
    idempotencyKey: `topup_order:${order.order_id}`,
    refType: "topup_order",
    refId: order.order_id,
    description: `Top Up berhasil (${order.order_id})`,
    createdBy: "neetpay_webhook",
  });

  db.prepare(
    "UPDATE topup_orders SET status = 'success', paid_at = ?, updated_at = ?, provider_tx_id = COALESCE(?, provider_tx_id) WHERE id = ?"
  ).run(now, now, providerTxId || null, order.id);
  db.prepare("UPDATE payment_webhook_events SET processed = 1 WHERE event_key = ?").run(eventKey);

  if (ledger.applied) {
    createNotification(
      order.user_id,
      "Top Up Berhasil",
      `Pembayaran ${order.order_id} terverifikasi. +${order.credits_to_add.toLocaleString("id-ID")} kredit telah masuk ke saldo Anda.`,
      "success"
    );
  }

  res.status(200).json({ ok: true, credited: ledger.applied });
});
