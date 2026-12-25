import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Use an isolated temp database for automated verification
const tmpDb = path.join(os.tmpdir(), `vibra_test_${Date.now()}.sqlite`);
process.env.SQLITE_DB_PATH = tmpDb;

const { applyWalletLedgerEntry, db, initDatabase } = await import("../db.ts");
const { createNeetPayAdapter } = await import("../adapters/neetpay.ts");
const { checkBankAIQuota } = await import("../adapters/bankai.ts");
const { decryptSecret, encryptSecret, hashPassword, verifyPassword } = await import("../crypto.ts");
const { hasPermission } = await import("../auth.ts");

initDatabase();

// 1. Crypto & password hashing
const pwHash = hashPassword("SuperSecret!23");
assert.equal(verifyPassword("SuperSecret!23", pwHash), true);
assert.equal(verifyPassword("WrongPassword", pwHash), false);

const enc = encryptSecret("sk-bankai-test-12345");
assert.notEqual(enc, "sk-bankai-test-12345");
assert.equal(decryptSecret(enc), "sk-bankai-test-12345");

// 2. RBAC permissions
assert.equal(hasPermission("user", "admin.dashboard"), false);
assert.equal(hasPermission("finance_admin", "admin.orders.reconcile"), true);
assert.equal(hasPermission("finance_admin", "admin.settings.manage"), false);
assert.equal(hasPermission("support_admin", "admin.support.manage"), true);
assert.equal(hasPermission("super_admin", "admin.roles.manage"), true);

// 3. Atomic & idempotent wallet ledger
const userId = "usr_test_ledger";
db.prepare(
  "INSERT INTO users (id, email, name, password_hash, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'user', 'active', ?, ?)"
).run(userId, "test@example.com", "Test User", pwHash, Date.now(), Date.now());

const firstCredit = applyWalletLedgerEntry({
  userId,
  type: "topup",
  amountCredits: 10000,
  idempotencyKey: "topup_order:ORD-1",
  description: "Top up test",
});
assert.equal(firstCredit.applied, true);
assert.equal(firstCredit.balanceAfter, 10000);

// Duplicate idempotency key must NOT credit twice
const dupCredit = applyWalletLedgerEntry({
  userId,
  type: "topup",
  amountCredits: 10000,
  idempotencyKey: "topup_order:ORD-1",
  description: "Top up duplicate",
});
assert.equal(dupCredit.applied, false);
assert.equal(dupCredit.balanceAfter, 10000);

// Insufficient balance must throw
assert.throws(() => {
  applyWalletLedgerEntry({
    userId,
    type: "ai_usage",
    amountCredits: -20000,
    description: "Overdraft attempt",
  });
});

// 4. NeetPay webhook HMAC verification
const adapter = createNeetPayAdapter({
  apiUrl: "https://api.neetpay.web.id/v1",
  apiKey: "",
  webhookSecret: "test_secret_hmac",
});
const sampleBody = JSON.stringify({ event: "transaction.paid", data: { orderId: "VC-1", amount: 50000 } });
const validSig = crypto.createHmac("sha256", "test_secret_hmac").update(sampleBody).digest("hex");
assert.equal(adapter.verifyWebhookSignature(sampleBody, validSig), true);
assert.equal(adapter.verifyWebhookSignature(sampleBody, "deadbeef"), false);

// Unconfigured NeetPay must refuse fake transaction creation
const payAttempt = await adapter.createTransaction({
  orderId: "VC-1",
  amount: 50000,
  customerName: "Test",
});
assert.equal(payAttempt.ok, false);
assert.equal(payAttempt.httpStatus, 503);

// 5. Unconfigured BankAI must report unconfigured honestly
const quotaRes = await checkBankAIQuota({
  baseUrl: "https://bankai.web.id/api",
  apiKey: "",
  timeoutMs: 5000,
  maxRetries: 0,
});
assert.equal(quotaRes.ok, false);

db.close();
try {
  fs.unlinkSync(tmpDb);
  fs.unlinkSync(`${tmpDb}-wal`);
  fs.unlinkSync(`${tmpDb}-shm`);
} catch {
  // Ignore temp cleanup errors
}

console.log("ALL SAAS BACKEND TESTS PASSED");
