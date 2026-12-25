import { useState } from "react";
import { ArrowRight, Check, Moon, Sun } from "lucide-react";
import { STARTER_TEMPLATES } from "../data/templates";
import type { StarterTemplate } from "../types";
import { formatCredits, formatIdr } from "../utils/api";
import { TemplateCard } from "./TemplateCard";

export interface PublicCatalog {
  platformName: string;
  supportEmail: string;
  telegramUrl: string;
  maintenanceMode: boolean;
  registrationEnabled: boolean;
  paymentConfigured: boolean;
  packages: Array<{
    id: string;
    code: string;
    name: string;
    price_idr: number;
    credits: number;
    bonus_credits: number;
  }>;
  plans: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    monthly_price_idr: number;
    yearly_price_idr: number;
    monthly_credits: number;
    max_projects: number;
    features: string[];
  }>;
  models: Array<{
    id: string;
    provider_slug: string;
    model_id: string;
    display_name: string;
    category: string;
    input_price_per_1k: number;
    output_price_per_1k: number;
    fixed_fee_credits: number;
    is_default: number;
  }>;
}

interface LandingPageProps {
  catalog: PublicCatalog | null;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  isSignedIn: boolean;
  isAdmin: boolean;
  onGoLogin: () => void;
  onGoRegister: () => void;
  onGoDashboard: () => void;
  onGoAdmin: () => void;
  onSelectTemplate: (tpl: StarterTemplate) => void;
}

const FAQ_ITEMS = [
  {
    q: "Bagaimana cara kerja sistem kredit AI di Vibra Code?",
    a: "Setiap generasi aplikasi menghitung biaya secara transparan dari tarif tetap per generasi ditambah pemakaian token aktual input/output sesuai model AI yang aktif.",
  },
  {
    q: "Apakah saya bisa menghubungkan AI Engine BankAI dan Payment Gateway NeetPay?",
    a: "Ya. Administrator dapat memasukkan API Key BankAI (https://bankai.web.id/api) dan kredensial NeetPay (https://api.neetpay.web.id/v1) langsung melalui panel /admin. Seluruh kredensial dienkripsi di server.",
  },
  {
    q: "Kapan saldo top up masuk ke akun saya?",
    a: "Saldo hanya ditambahkan secara otomatis setelah server menerima dan memverifikasi tanda tangan webhook pembayaran sah dari NeetPay. Tidak ada penambahan saldo ganda berkat proteksi idempotency.",
  },
  {
    q: "Bagaimana cara mengakses panel admin?",
    a: "Masuk dengan akun administrator lalu buka route /admin. Jika belum ada akun admin pada instalasi baru, layar setup Super Admin sekali pakai akan muncul otomatis di halaman masuk.",
  },
];

export function LandingPage({
  catalog,
  theme,
  onToggleTheme,
  isSignedIn,
  isAdmin,
  onGoLogin,
  onGoRegister,
  onGoDashboard,
  onGoAdmin,
  onSelectTemplate,
}: LandingPageProps) {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [legalTab, setLegalTab] = useState<"none" | "privacy" | "terms">("none");
  const platformName = catalog?.platformName || "Vibra Code";

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#111827] dark:bg-[#0B0D10] dark:text-[#F3F4F6]">
      <header className="sticky top-0 z-30 h-16 border-b border-black/[0.08] bg-[#F6F7F9]/90 px-5 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0B0D10]/90">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-8">
          <a
            href="#beranda"
            className="font-display shrink-0 whitespace-nowrap text-lg font-bold tracking-tight text-[#111827] dark:text-white"
          >
            {platformName}
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#4B5563] md:flex dark:text-[#9CA3AF]">
            <a href="#fitur" className="shrink-0 whitespace-nowrap hover:text-[#111827] dark:hover:text-white">
              Fitur
            </a>
            <a href="#model" className="shrink-0 whitespace-nowrap hover:text-[#111827] dark:hover:text-white">
              Model AI
            </a>
            <a href="#harga" className="shrink-0 whitespace-nowrap hover:text-[#111827] dark:hover:text-white">
              Harga
            </a>
            <a href="#docs" className="shrink-0 whitespace-nowrap hover:text-[#111827] dark:hover:text-white">
              Dokumentasi
            </a>
            <a href="#faq" className="shrink-0 whitespace-nowrap hover:text-[#111827] dark:hover:text-white">
              FAQ
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {isSignedIn ? (
              <button
                type="button"
                onClick={isAdmin ? onGoAdmin : onGoDashboard}
                className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB]"
              >
                {isAdmin ? "Panel Admin" : "Buka Dashboard"}
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoLogin}
                className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB]"
              >
                Masuk
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="beranda">
        <section className="mx-auto max-w-[1200px] px-5 pb-20 pt-16 text-center md:pt-24">
          <div className="mx-auto max-w-3xl">
            <h1 className="font-display text-balance text-4xl font-bold tracking-tight text-[#111827] sm:text-5xl md:text-[58px] md:leading-[1.06] dark:text-white">
              Bangun aplikasi mobile dengan AI dalam hitungan menit.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#4B5563] md:text-lg dark:text-[#9CA3AF]">
              Platform SaaS AI App Builder dengan preview perangkat langsung, inspeksi kode Expo
              React Native, integrasi BankAI, wallet kredit transparan, dan pembayaran NeetPay.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={isSignedIn ? onGoDashboard : onGoRegister}
                className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-[#3B82F6] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB]"
              >
                <span>{isSignedIn ? "Buka AI App Builder" : "Mulai Gratis"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#harga"
                className="whitespace-nowrap rounded-xl border border-black/[0.1] bg-white px-6 py-3 text-sm font-semibold text-[#111827] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#12151B] dark:text-white dark:hover:bg-white/[0.05]"
              >
                Lihat Paket
              </a>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              <span>iOS · Android · Web</span>
              <span aria-hidden="true">/</span>
              <span>BankAI &amp; Gemini</span>
              <span aria-hidden="true">/</span>
              <span>NeetPay Ready</span>
              <span aria-hidden="true">/</span>
              <span>Role-Based Admin</span>
            </div>
          </div>
        </section>

        <section id="fitur" className="mx-auto max-w-[1200px] border-t border-black/[0.08] px-5 py-20 dark:border-white/[0.08]">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
              Semua komponen SaaS dalam satu arsitektur
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]">
              Dibangun dengan database transaksional SQLite, ledger kredit atomik, enkripsi API Key,
              dan kontrol akses berbasis peran pada server.
            </p>
          </div>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {[
              {
                num: "01.",
                title: "AI App Builder & Preview",
                body: "Tulis instruksi dalam bahasa natural atau unggah screenshot. Kode HTML interaktif dan file Expo React Native dihasilkan serta diuji langsung di simulator iPhone, Android, dan Web.",
              },
              {
                num: "02.",
                title: "Engine BankAI & Billing Token",
                body: "Adapter OpenAI-compatible terhubung ke BankAI (/api/chat/completions & /api/v1/quota) dengan cadangan Gemini bawaan, pelacakan token, dan pemotongan kredit atomik.",
              },
              {
                num: "03.",
                title: "NeetPay & Ledger Saldo",
                body: "Alur invoice NeetPay (/v1/transactions) dengan verifikasi tanda tangan webhook HMAC-SHA256, proteksi duplikasi event, dan pencatatan mutasi saldo yang tidak bisa diubah.",
              },
              {
                num: "04.",
                title: "Panel Admin (/admin) RBAC",
                body: "Enam tingkatan role (User, Moderator, Support, Finance, Admin, Super Admin) dengan otorisasi server-side, analitik nyata, dan Audit Log untuk setiap perubahan sensitif.",
              },
              {
                num: "05.",
                title: "Riwayat Versi & Diff",
                body: "Setiap pembaruan AI maupun edit manual menyimpan snapshot baru sehingga pengguna dapat membandingkan perubahan kode baris demi baris dan memulihkan versi sebelumnya.",
              },
              {
                num: "06.",
                title: "API Keys & Tiket Bantuan",
                body: "Pengguna dapat membuat API Key pribadi yang disimpan dalam bentuk hash SHA-256 serta menghubungi tim admin melalui sistem tiket bantuan terintegrasi.",
              },
            ].map((item) => (
              <div key={item.num} className="space-y-2 border-t border-black/[0.08] pt-5 dark:border-white/[0.08]">
                <div className="font-mono text-xs tabular-nums text-[#3B82F6]">{item.num}</div>
                <h3 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] border-t border-black/[0.08] px-5 py-20 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
                Template interaktif siap pakai
              </h2>
              <p className="mt-2 text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                Pilih template untuk mencoba langsung alur editor, preview, dan inspeksi kode Expo.
              </p>
            </div>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {STARTER_TEMPLATES.map((tpl) => (
              <TemplateCard key={tpl.id} template={tpl} onSelect={onSelectTemplate} />
            ))}
          </div>
        </section>

        <section id="model" className="mx-auto max-w-[1200px] border-t border-black/[0.08] px-5 py-20 dark:border-white/[0.08]">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
            Model AI aktif
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-[#4B5563] dark:text-[#9CA3AF]">
            Daftar berikut diambil langsung dari database. Admin dapat menambahkan model BankAI atau
            mengubah tarif kredit per token kapan saja melalui /admin.
          </p>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-black/[0.08] text-xs text-[#6B7280] dark:border-white/[0.08] dark:text-[#9CA3AF]">
                  <th className="px-5 py-3.5 font-medium">Model</th>
                  <th className="px-5 py-3.5 font-medium">Provider</th>
                  <th className="px-5 py-3.5 font-medium">Kategori</th>
                  <th className="px-5 py-3.5 text-right font-medium">Input / 1K</th>
                  <th className="px-5 py-3.5 text-right font-medium">Output / 1K</th>
                  <th className="px-5 py-3.5 text-right font-medium">Biaya tetap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {(catalog?.models ?? []).map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3.5 font-medium text-[#111827] dark:text-white">
                      {m.display_name}
                      <div className="font-mono text-xs font-normal text-[#6B7280]">{m.model_id}</div>
                    </td>
                    <td className="px-5 py-3.5 capitalize text-[#4B5563] dark:text-[#CBD5E1]">
                      {m.provider_slug}
                    </td>
                    <td className="px-5 py-3.5 capitalize text-[#4B5563] dark:text-[#CBD5E1]">
                      {m.category}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {m.input_price_per_1k} kr
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {m.output_price_per_1k} kr
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {m.fixed_fee_credits} kr
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="harga" className="mx-auto max-w-[1200px] border-t border-black/[0.08] px-5 py-20 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
                Harga dan paket
              </h2>
              <p className="mt-2 text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                Pilih paket langganan atau isi saldo kredit sesuai kebutuhan dalam Rupiah (IDR).
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[#EAECEF] p-1 dark:bg-[#161A22]">
              <button
                type="button"
                onClick={() => setBilling("monthly")}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                  billing === "monthly"
                    ? "bg-white text-[#111827] shadow-sm dark:bg-[#262C38] dark:text-white"
                    : "text-[#4B5563] dark:text-[#9CA3AF]"
                }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                onClick={() => setBilling("yearly")}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                  billing === "yearly"
                    ? "bg-white text-[#111827] shadow-sm dark:bg-[#262C38] dark:text-white"
                    : "text-[#4B5563] dark:text-[#9CA3AF]"
                }`}
              >
                Tahunan
              </button>
            </div>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {(catalog?.plans ?? []).map((plan) => {
              const price = billing === "monthly" ? plan.monthly_price_idr : plan.yearly_price_idr;
              return (
                <div
                  key={plan.id}
                  className="flex flex-col rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12151B]"
                >
                  <h3 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
                    {plan.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                    {plan.description}
                  </p>
                  <div className="mt-5 font-display text-2xl font-bold tabular-nums text-[#111827] dark:text-white">
                    {price === 0 ? "Gratis" : formatIdr(price)}
                    {price > 0 && (
                      <span className="ml-1 font-sans text-xs font-normal text-[#6B7280]">
                        /{billing === "monthly" ? "bln" : "thn"}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 font-mono text-xs tabular-nums text-[#3B82F6]">
                    {formatCredits(plan.monthly_credits)} kredit / bulan
                  </div>
                  <ul className="mt-5 flex-1 space-y-2.5 text-xs text-[#374151] dark:text-[#CBD5E1]">
                    {plan.features.map((f, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={isSignedIn ? onGoDashboard : onGoRegister}
                    className="mt-6 w-full cursor-pointer rounded-xl border border-black/[0.1] bg-[#F7F8FA] py-2.5 text-xs font-semibold text-[#111827] transition-colors hover:border-[#3B82F6] hover:text-[#3B82F6] dark:border-white/[0.1] dark:bg-[#181C24] dark:text-white"
                  >
                    Pilih {plan.name}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-12">
            <h3 className="font-display text-xl font-semibold text-[#111827] dark:text-white">
              Paket Top Up Kredit
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(catalog?.packages ?? []).map((pkg) => (
                <div
                  key={pkg.id}
                  className="flex items-center justify-between rounded-xl border border-black/[0.08] bg-white px-5 py-4 dark:border-white/[0.08] dark:bg-[#12151B]"
                >
                  <div>
                    <div className="font-semibold text-[#111827] dark:text-white">{pkg.name}</div>
                    <div className="mt-0.5 font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                      {formatCredits(pkg.credits + pkg.bonus_credits)} kredit
                      {pkg.bonus_credits > 0 ? ` (bonus ${formatCredits(pkg.bonus_credits)})` : ""}
                    </div>
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-[#3B82F6]">
                    {formatIdr(pkg.price_idr)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="docs" className="mx-auto max-w-[1200px] border-t border-black/[0.08] px-5 py-20 dark:border-white/[0.08]">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
            Dokumentasi integrasi
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12151B]">
              <h3 className="font-semibold text-[#111827] dark:text-white">BankAI Provider</h3>
              <p className="mt-2 text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                Endpoint terverifikasi dari bankai.web.id/docs. Masukkan API Key di menu{" "}
                <strong className="font-medium">/admin → AI Engine</strong>.
              </p>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-[#F7F8FA] p-3 font-mono text-xs dark:bg-[#0B0D10]">
{`POST https://bankai.web.id/api/chat/completions
GET  https://bankai.web.id/api/v1/quota
Authorization: Bearer sk-bankai-...`}
              </pre>
            </div>
            <div className="rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12151B]">
              <h3 className="font-semibold text-[#111827] dark:text-white">NeetPay Gateway</h3>
              <p className="mt-2 text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                Endpoint transaksi dan webhook HMAC-SHA256. Atur kredensial di{" "}
                <strong className="font-medium">/admin → Payment Gateway</strong>.
              </p>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-[#F7F8FA] p-3 font-mono text-xs dark:bg-[#0B0D10]">
{`POST https://api.neetpay.web.id/v1/transactions
Header: X-API-KEY: np_live_...
Webhook: /api/webhooks/neetpay (transaction.paid)`}
              </pre>
            </div>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-[1200px] border-t border-black/[0.08] px-5 py-20 dark:border-white/[0.08]">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
            Pertanyaan umum
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {FAQ_ITEMS.map((item) => (
              <div key={item.q} className="border-t border-black/[0.08] pt-4 dark:border-white/[0.08]">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">{item.q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        {legalTab !== "none" && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="max-w-lg rounded-2xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#12151B]">
              <h3 className="font-display text-lg font-semibold">
                {legalTab === "privacy" ? "Kebijakan Privasi" : "Syarat & Ketentuan"}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]">
                {legalTab === "privacy"
                  ? "Kredensial API pihak ketiga dienkripsi dengan AES-256-GCM di server dan tidak pernah dikirim ke browser. Password pengguna di-hash menggunakan scrypt. Riwayat proyek tersimpan aman per akun."
                  : "Saldo kredit ditambahkan hanya setelah pembayaran terverifikasi oleh webhook sah. Penyalahgunaan layanan, upaya bypass billing, atau akses tidak sah dapat berujung pada penonaktifan akun."}
              </p>
              <button
                type="button"
                onClick={() => setLegalTab("none")}
                className="mt-5 cursor-pointer rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-black/[0.08] bg-white px-5 py-8 dark:border-white/[0.08] dark:bg-[#0E1116]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          <div>
            {platformName} · {catalog?.supportEmail || "support@vibracode.local"}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalTab("privacy")}
              className="cursor-pointer hover:text-[#111827] dark:hover:text-white"
            >
              Privasi
            </button>
            <button
              type="button"
              onClick={() => setLegalTab("terms")}
              className="cursor-pointer hover:text-[#111827] dark:hover:text-white"
            >
              Syarat &amp; Ketentuan
            </button>
            <button
              type="button"
              onClick={onGoAdmin}
              className="cursor-pointer hover:text-[#111827] dark:hover:text-white"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex cursor-pointer items-center gap-1 hover:text-[#111827] dark:hover:text-white"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{theme === "dark" ? "Terang" : "Gelap"}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
