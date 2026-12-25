import { Router } from "express";
import {
  ADMIN_ROLES,
  createSession,
  requireAuth,
  revokeSession,
  type AuthedRequest,
} from "../auth.ts";
import { hashPassword, newId, verifyPassword } from "../crypto.ts";
import {
  applyWalletLedgerEntry,
  createNotification,
  db,
  getSetting,
  logAudit,
  runInTransaction,
} from "../db.ts";

export const authRouter = Router();

function getAdminCount(): number {
  const placeholders = ADMIN_ROLES.map(() => "?").join(",");
  const row = db
    .prepare(`SELECT COUNT(*) as c FROM users WHERE role IN (${placeholders})`)
    .get(...ADMIN_ROLES) as { c: number };
  return row.c;
}

authRouter.get("/status", (_req, res) => {
  res.json({
    needsAdminSetup: getAdminCount() === 0,
    requiresSetupKey: Boolean(process.env.ADMIN_SETUP_KEY?.trim()),
    registrationEnabled: getSetting("registration_enabled", "true") === "true",
    maintenanceMode: getSetting("maintenance_mode", "false") === "true",
  });
});

/**
 * One-time bootstrap endpoint to claim the initial Super Admin account.
 * Atomically locks itself once any admin exists.
 */
authRouter.post("/setup-admin", (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const setupKey = typeof req.body?.setupKey === "string" ? req.body.setupKey : "";

  const envSetupKey = process.env.ADMIN_SETUP_KEY?.trim() || "";
  if (envSetupKey && setupKey !== envSetupKey) {
    res.status(403).json({ error: "ADMIN_SETUP_KEY tidak valid." });
    return;
  }
  if (!name || !email.includes("@") || password.length < 8) {
    res.status(400).json({ error: "Nama, email valid, dan password minimal 8 karakter wajib diisi." });
    return;
  }

  try {
    const result = runInTransaction(() => {
      if (getAdminCount() > 0) {
        throw new Error("ADMIN_ALREADY_EXISTS");
      }
      const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as
        | { id: string }
        | undefined;
      if (existing) {
        throw new Error("EMAIL_TAKEN");
      }
      const userId = newId("usr");
      const now = Date.now();
      db.prepare(`
        INSERT INTO users (id, email, name, password_hash, role, status, daily_limit_credits, monthly_limit_credits, created_at, updated_at, last_login_at)
        VALUES (?, ?, ?, ?, 'super_admin', 'active', 10000000, 100000000, ?, ?, ?)
      `).run(userId, email, name, hashPassword(password), now, now, now);

      db.prepare(
        "INSERT OR IGNORE INTO wallets (user_id, balance_credits, promo_credits, updated_at) VALUES (?, 0, 0, ?)"
      ).run(userId, now);

      return { userId };
    });

    const bonus = Number(getSetting("signup_bonus_credits", "5000")) || 5000;
    if (bonus > 0) {
      applyWalletLedgerEntry({
        userId: result.userId,
        type: "bonus",
        amountCredits: bonus,
        idempotencyKey: `signup_bonus:${result.userId}`,
        refType: "system",
        refId: result.userId,
        description: "Kredit awal pendaftaran Super Admin",
        createdBy: "system",
      });
    }

    logAudit({
      adminId: result.userId,
      adminEmail: email,
      action: "admin.bootstrap_claimed",
      targetType: "user",
      targetId: result.userId,
      details: { role: "super_admin" },
    });

    const session = createSession(result.userId);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: result.userId,
        email,
        name,
        role: "super_admin",
        status: "active",
      },
    });
  } catch (err: unknown) {
    const code = err instanceof Error ? err.message : "";
    if (code === "ADMIN_ALREADY_EXISTS") {
      res.status(409).json({ error: "Akun Super Admin sudah dikonfigurasi. Silakan masuk." });
      return;
    }
    if (code === "EMAIL_TAKEN") {
      res.status(409).json({ error: "Email tersebut sudah terdaftar." });
      return;
    }
    res.status(500).json({ error: "Gagal menyiapkan akun Super Admin." });
  }
});

authRouter.post("/register", (req, res) => {
  if (getSetting("registration_enabled", "true") !== "true") {
    res.status(403).json({ error: "Registrasi pengguna baru sedang ditutup sementara oleh admin." });
    return;
  }

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!name || !email.includes("@") || password.length < 8) {
    res.status(400).json({ error: "Nama, email valid, dan password minimal 8 karakter wajib diisi." });
    return;
  }

  try {
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as
      | { id: string }
      | undefined;
    if (existing) {
      res.status(409).json({ error: "Email sudah terdaftar. Silakan masuk." });
      return;
    }

    const userId = newId("usr");
    const now = Date.now();
    db.prepare(`
      INSERT INTO users (id, email, name, password_hash, role, status, created_at, updated_at, last_login_at)
      VALUES (?, ?, ?, ?, 'user', 'active', ?, ?, ?)
    `).run(userId, email, name, hashPassword(password), now, now, now);

    db.prepare(
      "INSERT OR IGNORE INTO wallets (user_id, balance_credits, promo_credits, updated_at) VALUES (?, 0, 0, ?)"
    ).run(userId, now);

    const bonus = Number(getSetting("signup_bonus_credits", "5000")) || 0;
    if (bonus > 0) {
      applyWalletLedgerEntry({
        userId,
        type: "bonus",
        amountCredits: bonus,
        idempotencyKey: `signup_bonus:${userId}`,
        refType: "signup",
        refId: userId,
        description: "Bonus kredit selamat datang",
        createdBy: "system",
      });
    }

    // Default free subscription
    const defaultPlan = getSetting("default_plan", "free");
    db.prepare(`
      INSERT INTO subscriptions (id, user_id, plan_code, billing_cycle, status, starts_at, ends_at, created_at)
      VALUES (?, ?, ?, 'monthly', 'active', ?, ?, ?)
    `).run(newId("sub"), userId, defaultPlan, now, now + 1000 * 60 * 60 * 24 * 365, now);

    createNotification(
      userId,
      "Selamat datang di Vibra Code",
      bonus > 0
        ? `Akun aktif dengan bonus ${bonus.toLocaleString("id-ID")} kredit untuk mulai membangun aplikasi.`
        : "Akun Anda siap digunakan.",
      "success"
    );

    const session = createSession(userId);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: { id: userId, email, name, role: "user", status: "active" },
    });
  } catch (err: unknown) {
    console.error("[register]", err);
    res.status(500).json({ error: "Registrasi gagal diproses." });
  }
});

authRouter.post("/login", (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    res.status(400).json({ error: "Email dan password wajib diisi." });
    return;
  }

  const user = db
    .prepare(
      "SELECT id, email, name, password_hash, role, status FROM users WHERE email = ?"
    )
    .get(email) as
    | { id: string; email: string; name: string; password_hash: string; role: string; status: string }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: "Email atau password tidak sesuai." });
    return;
  }
  if (user.status !== "active") {
    res.status(403).json({
      error:
        user.status === "banned"
          ? "Akun ini telah diblokir oleh administrator."
          : "Akun ini sedang dinonaktifkan.",
    });
    return;
  }

  db.prepare("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?").run(
    Date.now(),
    Date.now(),
    user.id
  );
  const session = createSession(user.id);
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
    },
  });
});

authRouter.post("/logout", requireAuth, (req: AuthedRequest, res) => {
  if (req.sessionTokenHash) {
    revokeSession(req.sessionTokenHash);
  }
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const wallet = db
    .prepare("SELECT balance_credits, promo_credits FROM wallets WHERE user_id = ?")
    .get(user.id) as { balance_credits: number; promo_credits: number } | undefined;
  const sub = db
    .prepare(
      "SELECT plan_code, billing_cycle, status, ends_at FROM subscriptions WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1"
    )
    .get(user.id) as
    | { plan_code: string; billing_cycle: string; status: string; ends_at: number }
    | undefined;

  res.json({
    user,
    wallet: wallet ?? { balance_credits: 0, promo_credits: 0 },
    subscription: sub ?? { plan_code: "free", billing_cycle: "monthly", status: "active", ends_at: 0 },
  });
});

authRouter.patch("/profile", requireAuth, (req: AuthedRequest, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 80) {
    res.status(400).json({ error: "Nama wajib diisi (maks 80 karakter)." });
    return;
  }
  db.prepare("UPDATE users SET name = ?, updated_at = ? WHERE id = ?").run(
    name,
    Date.now(),
    req.user!.id
  );
  res.json({ ok: true, name });
});

authRouter.patch("/password", requireAuth, (req: AuthedRequest, res) => {
  const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (newPassword.length < 8) {
    res.status(400).json({ error: "Password baru minimal 8 karakter." });
    return;
  }
  const row = db
    .prepare("SELECT password_hash FROM users WHERE id = ?")
    .get(req.user!.id) as { password_hash: string };
  if (!verifyPassword(currentPassword, row.password_hash)) {
    res.status(400).json({ error: "Password saat ini tidak sesuai." });
    return;
  }
  db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
    hashPassword(newPassword),
    Date.now(),
    req.user!.id
  );
  res.json({ ok: true });
});
