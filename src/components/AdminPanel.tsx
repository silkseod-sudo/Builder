import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Cpu,
  CreditCard,
  FileText,
  FolderKanban,
  LifeBuoy,
  LogOut,
  Moon,
  Package,
  Receipt,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { apiFetch, formatCredits, formatDateTime, formatIdr } from "../utils/api";
import type { AuthenticatedUser } from "./AuthView";

type AdminSection =
  | "overview"
  | "users"
  | "ai"
  | "payments"
  | "orders"
  | "packages"
  | "projects"
  | "support"
  | "audit"
  | "settings";

interface AdminPanelProps {
  user: AuthenticatedUser;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onBackToDashboard: () => void;
  onLogout: () => void;
}

const ADMIN_NAV: Array<{ id: AdminSection; label: string; icon: typeof BarChart3 }> = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "users", label: "Pengguna", icon: Users },
  { id: "ai", label: "AI Engine & BankAI", icon: Cpu },
  { id: "payments", label: "Payment NeetPay", icon: CreditCard },
  { id: "orders", label: "Transaksi Top Up", icon: Receipt },
  { id: "packages", label: "Paket & Kupon", icon: Package },
  { id: "projects", label: "Proyek", icon: FolderKanban },
  { id: "support", label: "Tiket Bantuan", icon: LifeBuoy },
  { id: "audit", label: "Audit Log", icon: FileText },
  { id: "settings", label: "Sistem", icon: Settings },
];

export function AdminPanel({
  user,
  theme,
  onToggleTheme,
  onBackToDashboard,
  onLogout,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>("overview");
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<{
    kpis: Record<string, number>;
    charts: {
      daily: Array<{ date: string; revenue: number; requests: number; tokens: number; signups: number }>;
      topModels: Array<Record<string, unknown>>;
    };
    services: {
      database: string;
      providers: Array<Record<string, unknown>>;
      neetpay: { enabled: boolean; configured: boolean; webhookConfigured: boolean };
    };
  } | null>(null);

  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [userSearch, setUserSearch] = useState("");
  const [adjustModal, setAdjustModal] = useState<{ id: string; email: string; amount: string; reason: string } | null>(null);

  const [providers, setProviders] = useState<Array<Record<string, unknown>>>([]);
  const [models, setModels] = useState<Array<Record<string, unknown>>>([]);
  const [aiRequests, setAiRequests] = useState<Array<Record<string, unknown>>>([]);
  const [bankaiForm, setBankaiForm] = useState({ baseUrl: "https://bankai.web.id/api", apiKey: "", isEnabled: true });
  const [newModelForm, setNewModelForm] = useState({
    providerSlug: "bankai",
    modelId: "",
    displayName: "",
    category: "coding",
    inputPricePer1k: 2,
    outputPricePer1k: 6,
    fixedFeeCredits: 150,
  });

  const [paySettings, setPaySettings] = useState<Record<string, unknown> | null>(null);
  const [payForm, setPayForm] = useState({
    apiUrl: "https://api.neetpay.web.id/v1",
    apiKey: "",
    webhookSecret: "",
    isEnabled: false,
    minTopupIdr: 10000,
    maxTopupIdr: 10000000,
  });
  const [webhooks, setWebhooks] = useState<Array<Record<string, unknown>>>([]);

  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [pkgData, setPkgData] = useState<{
    packages: Array<Record<string, unknown>>;
    plans: Array<Record<string, unknown>>;
    coupons: Array<Record<string, unknown>>;
  }>({ packages: [], plans: [], coupons: [] });
  const [couponForm, setCouponForm] = useState({ code: "", discountValue: 10, bonusCredits: 0 });
  const [projects, setProjects] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [sysSettings, setSysSettings] = useState<Record<string, string>>({});

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const loadSection = useCallback(async () => {
    try {
      if (section === "overview") {
        const d = await apiFetch<NonNullable<typeof overview>>("/api/admin/overview");
        setOverview(d);
      } else if (section === "users") {
        const d = await apiFetch<{ users: Array<Record<string, unknown>> }>(
          `/api/admin/users?q=${encodeURIComponent(userSearch)}`
        );
        setUsers(d.users);
      } else if (section === "ai") {
        const [p, m, r] = await Promise.all([
          apiFetch<{ providers: Array<Record<string, unknown>> }>("/api/admin/ai/providers"),
          apiFetch<{ models: Array<Record<string, unknown>> }>("/api/admin/ai/models"),
          apiFetch<{ requests: Array<Record<string, unknown>> }>("/api/admin/ai/requests"),
        ]);
        setProviders(p.providers);
        setModels(m.models);
        setAiRequests(r.requests);
        const bk = p.providers.find((x) => x.slug === "bankai");
        if (bk) {
          setBankaiForm((f) => ({
            ...f,
            baseUrl: String(bk.base_url || "https://bankai.web.id/api"),
            isEnabled: Boolean(bk.is_enabled),
          }));
        }
      } else if (section === "payments") {
        const [s, w] = await Promise.all([
          apiFetch<{ settings: Record<string, unknown> }>("/api/admin/payments/settings"),
          apiFetch<{ events: Array<Record<string, unknown>> }>("/api/admin/payments/webhooks"),
        ]);
        setPaySettings(s.settings);
        setWebhooks(w.events);
        setPayForm((f) => ({
          ...f,
          apiUrl: String(s.settings.api_url || "https://api.neetpay.web.id/v1"),
          isEnabled: Boolean(s.settings.is_enabled),
          minTopupIdr: Number(s.settings.min_topup_idr || 10000),
          maxTopupIdr: Number(s.settings.max_topup_idr || 10000000),
        }));
      } else if (section === "orders") {
        const d = await apiFetch<{ orders: Array<Record<string, unknown>> }>("/api/admin/orders");
        setOrders(d.orders);
      } else if (section === "packages") {
        const d = await apiFetch<typeof pkgData>("/api/admin/packages");
        setPkgData(d);
      } else if (section === "projects") {
        const d = await apiFetch<{ projects: Array<Record<string, unknown>> }>("/api/admin/projects");
        setProjects(d.projects);
      } else if (section === "support") {
        const d = await apiFetch<{ tickets: Array<Record<string, unknown>> }>("/api/admin/support");
        setTickets(d.tickets);
      } else if (section === "audit") {
        const d = await apiFetch<{ logs: Array<Record<string, unknown>> }>("/api/admin/audit-logs");
        setAuditLogs(d.logs);
      } else if (section === "settings") {
        const d = await apiFetch<{ settings: Record<string, string> }>("/api/admin/settings");
        setSysSettings(d.settings);
      }
    } catch (err: unknown) {
      flash(err instanceof Error ? err.message : "Akses ditolak atau gagal memuat data.");
    }
  }, [section, userSearch, flash]);

  useEffect(() => {
    void loadSection();
  }, [loadSection]);

  const maxReqChart = Math.max(1, ...(overview?.charts.daily.map((d) => d.requests) ?? [1]));

  return (
    <div className="flex h-screen overflow-hidden bg-[#F6F7F9] text-[#111827] dark:bg-[#0B0D10] dark:text-[#F3F4F6]">
      <aside className="flex w-60 shrink-0 flex-col border-r border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#0E1116]">
        <div className="flex h-14 items-center justify-between border-b border-black/[0.08] px-4 dark:border-white/[0.08]">
          <span className="font-display text-base font-bold">Admin Console</span>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {ADMIN_NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                section === id
                  ? "bg-[#3B82F6]/12 text-[#2563EB] dark:bg-[#3B82F6]/18 dark:text-[#93C5FD]"
                  : "text-[#4B5563] hover:bg-black/[0.04] dark:text-[#9CA3AF] dark:hover:bg-white/[0.05]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="space-y-1.5 border-t border-black/[0.08] p-3 text-xs dark:border-white/[0.08]">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#4B5563] hover:bg-black/[0.04] dark:text-[#9CA3AF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard Pengguna
          </button>
          <div className="flex items-center justify-between px-2.5 pt-1">
            <span className="truncate font-medium">{user.role}</span>
            <button type="button" onClick={onLogout} className="cursor-pointer text-[#DC2626]">
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/[0.08] bg-white px-5 dark:border-white/[0.08] dark:bg-[#101318]">
          <div className="text-sm font-semibold">
            {ADMIN_NAV.find((n) => n.id === section)?.label}
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        {notice && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-[#111827] px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:bg-[#1F2937]">
            {notice}
          </div>
        )}

        <main className="min-h-0 flex-1 overflow-y-auto p-6">
          {section === "overview" && overview && (
            <div className="mx-auto max-w-6xl space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: "Total pengguna", value: String(overview.kpis.totalUsers) },
                  { label: "Proyek dibuat", value: String(overview.kpis.totalProjects) },
                  { label: "Total pendapatan", value: formatIdr(overview.kpis.totalRevenueIdr) },
                  { label: "Total AI request", value: String(overview.kpis.totalAiRequests) },
                  { label: "Token digunakan", value: formatCredits(overview.kpis.totalTokens) },
                  { label: "Total saldo pengguna", value: `${formatCredits(overview.kpis.totalUserBalance)} kr` },
                  { label: "Transaksi berhasil", value: String(overview.kpis.successOrders) },
                  { label: "Pending / Gagal", value: `${overview.kpis.pendingOrders} / ${overview.kpis.failedOrders}` },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]"
                  >
                    <div className="text-xs text-[#6B7280]">{k.label}</div>
                    <div className="font-display mt-1.5 text-2xl font-bold tabular-nums">{k.value}</div>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <div className="rounded-2xl border border-black/[0.08] bg-white p-5 lg:col-span-2 dark:border-white/[0.08] dark:bg-[#12151B]">
                  <div className="text-sm font-semibold">Aktivitas AI Request (14 hari terakhir)</div>
                  <div className="mt-4 flex h-44 items-end gap-1.5">
                    {overview.charts.daily.map((d) => (
                      <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                        <div
                          title={`${d.date}: ${d.requests} req, ${formatIdr(d.revenue)}`}
                          className="w-full rounded-t bg-[#3B82F6]/85 transition-all"
                          style={{ height: `${Math.max(4, (d.requests / maxReqChart) * 140)}px` }}
                        />
                        <span className="font-mono text-[9px] text-[#6B7280]">{d.date.slice(8)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]">
                  <div className="text-sm font-semibold">Status layanan</div>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#6B7280]">SQLite Database</span>
                      <span className="font-medium text-[#16A34A]">Aktif</span>
                    </div>
                    {overview.services.providers.map((p) => (
                      <div key={String(p.slug)} className="flex justify-between">
                        <span className="text-[#6B7280]">{String(p.name)}</span>
                        <span className="font-medium capitalize">{String(p.health_status)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between">
                      <span className="text-[#6B7280]">NeetPay Gateway</span>
                      <span className="font-medium">
                        {overview.services.neetpay.configured
                          ? overview.services.neetpay.enabled
                            ? "Aktif"
                            : "Nonaktif"
                          : "Belum diset"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === "users" && (
            <div className="mx-auto max-w-6xl space-y-4">
              <div className="flex items-center justify-between gap-3">
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari email atau nama..."
                  className="w-72 rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-xs dark:border-white/[0.1] dark:bg-[#12151B]"
                />
              </div>
              <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] text-[#6B7280] dark:border-white/[0.08]">
                      <th className="px-4 py-3">Pengguna</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Saldo</th>
                      <th className="px-4 py-3 text-right">Proyek</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {users.map((u) => (
                      <tr key={String(u.id)}>
                        <td className="px-4 py-3">
                          <div className="font-semibold">{String(u.name)}</div>
                          <div className="text-[#6B7280]">{String(u.email)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={String(u.role)}
                            disabled={user.role !== "super_admin"}
                            onChange={async (e) => {
                              try {
                                await apiFetch(`/api/admin/users/${String(u.id)}`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ role: e.target.value }),
                                });
                                flash("Role diperbarui.");
                                void loadSection();
                              } catch (err: unknown) {
                                flash(err instanceof Error ? err.message : "Gagal.");
                              }
                            }}
                            className="rounded border border-black/10 bg-transparent px-2 py-1 dark:border-white/10"
                          >
                            {["user", "moderator", "support_admin", "finance_admin", "admin", "super_admin"].map((r) => (
                              <option key={r} value={r} className="bg-white dark:bg-[#12151B]">
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 capitalize">{String(u.status)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {formatCredits(Number(u.balance_credits))} kr
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{String(u.project_count)}</td>
                        <td className="space-x-2 px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setAdjustModal({
                                id: String(u.id),
                                email: String(u.email),
                                amount: "10000",
                                reason: "",
                              })
                            }
                            className="cursor-pointer font-medium text-[#3B82F6] hover:underline"
                          >
                            Saldo
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const nextStatus = u.status === "active" ? "suspended" : "active";
                              await apiFetch(`/api/admin/users/${String(u.id)}`, {
                                method: "PATCH",
                                body: JSON.stringify({ status: nextStatus }),
                              });
                              flash(`Status diubah ke ${nextStatus}.`);
                              void loadSection();
                            }}
                            className="cursor-pointer font-medium text-[#D97706] hover:underline"
                          >
                            {u.status === "active" ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {adjustModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                  <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 dark:bg-[#12151B]">
                    <div className="font-semibold">Penyesuaian saldo · {adjustModal.email}</div>
                    <input
                      type="number"
                      value={adjustModal.amount}
                      onChange={(e) => setAdjustModal({ ...adjustModal, amount: e.target.value })}
                      placeholder="Nominal (+ tambah / - kurang)"
                      className="w-full rounded-xl border border-black/10 px-3 py-2 text-sm dark:border-white/10 dark:bg-[#0D1015]"
                    />
                    <input
                      value={adjustModal.reason}
                      onChange={(e) => setAdjustModal({ ...adjustModal, reason: e.target.value })}
                      placeholder="Alasan wajib diisi (tercatat di audit log)"
                      className="w-full rounded-xl border border-black/10 px-3 py-2 text-sm dark:border-white/10 dark:bg-[#0D1015]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAdjustModal(null)}
                        className="cursor-pointer rounded-lg px-3 py-2 text-xs"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch(`/api/admin/users/${adjustModal.id}/adjust-balance`, {
                              method: "POST",
                              body: JSON.stringify({
                                amountCredits: Number(adjustModal.amount),
                                reason: adjustModal.reason,
                              }),
                            });
                            setAdjustModal(null);
                            flash("Saldo berhasil disesuaikan.");
                            void loadSection();
                          } catch (err: unknown) {
                            flash(err instanceof Error ? err.message : "Gagal menyesuaikan saldo.");
                          }
                        }}
                        className="cursor-pointer rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {section === "ai" && (
            <div className="mx-auto max-w-6xl space-y-6">
              <div className="rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12151B]">
                <h3 className="font-display text-lg font-semibold">Konfigurasi BankAI</h3>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Endpoint: https://bankai.web.id/api (/chat/completions &amp; /v1/quota). Key disimpan
                  terenkripsi AES-256-GCM di server.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input
                    value={bankaiForm.baseUrl}
                    onChange={(e) => setBankaiForm((f) => ({ ...f, baseUrl: e.target.value }))}
                    placeholder="Base URL"
                    className="rounded-xl border border-black/10 px-3.5 py-2 font-mono text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                  <input
                    type="password"
                    value={bankaiForm.apiKey}
                    onChange={(e) => setBankaiForm((f) => ({ ...f, apiKey: e.target.value }))}
                    placeholder={
                      String(providers.find((p) => p.slug === "bankai")?.api_key_masked || "") ||
                      "sk-bankai-..."
                    }
                    className="rounded-xl border border-black/10 px-3.5 py-2 font-mono text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                </div>
                <label className="mt-3 flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={bankaiForm.isEnabled}
                    onChange={(e) => setBankaiForm((f) => ({ ...f, isEnabled: e.target.checked }))}
                  />
                  Aktifkan provider BankAI
                </label>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch("/api/admin/ai/providers/bankai", {
                        method: "PATCH",
                        body: JSON.stringify(bankaiForm),
                      });
                      setBankaiForm((f) => ({ ...f, apiKey: "" }));
                      flash("Konfigurasi BankAI disimpan.");
                      void loadSection();
                    }}
                    className="cursor-pointer rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Simpan BankAI
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch<{ ok: boolean; error?: string; data?: Record<string, unknown> }>(
                        "/api/admin/ai/providers/bankai/test",
                        { method: "POST" }
                      );
                      flash(res.ok ? "Koneksi BankAI & cek kuota berhasil." : res.error || "Tes gagal.");
                      void loadSection();
                    }}
                    className="cursor-pointer rounded-xl border border-black/10 px-4 py-2 text-xs font-semibold dark:border-white/10"
                  >
                    Tes Koneksi &amp; Kuota
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch<{ ok: boolean; models?: Array<{ id: string }>; error?: string }>(
                        "/api/admin/ai/providers/bankai/fetch-models",
                        { method: "POST" }
                      );
                      flash(
                        res.ok
                          ? `Ditemukan ${res.models?.length ?? 0} model dari API.`
                          : res.error || "Endpoint /v1/models tidak tersedia."
                      );
                    }}
                    className="cursor-pointer rounded-xl border border-black/10 px-4 py-2 text-xs font-semibold dark:border-white/10"
                  >
                    Ambil Daftar Model
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12151B]">
                <h3 className="font-display text-lg font-semibold">Tambah model AI</h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-4">
                  <select
                    value={newModelForm.providerSlug}
                    onChange={(e) => setNewModelForm((f) => ({ ...f, providerSlug: e.target.value }))}
                    className="rounded-lg border border-black/10 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  >
                    <option value="bankai">bankai</option>
                    <option value="gemini">gemini</option>
                  </select>
                  <input
                    placeholder="Model ID (mis. auto)"
                    value={newModelForm.modelId}
                    onChange={(e) => setNewModelForm((f) => ({ ...f, modelId: e.target.value }))}
                    className="rounded-lg border border-black/10 px-3 py-2 font-mono text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                  <input
                    placeholder="Nama tampilan"
                    value={newModelForm.displayName}
                    onChange={(e) => setNewModelForm((f) => ({ ...f, displayName: e.target.value }))}
                    className="rounded-lg border border-black/10 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch("/api/admin/ai/models", {
                          method: "POST",
                          body: JSON.stringify(newModelForm),
                        });
                        setNewModelForm((f) => ({ ...f, modelId: "", displayName: "" }));
                        flash("Model ditambahkan.");
                        void loadSection();
                      } catch (err: unknown) {
                        flash(err instanceof Error ? err.message : "Gagal.");
                      }
                    }}
                    className="cursor-pointer rounded-lg bg-[#3B82F6] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Tambah
                  </button>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] text-[#6B7280] dark:border-white/[0.08]">
                        <th className="py-2">Model</th>
                        <th className="py-2">Provider</th>
                        <th className="py-2 text-right">Harga tetap</th>
                        <th className="py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                      {models.map((m) => (
                        <tr key={String(m.id)}>
                          <td className="py-2.5 font-mono">{String(m.model_id)}</td>
                          <td className="py-2.5">{String(m.provider_slug)}</td>
                          <td className="py-2.5 text-right tabular-nums">{String(m.fixed_fee_credits)} kr</td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/ai/models/${String(m.id)}`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ isEnabled: !m.is_enabled }),
                                });
                                void loadSection();
                              }}
                              className="cursor-pointer text-[#3B82F6]"
                            >
                              {m.is_enabled ? "Aktif" : "Nonaktif"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]">
                <h3 className="mb-3 text-sm font-semibold">Log Request AI terbaru ({aiRequests.length})</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] text-[#6B7280]">
                        <th className="py-2">Waktu</th>
                        <th className="py-2">User</th>
                        <th className="py-2">Model</th>
                        <th className="py-2">Status</th>
                        <th className="py-2 text-right">Billed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                      {aiRequests.slice(0, 20).map((r) => (
                        <tr key={String(r.id)}>
                          <td className="py-2 tabular-nums">{formatDateTime(Number(r.created_at))}</td>
                          <td className="py-2">{String(r.user_email || "-")}</td>
                          <td className="py-2 font-mono">{String(r.model_id)}</td>
                          <td className="py-2">{String(r.status)}</td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {formatCredits(Number(r.billed_credits || 0))} kr
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === "payments" && (
            <div className="mx-auto max-w-4xl space-y-6">
              <div className="rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12151B]">
                <h3 className="font-display text-lg font-semibold">Pengaturan NeetPay</h3>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Webhook endpoint: <span className="font-mono">/api/webhooks/neetpay</span> (event:{" "}
                  <span className="font-mono">transaction.paid</span>).
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input
                    value={payForm.apiUrl}
                    onChange={(e) => setPayForm((f) => ({ ...f, apiUrl: e.target.value }))}
                    placeholder="API URL"
                    className="rounded-xl border border-black/10 px-3.5 py-2 font-mono text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                  <input
                    type="password"
                    value={payForm.apiKey}
                    onChange={(e) => setPayForm((f) => ({ ...f, apiKey: e.target.value }))}
                    placeholder={String(paySettings?.api_key_masked || "np_live_...")}
                    className="rounded-xl border border-black/10 px-3.5 py-2 font-mono text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                  <input
                    type="password"
                    value={payForm.webhookSecret}
                    onChange={(e) => setPayForm((f) => ({ ...f, webhookSecret: e.target.value }))}
                    placeholder={String(paySettings?.webhook_secret_masked || "Webhook Secret HMAC")}
                    className="rounded-xl border border-black/10 px-3.5 py-2 font-mono text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={payForm.isEnabled}
                      onChange={(e) => setPayForm((f) => ({ ...f, isEnabled: e.target.checked }))}
                    />
                    Aktifkan NeetPay
                  </label>
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch("/api/admin/payments/settings", {
                        method: "PATCH",
                        body: JSON.stringify(payForm),
                      });
                      setPayForm((f) => ({ ...f, apiKey: "", webhookSecret: "" }));
                      flash("Pengaturan NeetPay disimpan.");
                      void loadSection();
                    }}
                    className="cursor-pointer rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch<{ ok: boolean; message: string }>(
                        "/api/admin/payments/test",
                        { method: "POST" }
                      );
                      flash(res.message);
                    }}
                    className="cursor-pointer rounded-xl border border-black/10 px-4 py-2 text-xs font-semibold dark:border-white/10"
                  >
                    Tes Koneksi
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]">
                <div className="mb-3 text-sm font-semibold">Log Webhook ({webhooks.length})</div>
                {webhooks.length === 0 ? (
                  <div className="text-xs text-[#6B7280]">Belum ada callback webhook diterima.</div>
                ) : (
                  <div className="space-y-2 text-xs">
                    {webhooks.map((w) => (
                      <div key={String(w.id)} className="rounded-lg bg-[#F7F8FA] p-3 font-mono dark:bg-[#0D1015]">
                        {String(w.event_type)} · {String(w.order_id)} · sig:{w.signature_valid ? "ok" : "invalid"}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === "orders" && (
            <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] text-[#6B7280]">
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Paket</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {orders.map((o) => (
                    <tr key={String(o.id)}>
                      <td className="px-4 py-3 font-mono">{String(o.order_id)}</td>
                      <td className="px-4 py-3">{String(o.user_email)}</td>
                      <td className="px-4 py-3">{String(o.package_name)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatIdr(Number(o.total_idr))}
                      </td>
                      <td className="px-4 py-3 capitalize">{String(o.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section === "packages" && (
            <div className="mx-auto max-w-5xl space-y-6">
              <div className="rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]">
                <h3 className="mb-3 font-display text-base font-semibold">Paket Top Up</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {pkgData.packages.map((p) => (
                    <div key={String(p.id)} className="rounded-xl border border-black/[0.08] p-3.5 text-xs dark:border-white/[0.08]">
                      <div className="font-semibold">{String(p.name)}</div>
                      <div className="mt-1 font-mono tabular-nums">{formatIdr(Number(p.price_idr))}</div>
                      <div className="text-[#6B7280] tabular-nums">
                        {formatCredits(Number(p.credits))} + {formatCredits(Number(p.bonus_credits))} bonus
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]">
                <h3 className="mb-3 font-display text-base font-semibold">Buat kode kupon</h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    placeholder="KODEPROMO"
                    value={couponForm.code}
                    onChange={(e) => setCouponForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    className="rounded-lg border border-black/10 px-3 py-2 font-mono text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                  <input
                    type="number"
                    placeholder="Diskon %"
                    value={couponForm.discountValue}
                    onChange={(e) => setCouponForm((f) => ({ ...f, discountValue: Number(e.target.value) }))}
                    className="w-28 rounded-lg border border-black/10 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0D1015]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch("/api/admin/coupons", {
                        method: "POST",
                        body: JSON.stringify(couponForm),
                      });
                      setCouponForm({ code: "", discountValue: 10, bonusCredits: 0 });
                      flash("Kupon dibuat.");
                      void loadSection();
                    }}
                    className="cursor-pointer rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Tambah Kupon
                  </button>
                </div>
                <div className="mt-3 space-y-1 text-xs">
                  {pkgData.coupons.map((c) => (
                    <div key={String(c.id)} className="font-mono">
                      {String(c.code)} · diskon {String(c.discount_value)}% · terpakai {String(c.used_count)}/{String(c.max_uses)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === "projects" && (
            <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] text-[#6B7280]">
                    <th className="px-4 py-3">Proyek</th>
                    <th className="px-4 py-3">Pemilik</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {projects.map((p) => (
                    <tr key={String(p.id)}>
                      <td className="px-4 py-3 font-medium">{String(p.name)}</td>
                      <td className="px-4 py-3">{String(p.owner_email)}</td>
                      <td className="px-4 py-3 uppercase">{String(p.platform)}</td>
                      <td className="px-4 py-3 capitalize">{String(p.status)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            const next = p.status === "active" ? "disabled" : "active";
                            await apiFetch(`/api/admin/projects/${String(p.id)}`, {
                              method: "PATCH",
                              body: JSON.stringify({ status: next }),
                            });
                            void loadSection();
                          }}
                          className="cursor-pointer text-[#D97706] hover:underline"
                        >
                          {p.status === "active" ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section === "support" && (
            <div className="mx-auto max-w-4xl space-y-4">
              {tickets.length === 0 ? (
                <div className="rounded-xl border border-black/[0.08] bg-white p-8 text-center text-xs text-[#6B7280] dark:border-white/[0.08] dark:bg-[#12151B]">
                  Tidak ada tiket bantuan.
                </div>
              ) : (
                tickets.map((t) => (
                  <div
                    key={String(t.id)}
                    className="space-y-3 rounded-2xl border border-black/[0.08] bg-white p-5 text-xs dark:border-white/[0.08] dark:bg-[#12151B]"
                  >
                    <div className="flex justify-between">
                      <strong>
                        {String(t.subject)} · {String(t.user_email)}
                      </strong>
                      <span className="capitalize">{String(t.status)}</span>
                    </div>
                    <div className="space-y-1.5">
                      {((t.messages as Array<Record<string, unknown>>) ?? []).map((m) => (
                        <div key={String(m.id)} className="rounded bg-[#F7F8FA] p-2 dark:bg-[#0D1015]">
                          <strong className="capitalize">{String(m.sender_role)}:</strong> {String(m.message)}
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={replyText[String(t.id)] || ""}
                        onChange={(e) => setReplyText((r) => ({ ...r, [String(t.id)]: e.target.value }))}
                        placeholder="Tulis balasan admin..."
                        className="flex-1 rounded-lg border border-black/10 px-3 py-1.5 dark:border-white/10 dark:bg-[#0D1015]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/support/${String(t.id)}/reply`, {
                            method: "POST",
                            body: JSON.stringify({ message: replyText[String(t.id)] || "" }),
                          });
                          setReplyText((r) => ({ ...r, [String(t.id)]: "" }));
                          flash("Balasan dikirim.");
                          void loadSection();
                        }}
                        className="cursor-pointer rounded-lg bg-[#3B82F6] px-3 py-1.5 font-semibold text-white"
                      >
                        Balas
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {section === "audit" && (
            <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] text-[#6B7280]">
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Admin</th>
                    <th className="px-4 py-3">Aksi</th>
                    <th className="px-4 py-3">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {auditLogs.map((l) => (
                    <tr key={String(l.id)}>
                      <td className="px-4 py-3 tabular-nums">{formatDateTime(Number(l.created_at))}</td>
                      <td className="px-4 py-3">{String(l.admin_email)}</td>
                      <td className="px-4 py-3 font-mono">{String(l.action)}</td>
                      <td className="px-4 py-3 font-mono">{String(l.target_type)}:{String(l.target_id || "-")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section === "settings" && (
            <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12151B]">
              <h3 className="font-display text-lg font-semibold">Pengaturan sistem</h3>
              {Object.entries(sysSettings).map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 items-center gap-3 text-xs">
                  <label className="font-mono text-[#6B7280]">{k}</label>
                  <input
                    value={v}
                    onChange={(e) => setSysSettings((s) => ({ ...s, [k]: e.target.value }))}
                    className="col-span-2 rounded-lg border border-black/10 px-3 py-2 dark:border-white/10 dark:bg-[#0D1015]"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiFetch("/api/admin/settings", {
                      method: "PATCH",
                      body: JSON.stringify(sysSettings),
                    });
                    flash("Pengaturan sistem disimpan.");
                  } catch (err: unknown) {
                    flash(err instanceof Error ? err.message : "Hanya Super Admin yang diizinkan.");
                  }
                }}
                className="cursor-pointer rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
              >
                Simpan pengaturan
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
