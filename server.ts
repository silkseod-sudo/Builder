import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { callBankAIChatCompletion } from "./server/adapters/bankai.ts";
import { resolveSessionUser, type AuthedRequest } from "./server/auth.ts";
import { decryptSecret, newId } from "./server/crypto.ts";
import { applyWalletLedgerEntry, db, initDatabase } from "./server/db.ts";
import { adminRouter } from "./server/routes/adminRoutes.ts";
import { authRouter } from "./server/routes/authRoutes.ts";
import { publicRouter, userRouter, webhookRouter } from "./server/routes/userRoutes.ts";

initDatabase();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

interface FileEntry {
  path: string;
  language: string;
  content: string;
}

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

interface AttachedImage {
  mimeType: string;
  data: string;
}

interface GenerateRequestBody {
  prompt: string;
  platform: "ios" | "android" | "web";
  projectId?: string;
  modelId?: string;
  providerSlug?: string;
  currentFiles?: FileEntry[];
  currentPreviewHtml?: string;
  history?: ChatTurn[];
  attachedImages?: AttachedImage[];
  errorContext?: string;
}

const SYSTEM_INSTRUCTION = `You are Vibra Code, an expert AI mobile app builder inspired by the open-source Vibra Code platform (Expo, React Native, Apple Human Interface Guidelines, and Material Design 3).

Your job is to transform plain-English descriptions (and optional UI screenshots/wireframes) into complete, richly interactive mobile or web applications.

You MUST return a single JSON object matching the requested schema with:
1. "appName": Short, natural product name (2-3 words max).
2. "bundleId": Clean reverse-domain bundle ID (e.g., "com.vibracode.dailyhabit").
3. "summary": Friendly, plain-language summary (2-4 concise sentences) explaining what you built or changed, mentioning the key interactive flows the user can try right now.
4. "accentColor": Primary hex color chosen thoughtfully for the app's domain (avoid generic purple/pink neon).
5. "previewHtml": A COMPLETE, self-contained HTML5 document (<!doctype html>...</html>) that runs immediately inside a sandboxed iframe with zero build step.
   Critical previewHtml rules:
   - Include clean CSS directly in a <style> block (do NOT rely on external CSS CDNs failing offline; use crisp system font stack -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif and clean CSS variables).
   - Design natively for mobile-first 390x844 (or responsive max-width container centered nicely for web apps).
   - Include safe top padding (padding-top: 52px on iOS or clean status spacing) so content never collides with a phone's Dynamic Island, and generous bottom padding so content scrolls cleanly above a bottom tab bar.
   - Make it GENUINELY INTERACTIVE with working vanilla JavaScript: multi-tab or multi-screen navigation, add/edit/toggle/delete items, filtering, modals/sheets, form validation, counters, live totals, charts built with crisp inline SVG, and smooth CSS transitions.
   - Persist app state inside localStorage with a unique key wrapped in try/catch.
   - NEVER use window.alert(), window.confirm(), or window.prompt() — build custom in-app sheets, modals, or toasts instead.
   - NEVER use external image URLs (no unsplash, picsum, placeholder.com, etc.). Use crisp inline SVGs, layered CSS gradients, clean typographic tiles, or initials avatars.
   - Populate with realistic starter content (at least 4-6 meaningful items/records).
6. "files": Array of 4 to 6 clean Expo Router / React Native source files matching the app design ("app/_layout.tsx", "app/index.tsx", components, "state/useAppStore.ts", "app.json").
7. "changedFiles": Array of file paths that were created or modified in this turn.

When modifying an existing app:
- Preserve all working features and visual language unless asked to change them.
- If "errorContext" is provided, diagnose the exact JavaScript runtime error and fix its root cause cleanly.`;

const GENERATE_SCHEMA = {
  type: "object",
  properties: {
    appName: { type: "string" },
    bundleId: { type: "string" },
    summary: { type: "string" },
    accentColor: { type: "string" },
    previewHtml: { type: "string" },
    files: {
      type: "array",
      items: {
        type: "object",
        properties: {
          path: { type: "string" },
          language: { type: "string" },
          content: { type: "string" },
        },
        required: ["path", "language", "content"],
      },
    },
    changedFiles: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["appName", "bundleId", "summary", "accentColor", "previewHtml", "files", "changedFiles"],
};

const app = express();
app.use(
  express.json({
    limit: "12mb",
    verify: (req, _res, buf) => {
      (req as unknown as { rawBody?: string }).rawBody = buf.toString("utf8");
    },
  })
);

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    database: "sqlite",
  });
});

app.use("/api/auth", authRouter);
app.use("/api/public", publicRouter);
app.use("/api/user", userRouter);
app.use("/api/admin", adminRouter);
app.use("/api/webhooks", webhookRouter);

app.post("/api/refine-prompt", async (req: AuthedRequest, res) => {
  try {
    const rawPrompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const platform = req.body?.platform || "ios";
    if (!rawPrompt) {
      res.status(400).json({ error: "Masukkan ide aplikasi terlebih dahulu." });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY belum dikonfigurasi di Settings > Secrets." });
      return;
    }

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are a senior mobile product designer. Rewrite the user's brief app idea into a crisp, concrete 3-4 sentence specification describing screens, core interactions, visual aesthetic, and sample data. Output plain text only with no markdown headings or bullet points.",
      input: `Platform: ${platform}\nIdea: ${rawPrompt}`,
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const refined = interaction.output_text?.trim();
    if (!refined) {
      res.status(502).json({ error: "Gagal menyempurnakan prompt. Silakan coba lagi." });
      return;
    }
    res.json({ refined });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal menyempurnakan prompt.";
    res.status(500).json({ error: message });
  }
});

app.post("/api/generate", async (req: AuthedRequest, res) => {
  const startedAt = Date.now();
  const requestId = newId("req");
  const authUser = resolveSessionUser(req);

  const body = req.body as GenerateRequestBody;
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const platform = body?.platform === "android" || body?.platform === "web" ? body.platform : "ios";

  if (!prompt && !body?.errorContext) {
    res.status(400).json({ error: "Deskripsikan aplikasi atau perubahan yang diinginkan." });
    return;
  }

  // Pick selected model or default active model
  const requestedModelId = typeof body?.modelId === "string" ? body.modelId.trim() : "";
  let modelRow = requestedModelId
    ? (db
        .prepare("SELECT * FROM ai_models WHERE model_id = ? AND is_enabled = 1 LIMIT 1")
        .get(requestedModelId) as Record<string, unknown> | undefined)
    : undefined;

  if (!modelRow) {
    modelRow = db
      .prepare(
        "SELECT m.* FROM ai_models m JOIN ai_providers p ON p.slug = m.provider_slug WHERE m.is_enabled = 1 AND p.is_enabled = 1 ORDER BY m.is_default DESC, m.created_at ASC LIMIT 1"
      )
      .get() as Record<string, unknown> | undefined;
  }

  const providerSlug = String(modelRow?.provider_slug || "gemini");
  const modelId = String(modelRow?.model_id || "gemini-helium");
  const inPrice = Number(modelRow?.input_price_per_1k ?? 2);
  const outPrice = Number(modelRow?.output_price_per_1k ?? 6);
  const provInCost = Number(modelRow?.provider_input_cost_per_1k ?? 1);
  const provOutCost = Number(modelRow?.provider_output_cost_per_1k ?? 3);
  const fixedFee = Number(modelRow?.fixed_fee_credits ?? 150);

  // If authenticated, check wallet balance before generation
  if (authUser) {
    const wallet = db
      .prepare("SELECT balance_credits FROM wallets WHERE user_id = ?")
      .get(authUser.id) as { balance_credits: number } | undefined;
    const minRequired = Math.max(fixedFee, 50);
    if (!wallet || wallet.balance_credits < minRequired) {
      res.status(402).json({
        error: `Saldo kredit tidak mencukupi (minimal ${minRequired.toLocaleString("id-ID")} kredit). Silakan lakukan Top Up terlebih dahulu.`,
      });
      return;
    }
  } else {
    // Allow guest preview only if no user accounts exist? No — require login if user accounts exist or prompt cleanly.
    res.status(401).json({
      error: "Silakan masuk atau daftar akun terlebih dahulu untuk menjalankan AI App Builder.",
    });
    return;
  }

  const sections: string[] = [];
  sections.push(
    `Target platform: ${
      platform === "ios"
        ? "iOS (Apple HIG, Dynamic Island top padding ~52px, clean bottom tab bar)"
        : platform === "android"
          ? "Android (Material Design 3 tonal surfaces, floating action button / bottom nav bar)"
          : "Responsive Web App (modern desktop & mobile layout)"
    }`
  );
  if (body.history && body.history.length > 0) {
    sections.push(
      "Recent conversation context:\n" +
        body.history
          .slice(-6)
          .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
          .join("\n")
    );
  }
  if (body.currentPreviewHtml) {
    const trimmed =
      body.currentPreviewHtml.length > 36000
        ? body.currentPreviewHtml.slice(0, 36000)
        : body.currentPreviewHtml;
    sections.push(`Current preview.html:\n${trimmed}`);
  }
  if (body.errorContext) {
    sections.push(`Runtime error reported by preview iframe:\n${body.errorContext}`);
  }
  sections.push(
    body.currentPreviewHtml
      ? `Requested update:\n${prompt || "Fix the runtime error while preserving all features."}`
      : `Build this application from scratch:\n${prompt}`
  );
  const textInput = sections.join("\n\n");

  try {
    let rawJson = "";
    let inputTokens = 0;
    let outputTokens = 0;

    if (providerSlug === "bankai") {
      const prov = db.prepare("SELECT * FROM ai_providers WHERE slug = 'bankai'").get() as
        | {
            base_url: string;
            api_key_enc: string;
            timeout_ms: number;
            max_retries: number;
            is_enabled: number;
          }
        | undefined;
      if (!prov || !prov.is_enabled) {
        throw new Error("Provider BankAI sedang dinonaktifkan oleh admin.");
      }
      const bankaiKey = prov.api_key_enc
        ? decryptSecret(prov.api_key_enc)
        : process.env.BANKAI_API_KEY || "";
      const completion = await callBankAIChatCompletion(
        {
          baseUrl: prov.base_url,
          apiKey: bankaiKey,
          timeoutMs: prov.timeout_ms,
          maxRetries: prov.max_retries,
        },
        modelId,
        [
          {
            role: "system",
            content:
              SYSTEM_INSTRUCTION +
              '\nRespond ONLY with a valid raw JSON object matching keys: appName, bundleId, summary, accentColor, previewHtml, files, changedFiles.',
          },
          { role: "user", content: textInput },
        ],
        true
      );
      rawJson = completion.text.trim();
      inputTokens = completion.inputTokens;
      outputTokens = completion.outputTokens;
    } else {
      if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY belum dikonfigurasi di Settings > Secrets.");
      }
      const images = Array.isArray(body.attachedImages) ? body.attachedImages.slice(0, 3) : [];
      const inputPayload =
        images.length > 0
          ? [
              ...images.map((img) => ({
                type: "image" as const,
                mime_type: img.mimeType || "image/png",
                data: img.data,
              })),
              { type: "text" as const, text: textInput },
            ]
          : textInput;

      const interaction = await ai.interactions.create({
        model: modelId || "gemini-helium",
        system_instruction: SYSTEM_INSTRUCTION,
        input: inputPayload,
        generation_config: { thinking_level: "medium" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: GENERATE_SCHEMA,
        },
        store: false,
      });
      rawJson = interaction.output_text?.trim() || "";
      inputTokens = Math.ceil(textInput.length / 4);
      outputTokens = Math.ceil(rawJson.length / 4);
    }

    if (!rawJson) {
      throw new Error("Provider AI mengembalikan respons kosong.");
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawJson) as Record<string, unknown>;
    } catch {
      const start = rawJson.indexOf("{");
      const end = rawJson.lastIndexOf("}");
      if (start !== -1 && end > start) {
        parsed = JSON.parse(rawJson.slice(start, end + 1)) as Record<string, unknown>;
      } else {
        throw new Error("Respons JSON dari provider AI tidak valid.");
      }
    }

    const previewHtml = typeof parsed.previewHtml === "string" ? parsed.previewHtml : "";
    if (!previewHtml.trim()) {
      throw new Error("Hasil AI tidak menyertakan HTML preview yang valid.");
    }
    const files = Array.isArray(parsed.files) ? (parsed.files as FileEntry[]) : [];
    const changedFiles = Array.isArray(parsed.changedFiles)
      ? (parsed.changedFiles as string[])
      : ["preview.html", ...files.map((f) => f.path)];

    const billedCredits = Math.max(
      fixedFee,
      Math.round(fixedFee + (inputTokens / 1000) * inPrice + (outputTokens / 1000) * outPrice)
    );
    const providerCost = Math.round(
      (inputTokens / 1000) * provInCost + (outputTokens / 1000) * provOutCost
    );
    const durationMs = Date.now() - startedAt;

    // Atomic idempotent billing debit
    const ledger = applyWalletLedgerEntry({
      userId: authUser.id,
      type: "ai_usage",
      amountCredits: -billedCredits,
      idempotencyKey: `ai_req:${requestId}`,
      refType: "ai_request",
      refId: requestId,
      description: `AI generation (${modelId})`,
      createdBy: "system",
      allowNegative: true,
    });

    db.prepare(`
      INSERT INTO ai_requests
      (id, request_id, user_id, project_id, provider_slug, model_id, prompt_preview, status, input_tokens, output_tokens, provider_cost_idr, billed_credits, duration_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'success', ?, ?, ?, ?, ?, ?)
    `).run(
      newId("air"),
      requestId,
      authUser.id,
      body.projectId ?? null,
      providerSlug,
      modelId,
      prompt.slice(0, 180),
      inputTokens,
      outputTokens,
      providerCost,
      billedCredits,
      durationMs,
      Date.now()
    );

    // Persist snapshot & messages if project belongs to authenticated user
    let savedSnapshotId: string | undefined;
    if (body.projectId) {
      const owned = db
        .prepare("SELECT id FROM projects WHERE id = ? AND user_id = ?")
        .get(body.projectId, authUser.id);
      if (owned) {
        const now = Date.now();
        savedSnapshotId = newId("snap");
        const appName = typeof parsed.appName === "string" ? parsed.appName : "Untitled App";
        const bundleId = typeof parsed.bundleId === "string" ? parsed.bundleId : "com.vibracode.app";
        const accentColor = typeof parsed.accentColor === "string" ? parsed.accentColor : "#3B82F6";

        db.prepare(`
          INSERT INTO project_versions (id, project_id, label, preview_html, files_json, changed_files_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          savedSnapshotId,
          body.projectId,
          prompt.slice(0, 40) || "AI update",
          previewHtml,
          JSON.stringify(files),
          JSON.stringify(changedFiles),
          now
        );

        db.prepare(`
          INSERT INTO project_messages (id, project_id, role, content, changed_files_json, snapshot_id, error, created_at)
          VALUES (?, ?, 'user', ?, '[]', NULL, 0, ?)
        `).run(newId("msg"), body.projectId, prompt || "Fix runtime error", now);

        db.prepare(`
          INSERT INTO project_messages (id, project_id, role, content, changed_files_json, snapshot_id, error, created_at)
          VALUES (?, ?, 'assistant', ?, ?, ?, 0, ?)
        `).run(
          newId("msg"),
          body.projectId,
          typeof parsed.summary === "string" ? parsed.summary : "Aplikasi berhasil diperbarui.",
          JSON.stringify(changedFiles),
          savedSnapshotId,
          now + 1
        );

        db.prepare(`
          UPDATE projects
          SET name = ?, bundle_id = ?, accent_color = ?, preview_html = ?, files_json = ?, current_snapshot_id = ?, updated_at = ?
          WHERE id = ? AND user_id = ?
        `).run(
          appName,
          bundleId,
          accentColor,
          previewHtml,
          JSON.stringify(files),
          savedSnapshotId,
          now,
          body.projectId,
          authUser.id
        );
      }
    }

    res.json({
      requestId,
      appName: typeof parsed.appName === "string" ? parsed.appName : "Untitled App",
      bundleId: typeof parsed.bundleId === "string" ? parsed.bundleId : "com.vibracode.generated",
      summary:
        typeof parsed.summary === "string"
          ? parsed.summary
          : "Aplikasi berhasil dibuat dan dimuat pada preview langsung.",
      accentColor: typeof parsed.accentColor === "string" ? parsed.accentColor : "#3B82F6",
      previewHtml,
      files,
      changedFiles,
      snapshotId: savedSnapshotId,
      billing: {
        providerSlug,
        modelId,
        inputTokens,
        outputTokens,
        billedCredits,
        balanceAfter: ledger.balanceAfter,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal menjalankan AI generation.";
    db.prepare(`
      INSERT INTO ai_requests
      (id, request_id, user_id, project_id, provider_slug, model_id, prompt_preview, status, duration_ms, error_message, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'error', ?, ?, ?)
    `).run(
      newId("air"),
      requestId,
      authUser.id,
      body.projectId ?? null,
      providerSlug,
      modelId,
      prompt.slice(0, 180),
      Date.now() - startedAt,
      message.slice(0, 500),
      Date.now()
    );
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Vibra Code SaaS server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
