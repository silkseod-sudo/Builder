# Vibra Code SaaS — Panduan Arsitektur & Integrasi

## Arsitektur Berjalan di Lingkungan Ini
Aplikasi ini dijalankan sebagai full-stack TypeScript menggunakan **React + Vite + Express (`server.ts`) + Node.js SQLite (`data/vibracode.sqlite`)** dengan WAL mode, prepared statements, transaksi atomik, dan proteksi RBAC di server.

> Catatan adaptasi runtime: Template lingkungan hosting ini berbasis React + Vite + Express (bukan Next.js 15 / Convex / Clerk / E2B / Inngest). Seluruh fungsi autentikasi, RBAC, wallet ledger atomik, AI routing, webhook pembayaran, dan panel `/admin` diimplementasikan nyata pada Express + SQLite.

## Integrasi BankAI (`https://bankai.web.id/docs`)
Endpoint terverifikasi yang digunakan di `server/adapters/bankai.ts`:
- `POST {BASE_URL}/chat/completions` (header `Authorization: Bearer <API_KEY>`)
- `GET {BASE_URL}/v1/quota` (cek kuota & tes koneksi dari `/admin -> AI Engine`)
- `GET {BASE_URL}/v1/models` (opsional jika didukung; jika tidak, tambahkan model manual di `/admin`)

Provider **Google Gemini (`gemini-helium`)** bawaan tetap aktif sebagai default agar AI App Builder langsung dapat dipakai sebelum API Key BankAI diisi.

## Integrasi NeetPay (`https://neetpay.web.id`)
Endpoint terverifikasi yang digunakan di `server/adapters/neetpay.ts`:
- `POST {API_URL}/transactions` (header `X-API-KEY: <API_KEY>`, body `{ orderId, amount, customerName, customerPhone }`)
- Webhook callback: `POST /api/webhooks/neetpay`
  - Event: `transaction.paid`
  - Verifikasi HMAC-SHA256 (`crypto.timingSafeEqual`) terhadap `rawBody`
  - Proteksi duplikasi via tabel `payment_webhook_events(event_key UNIQUE)` dan ledger `idempotency_key`
  - Penambahan saldo hanya dilakukan bila signature sah, status belum `success`, dan nominal cocok

> Status awal: Integrasi BankAI & NeetPay berstatus **belum aktif** sampai admin memasukkan kredensial asli melalui `/admin` atau Environment Variables (`.env`).

## Setup Awal Super Admin
Pada instalasi baru tanpa admin, buka `/login` atau `/admin`. Form **Setup Super Admin sekali pakai** akan muncul otomatis dan langsung terkunci secara atomik setelah akun pertama berhasil dibuat. Opsional: set `ADMIN_SETUP_KEY` di environment untuk melindungi endpoint `/api/auth/setup-admin`.

## Variabel Environment
Lihat `.env.example` untuk daftar lengkap: `GEMINI_API_KEY`, `BANKAI_API_KEY`, `BANKAI_BASE_URL`, `NEETPAY_API_KEY`, `NEETPAY_API_URL`, `NEETPAY_WEBHOOK_SECRET`, `ENCRYPTION_KEY`, `ADMIN_SETUP_KEY`.
