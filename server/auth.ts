import type { Request, Response, NextFunction } from "express";
import { generateOpaqueToken, sha256Hex } from "./crypto.ts";
import { db, type UserRole } from "./db.ts";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: string;
  daily_limit_credits: number;
  monthly_limit_credits: number;
  created_at: number;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  sessionTokenHash?: string;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export const ADMIN_ROLES: UserRole[] = [
  "super_admin",
  "admin",
  "finance_admin",
  "support_admin",
  "moderator",
];

export type Permission =
  | "admin.dashboard"
  | "admin.users.read"
  | "admin.users.write"
  | "admin.users.balance"
  | "admin.ai.manage"
  | "admin.payments.manage"
  | "admin.orders.read"
  | "admin.orders.reconcile"
  | "admin.packages.manage"
  | "admin.projects.manage"
  | "admin.support.manage"
  | "admin.audit.read"
  | "admin.settings.manage"
  | "admin.roles.manage";

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  user: [],
  moderator: ["admin.dashboard", "admin.users.read", "admin.projects.manage", "admin.audit.read"],
  support_admin: ["admin.dashboard", "admin.users.read", "admin.support.manage", "admin.projects.manage"],
  finance_admin: [
    "admin.dashboard",
    "admin.users.read",
    "admin.users.balance",
    "admin.orders.read",
    "admin.orders.reconcile",
    "admin.packages.manage",
    "admin.payments.manage",
    "admin.audit.read",
  ],
  admin: [
    "admin.dashboard",
    "admin.users.read",
    "admin.users.write",
    "admin.users.balance",
    "admin.ai.manage",
    "admin.payments.manage",
    "admin.orders.read",
    "admin.orders.reconcile",
    "admin.packages.manage",
    "admin.projects.manage",
    "admin.support.manage",
    "admin.audit.read",
  ],
  super_admin: [
    "admin.dashboard",
    "admin.users.read",
    "admin.users.write",
    "admin.users.balance",
    "admin.ai.manage",
    "admin.payments.manage",
    "admin.orders.read",
    "admin.orders.reconcile",
    "admin.packages.manage",
    "admin.projects.manage",
    "admin.support.manage",
    "admin.audit.read",
    "admin.settings.manage",
    "admin.roles.manage",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[role] ?? []).includes(permission);
}

export function createSession(userId: string): { token: string; expiresAt: number } {
  const token = generateOpaqueToken("vs");
  const tokenHash = sha256Hex(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(tokenHash, userId, expiresAt, now);
  return { token, expiresAt };
}

export function revokeSession(tokenHash: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

export function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function resolveSessionUser(req: AuthedRequest): AuthUser | null {
  const token = getBearerToken(req);
  if (!token) return null;
  const tokenHash = sha256Hex(token);
  const row = db
    .prepare(`
      SELECT u.id, u.email, u.name, u.role, u.status, u.daily_limit_credits, u.monthly_limit_credits, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as (AuthUser & { expires_at: number }) | undefined;

  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  if (row.status !== "active") return null;

  req.sessionTokenHash = tokenHash;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.status,
    daily_limit_credits: row.daily_limit_credits,
    monthly_limit_credits: row.monthly_limit_credits,
    created_at: row.created_at,
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = resolveSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Autentikasi diperlukan. Silakan masuk terlebih dahulu." });
    return;
  }
  req.user = user;
  next();
}

export function requirePermission(permission: Permission) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ error: "Autentikasi admin diperlukan." });
      return;
    }
    if (!hasPermission(user.role, permission)) {
      res.status(403).json({ error: "Akses ditolak. Peran Anda tidak memiliki izin untuk tindakan ini." });
      return;
    }
    req.user = user;
    next();
  };
}
