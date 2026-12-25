import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Code2,
  Cpu,
  CreditCard,
  FolderKanban,
  GitCompare,
  History,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Plus,
  Receipt,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  User,
  Wallet,
  X,
} from "lucide-react";
import { STARTER_TEMPLATES } from "../data/templates";
import type {
  AppSnapshot,
  AttachedImage,
  ChatMessage,
  ProjectFile,
  StarterTemplate,
  VibraProject,
  WorkspaceTab,
} from "../types";
import { apiFetch, formatCredits, formatDateTime, formatIdr } from "../utils/api";
import { createId } from "../utils/storage";
import type { AuthenticatedUser } from "./AuthView";
import { ChatPanel } from "./ChatPanel";
import { CodeInspector } from "./CodeInspector";
import { DevicePreview } from "./DevicePreview";
import { DiffViewer } from "./DiffViewer";
import type { PublicCatalog } from "./LandingPage";
import { ProjectDetailsPanel } from "./ProjectDetailsPanel";
import { TemplateCard } from "./TemplateCard";

type UserSection =
  | "overview"
  | "builder"
  | "projects"
  | "models"
  | "generations"
  | "usage"
  | "wallet"
  | "topup"
  | "transactions"
  | "subscriptions"
  | "apikeys"
  | "notifications"
  | "support"
  | "settings"
  | "profile";

interface UserDashboardProps {
  user: AuthenticatedUser;
  catalog: PublicCatalog | null;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onLogout: () => void;
  onGoAdmin: () => void;
  onGoHome: () => void;
  pendingTemplate?: StarterTemplate | null;
  onClearPendingTemplate?: () => void;
}

const NAV_ITEMS: Array<{ id: UserSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "builder", label: "AI App Builder", icon: Sparkles },
  { id: "projects", label: "Proyek Saya", icon: FolderKanban },
  { id: "models", label: "AI Models", icon: Cpu },
  { id: "generations", label: "Riwayat Generasi", icon: History },
  { id: "usage", label: "Penggunaan AI", icon: Cpu },
  { id: "wallet", label: "Saldo Saya", icon: Wallet },
  { id: "topup", label: "Top Up", icon: CreditCard },
  { id: "transactions", label: "Riwayat Transaksi", icon: Receipt },
  { id: "subscriptions", label: "Langganan", icon: Sparkles },
  { id: "apikeys", label: "API Keys", icon: KeyRound },
  { id: "notifications", label: "Notifikasi", icon: Bell },
  { id: "support", label: "Bantuan", icon: LifeBuoy },
  { id: "settings", label: "Pengaturan", icon: Settings },
  { id: "profile", label: "Profil Saya", icon: User },
];

const ADMIN_ROLE_SET = new Set([
  "super_admin",
  "admin",
  "finance_admin",
  "support_admin",
  "moderator",
]);

export function UserDashboard({
  user,
  catalog,
  theme,
  onToggleTheme,
  onLogout,
  onGoAdmin,
  onGoHome,
  pendingTemplate,
  onClearPendingTemplate,
}: UserDashboardProps) {
  const [section, setSection] = useState<UserSection>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [overview, setOverview] = useState<{
    balanceCredits: number;
    projectCount: number;
    totalRequests: number;
    totalTokens: number;
    totalSpentCredits: number;
    unreadNotifications: number;
    recentRequests: Array<Record<string, unknown>>;
    recentOrders: Array<Record<string, unknown>>;
  } | null>(null);

  const [projects, setProjects] = useState<VibraProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("preview");
  const [workspacePrompt, setWorkspacePrompt] = useState("");
  const [selectedCodePath, setSelectedCodePath] = useState("preview.html");
  const [selectedModelId, setSelectedModelId] = useState("gemini-helium");
  const [refreshKey, setRefreshKey] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);

  const [models, setModels] = useState<Array<Record<string, unknown>>>([]);
  const [usage, setUsage] = useState<{
    requests: Array<Record<string, unknown>>;
    byModel: Array<Record<string, unknown>>;
  }>({ requests: [], byModel: [] });
  const [walletData, setWalletData] = useState<{
    balance: number;
    transactions: Array<Record<string, unknown>>;
  }>({ balance: 0, transactions: [] });
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [apiKeys, setApiKeys] = useState<Array<Record<string, unknown>>>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [createdPlaintextKey, setCreatedPlaintextKey] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [ticketForm, setTicketForm] = useState({ subject: "", message: "", priority: "normal" });
  const [subPlan, setSubPlan] = useState<{
    current?: Record<string, unknown>;
    plans: Array<Record<string, unknown>>;
  }>({ plans: [] });

  // Top up form state
  const [selectedPkgId, setSelectedPkgId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [topupPhone, setTopupPhone] = useState("");
  const [topupError, setTopupError] = useState<string | null>(null);
  const [topupLoading, setTopupLoading] = useState(false);

  // Profile / password state
  const [profileName, setProfileName] = useState(user.name);
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "" });

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiFetch<NonNullable<typeof overview>>("/api/user/overview");
      setOverview(data);
    } catch {
      // Ignore silent load errors
    }
  }, []);

  const loadProjects = useCallback(async () => {
    try {
      const data = await apiFetch<{ projects: VibraProject[] }>("/api/user/projects");
      setProjects(data.projects);
      setActiveProjectId((curr) => curr ?? data.projects[0]?.id ?? null);
    } catch {
      // Ignore
    }
  }, []);

  const loadModels = useCallback(async () => {
    try {
      const data = await apiFetch<{ models: Array<Record<string, unknown>> }>("/api/user/models");
      setModels(data.models);
      const def = data.models.find((m) => Boolean(m.is_default)) ?? data.models[0];
      if (def?.model_id) setSelectedModelId(String(def.model_id));
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    void loadProjects();
    void loadModels();
  }, [loadOverview, loadProjects, loadModels]);

  useEffect(() => {
    if (section === "generations" || section === "usage") {
      apiFetch<typeof usage>("/api/user/usage").then(setUsage).catch(() => {});
    } else if (section === "wallet") {
      apiFetch<{ wallet: { balance_credits: number }; transactions: Array<Record<string, unknown>> }>(
        "/api/user/wallet"
      )
        .then((d) => setWalletData({ balance: d.wallet.balance_credits, transactions: d.transactions }))
        .catch(() => {});
    } else if (section === "transactions" || section === "topup") {
      apiFetch<{ orders: Array<Record<string, unknown>> }>("/api/user/orders")
        .then((d) => setOrders(d.orders))
        .catch(() => {});
    } else if (section === "subscriptions") {
      apiFetch<typeof subPlan>("/api/user/subscriptions").then(setSubPlan).catch(() => {});
    } else if (section === "apikeys") {
      apiFetch<{ keys: Array<Record<string, unknown>> }>("/api/user/api-keys")
        .then((d) => setApiKeys(d.keys))
        .catch(() => {});
    } else if (section === "notifications") {
      apiFetch<{ notifications: Array<Record<string, unknown>> }>("/api/user/notifications")
        .then((d) => setNotifications(d.notifications))
        .catch(() => {});
    } else if (section === "support") {
      apiFetch<{ tickets: Array<Record<string, unknown>> }>("/api/user/support")
        .then((d) => setTickets(d.tickets))
        .catch(() => {});
    }
  }, [section]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const createProjectFromTemplate = useCallback(
    async (tpl: StarterTemplate) => {
      try {
        const res = await apiFetch<{ id: string; snapshotId: string }>("/api/user/projects", {
          method: "POST",
          body: JSON.stringify({
            name: tpl.name,
            bundleId: tpl.bundleId,
            description: tpl.description,
            platform: tpl.platform,
            accentColor: tpl.accentColor,
            previewHtml: tpl.previewHtml,
            files: tpl.files,
            introMessage: `Template ${tpl.name} dimuat. Uji preview langsung atau tulis instruksi perubahan di panel chat.`,
          }),
        });
        await loadProjects();
        await loadOverview();
        setActiveProjectId(res.id);
        setWorkspaceTab("preview");
        setSection("builder");
        setRefreshKey((k) => k + 1);
      } catch (err: unknown) {
        showNotice(err instanceof Error ? err.message : "Gagal membuat proyek.");
      }
    },
    [loadProjects, loadOverview, showNotice]
  );

  useEffect(() => {
    if (pendingTemplate) {
      void createProjectFromTemplate(pendingTemplate);
      onClearPendingTemplate?.();
    }
  }, [pendingTemplate, createProjectFromTemplate, onClearPendingTemplate]);

  const handleBuilderSend = async (images: AttachedImage[], overridePrompt?: string, errorContext?: string) => {
    const prompt = (overridePrompt ?? workspacePrompt).trim();
    if ((!prompt && images.length === 0 && !errorContext) || isGenerating) return;

    let projectId = activeProject?.id;
    // Create blank project automatically if user prompts from builder with none selected
    if (!projectId) {
      try {
        const created = await apiFetch<{ id: string; snapshotId: string }>("/api/user/projects", {
          method: "POST",
          body: JSON.stringify({
            name: prompt.split(/\s+/).slice(0, 3).join(" ") || "New App",
            description: prompt,
            platform: "ios",
            previewHtml: `<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0D1015;color:#9CA3AF;font-family:sans-serif;">Membangun aplikasi...</body></html>`,
            files: [],
          }),
        });
        projectId = created.id;
        setActiveProjectId(projectId);
      } catch (err: unknown) {
        showNotice(err instanceof Error ? err.message : "Gagal membuat proyek.");
        return;
      }
    }

    if (!overridePrompt) setWorkspacePrompt("");
    setIsGenerating(true);

    try {
      const data = await apiFetch<{
        appName: string;
        bundleId: string;
        summary: string;
        accentColor: string;
        previewHtml: string;
        files: ProjectFile[];
        changedFiles: string[];
        snapshotId?: string;
        billing?: { billedCredits: number; balanceAfter: number };
      }>("/api/generate", {
        method: "POST",
        body: JSON.stringify({
          projectId,
          modelId: selectedModelId,
          prompt: prompt || "Perbaiki error runtime pada preview.",
          platform: activeProject?.platform ?? "ios",
          currentPreviewHtml: activeProject?.snapshots?.length ? activeProject.previewHtml : undefined,
          currentFiles: activeProject?.files ?? [],
          history: (activeProject?.messages ?? []).slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          attachedImages: images.map((i) => ({ mimeType: i.mimeType, data: i.data })),
          errorContext,
        }),
      });

      await loadProjects();
      await loadOverview();
      setRefreshKey((k) => k + 1);
      setWorkspaceTab("preview");
      if (data.billing) {
        showNotice(
          `Selesai · Terpakai ${formatCredits(data.billing.billedCredits)} kredit · Sisa ${formatCredits(data.billing.balanceAfter)}`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Generasi gagal.";
      showNotice(msg);
      const errMsg: ChatMessage = {
        id: createId("msg"),
        role: "assistant",
        content: msg,
        createdAt: Date.now(),
        error: true,
      };
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, messages: [...p.messages, errMsg] } : p))
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveProjectMeta = async (
    updates: Partial<Pick<VibraProject, "name" | "bundleId" | "description" | "accentColor" | "platform">>
  ) => {
    if (!activeProject) return;
    setProjects((prev) => prev.map((p) => (p.id === activeProject.id ? { ...p, ...updates } : p)));
    await apiFetch(`/api/user/projects/${activeProject.id}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    }).catch(() => {});
  };

  const handleDeleteProject = async (id: string) => {
    await apiFetch(`/api/user/projects/${id}`, { method: "DELETE" });
    await loadProjects();
    await loadOverview();
    if (activeProjectId === id) setActiveProjectId(null);
    showNotice("Proyek dihapus.");
  };

  const handleCreateTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setTopupError(null);
    setTopupLoading(true);
    try {
      const data = await apiFetch<{ order: { order_id: string; payment_url?: string | null } }>(
        "/api/user/topup",
        {
          method: "POST",
          body: JSON.stringify({
            packageId: selectedPkgId,
            couponCode: couponCode.trim() || undefined,
            phone: topupPhone.trim() || undefined,
          }),
        }
      );
      showNotice(`Invoice ${data.order.order_id} dibuat.`);
      const refreshed = await apiFetch<{ orders: Array<Record<string, unknown>> }>("/api/user/orders");
      setOrders(refreshed.orders);
      setSection("transactions");
    } catch (err: unknown) {
      setTopupError(err instanceof Error ? err.message : "Gagal membuat invoice.");
    } finally {
      setTopupLoading(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    try {
      const res = await apiFetch<{ plaintextKey: string }>("/api/user/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: newKeyName.trim() }),
      });
      setCreatedPlaintextKey(res.plaintextKey);
      setNewKeyName("");
      const list = await apiFetch<{ keys: Array<Record<string, unknown>> }>("/api/user/api-keys");
      setApiKeys(list.keys);
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : "Gagal membuat API Key.");
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/user/support", {
        method: "POST",
        body: JSON.stringify(ticketForm),
      });
      setTicketForm({ subject: "", message: "", priority: "normal" });
      const list = await apiFetch<{ tickets: Array<Record<string, unknown>> }>("/api/user/support");
      setTickets(list.tickets);
      showNotice("Tiket bantuan berhasil dikirim.");
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : "Gagal mengirim tiket.");
    }
  };

  const handleSaveEditedFile = async (path: string, content: string) => {
    if (!activeProject) return;
    const snapId = createId("snap");
    const nextPreview = path === "preview.html" ? content : activeProject.previewHtml;
    const nextFiles =
      path === "preview.html"
        ? activeProject.files
        : activeProject.files.map((f) => (f.path === path ? { ...f, content } : f));
    const snap: AppSnapshot = {
      id: snapId,
      label: `Edit ${path}`,
      createdAt: Date.now(),
      previewHtml: nextPreview,
      files: nextFiles,
      changedFiles: [path],
    };
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              previewHtml: nextPreview,
              files: nextFiles,
              snapshots: [...p.snapshots, snap],
              currentSnapshotId: snapId,
            }
          : p
      )
    );
    await apiFetch(`/api/user/projects/${activeProject.id}`, {
      method: "PATCH",
      body: JSON.stringify({ previewHtml: nextPreview, files: nextFiles }),
    }).catch(() => {});
    if (path === "preview.html") setRefreshKey((k) => k + 1);
    showNotice(`Perubahan ${path} diterapkan.`);
  };

  const isAdmin = ADMIN_ROLE_SET.has(user.role);

  return (
    <div className="flex h-screen overflow-hidden bg-[#F6F7F9] text-[#111827] dark:bg-[#0B0D10] dark:text-[#F3F4F6]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-black/[0.08] bg-white transition-transform lg:static lg:translate-x-0 dark:border-white/[0.08] dark:bg-[#0E1116] ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-black/[0.08] px-4 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={onGoHome}
            className="font-display cursor-pointer text-base font-bold tracking-tight"
          >
            Vibra Code
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="cursor-pointer rounded p-1 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSection(id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#3B82F6]/12 text-[#2563EB] dark:bg-[#3B82F6]/18 dark:text-[#93C5FD]"
                    : "text-[#4B5563] hover:bg-black/[0.04] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:bg-white/[0.05] dark:hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {id === "notifications" && (overview?.unreadNotifications ?? 0) > 0 && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#3B82F6]">
                    {overview?.unreadNotifications}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-black/[0.08] p-3 dark:border-white/[0.08]">
          {isAdmin && (
            <button
              type="button"
              onClick={onGoAdmin}
              className="mb-2 flex w-full cursor-pointer items-center gap-2 rounded-lg bg-[#3B82F6]/10 px-3 py-2 text-xs font-semibold text-[#2563EB] transition-colors hover:bg-[#3B82F6]/20 dark:text-[#93C5FD]"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Panel Admin (/admin)</span>
            </button>
          )}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold">{user.name}</div>
              <div className="truncate text-[11px] text-[#6B7280]">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar"
              className="cursor-pointer rounded-lg p-1.5 text-[#6B7280] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/[0.08] bg-white px-4 dark:border-white/[0.08] dark:bg-[#101318]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="cursor-pointer rounded-lg p-1.5 hover:bg-black/[0.05] lg:hidden dark:hover:bg-white/[0.08]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="font-display text-sm font-semibold">
              {NAV_ITEMS.find((n) => n.id === section)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSection("topup")}
              className="cursor-pointer font-mono text-xs tabular-nums text-[#374151] hover:text-[#3B82F6] dark:text-[#D1D5DB]"
            >
              Saldo: <strong>{formatCredits(overview?.balanceCredits ?? 0)} kr</strong>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B5563] hover:bg-black/[0.05] dark:text-[#9CA3AF] dark:hover:bg-white/[0.08]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-black/10 bg-[#111827] px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:border-white/15 dark:bg-[#1F2937]">
            {toast}
          </div>
        )}

        <main className="min-h-0 flex-1 overflow-y-auto">
          {section === "overview" && (
            <div className="mx-auto max-w-5xl space-y-8 p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold">Halo, {user.name}</h2>
                  <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                    Ringkasan aktivitas proyek, pemakaian AI, dan saldo kredit akun Anda.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSection("builder")}
                  className="flex cursor-pointer items-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Buka AI App Builder</span>
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: "Saldo kredit", value: `${formatCredits(overview?.balanceCredits ?? 0)} kr` },
                  { label: "Proyek aktif", value: String(overview?.projectCount ?? 0) },
                  { label: "Total AI request", value: String(overview?.totalRequests ?? 0) },
                  { label: "Token terpakai", value: formatCredits(overview?.totalTokens ?? 0) },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]"
                  >
                    <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">{kpi.label}</div>
                    <div className="font-display mt-1.5 text-2xl font-bold tabular-nums">
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="font-display mb-4 text-lg font-semibold">Mulai dari template</h3>
                <div className="grid gap-5 md:grid-cols-3">
                  {STARTER_TEMPLATES.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onSelect={(t) => void createProjectFromTemplate(t)}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === "builder" && (
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-black/[0.08] bg-white px-4 py-2 dark:border-white/[0.08] dark:bg-[#101318]">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeProjectId ?? ""}
                    onChange={(e) => {
                      setActiveProjectId(e.target.value || null);
                      setRefreshKey((k) => k + 1);
                    }}
                    className="rounded-lg border border-black/[0.1] bg-[#F7F8FA] px-2.5 py-1.5 text-xs font-medium dark:border-white/[0.1] dark:bg-[#181C24]"
                  >
                    <option value="">Proyek baru otomatis</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedModelId}
                    onChange={(e) => setSelectedModelId(e.target.value)}
                    className="rounded-lg border border-black/[0.1] bg-[#F7F8FA] px-2.5 py-1.5 font-mono text-xs dark:border-white/[0.1] dark:bg-[#181C24]"
                  >
                    {models.length > 0 ? (
                      models.map((m) => (
                        <option key={String(m.id)} value={String(m.model_id)}>
                          {String(m.display_name)} ({String(m.provider_slug)})
                        </option>
                      ))
                    ) : (
                      <option value="gemini-helium">Gemini Helium</option>
                    )}
                  </select>
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-[#F1F3F5] p-0.5 dark:bg-[#181C24]">
                  {(
                    [
                      { id: "preview", label: "Preview", icon: Smartphone },
                      { id: "code", label: "Code", icon: Code2 },
                      { id: "diff", label: "Diff", icon: GitCompare },
                      { id: "details", label: "Details", icon: Settings },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setWorkspaceTab(id)}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                        workspaceTab === id
                          ? "bg-white text-[#111827] shadow-sm dark:bg-[#262C38] dark:text-white"
                          : "text-[#4B5563] dark:text-[#9CA3AF]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex min-h-0 flex-1 overflow-hidden">
                <div className="flex w-full shrink-0 flex-col border-r border-black/[0.08] lg:w-[390px] dark:border-white/[0.08]">
                  <ChatPanel
                    messages={activeProject?.messages ?? []}
                    currentSnapshotId={activeProject?.currentSnapshotId ?? ""}
                    platform={activeProject?.platform ?? "ios"}
                    promptValue={workspacePrompt}
                    onPromptChange={setWorkspacePrompt}
                    onSend={(imgs) => void handleBuilderSend(imgs)}
                    isGenerating={isGenerating}
                    onOpenFile={(path) => {
                      setSelectedCodePath(path);
                      setWorkspaceTab("code");
                    }}
                    onRevertSnapshot={(sid) => {
                      if (!activeProject) return;
                      const snap = activeProject.snapshots.find((s) => s.id === sid);
                      if (!snap) return;
                      setProjects((prev) =>
                        prev.map((p) =>
                          p.id === activeProject.id
                            ? { ...p, previewHtml: snap.previewHtml, files: snap.files, currentSnapshotId: sid }
                            : p
                        )
                      );
                      setRefreshKey((k) => k + 1);
                      setWorkspaceTab("preview");
                    }}
                  />
                </div>
                <div className="hidden min-w-0 flex-1 lg:block">
                  {activeProject ? (
                    <>
                      {workspaceTab === "preview" && (
                        <DevicePreview
                          appName={activeProject.name}
                          previewHtml={activeProject.previewHtml}
                          platform={activeProject.platform}
                          onPlatformChange={(platform) => void handleSaveProjectMeta({ platform })}
                          refreshKey={refreshKey}
                          onRefresh={() => setRefreshKey((k) => k + 1)}
                          onFixWithAI={(err) => void handleBuilderSend([], "Perbaiki error runtime ini.", err)}
                        />
                      )}
                      {workspaceTab === "code" && (
                        <CodeInspector
                          previewHtml={activeProject.previewHtml}
                          files={activeProject.files}
                          selectedPath={selectedCodePath}
                          onSelectPath={setSelectedCodePath}
                          onSaveFile={(p, c) => void handleSaveEditedFile(p, c)}
                        />
                      )}
                      {workspaceTab === "diff" && (
                        <DiffViewer
                          snapshots={activeProject.snapshots}
                          currentSnapshotId={activeProject.currentSnapshotId}
                        />
                      )}
                      {workspaceTab === "details" && (
                        <ProjectDetailsPanel
                          project={activeProject}
                          onUpdateMeta={(u) => void handleSaveProjectMeta(u)}
                          onDeleteProject={() => void handleDeleteProject(activeProject.id)}
                        />
                      )}
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center bg-[#EDEFF3] p-8 text-center dark:bg-[#080A0D]">
                      <Sparkles className="mb-3 h-8 w-8 text-[#3B82F6]" />
                      <h3 className="font-display text-lg font-semibold">
                        Mulai proyek pertama Anda
                      </h3>
                      <p className="mt-1.5 max-w-sm text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                        Ketik deskripsi aplikasi pada kolom chat di sebelah kiri, atau pilih salah
                        satu template di Overview.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {section === "projects" && (
            <div className="mx-auto max-w-5xl p-6">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="font-display text-xl font-bold">Proyek tersimpan ({projects.length})</h2>
                <button
                  type="button"
                  onClick={() => setSection("builder")}
                  className="cursor-pointer rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Buat Proyek Baru
                </button>
              </div>
              {projects.length === 0 ? (
                <div className="rounded-2xl border border-black/[0.08] bg-white p-10 text-center text-sm text-[#6B7280] dark:border-white/[0.08] dark:bg-[#12151B]">
                  Belum ada proyek. Buka AI App Builder atau pilih template untuk memulai.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-col justify-between rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProjectId(p.id);
                          setWorkspaceTab("preview");
                          setSection("builder");
                        }}
                        className="cursor-pointer text-left"
                      >
                        <div className="text-xs text-[#6B7280]">
                          {p.platform.toUpperCase()} · {formatDateTime(p.updatedAt)}
                        </div>
                        <div className="font-display mt-1 text-lg font-semibold">{p.name}</div>
                        <p className="mt-1 line-clamp-2 text-xs text-[#6B7280]">{p.description}</p>
                      </button>
                      <div className="mt-4 flex items-center justify-between border-t border-black/[0.06] pt-3 text-xs dark:border-white/[0.06]">
                        <span className="tabular-nums text-[#6B7280]">{p.snapshots.length} versi</span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProject(p.id)}
                          className="flex cursor-pointer items-center gap-1 text-[#DC2626] hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "models" && (
            <div className="mx-auto max-w-5xl p-6">
              <h2 className="font-display mb-4 text-xl font-bold">Model AI tersedia</h2>
              <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/[0.08] text-xs text-[#6B7280] dark:border-white/[0.08]">
                      <th className="px-4 py-3">Model</th>
                      <th className="px-4 py-3">Provider</th>
                      <th className="px-4 py-3">Kategori</th>
                      <th className="px-4 py-3 text-right">Input / 1K</th>
                      <th className="px-4 py-3 text-right">Output / 1K</th>
                      <th className="px-4 py-3 text-right">Biaya tetap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {models.map((m) => (
                      <tr key={String(m.id)}>
                        <td className="px-4 py-3 font-medium">
                          {String(m.display_name)}
                          <div className="font-mono text-xs font-normal text-[#6B7280]">
                            {String(m.model_id)}
                          </div>
                        </td>
                        <td className="px-4 py-3 capitalize">{String(m.provider_slug)}</td>
                        <td className="px-4 py-3 capitalize">{String(m.category)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {String(m.input_price_per_1k)} kr
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {String(m.output_price_per_1k)} kr
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {String(m.fixed_fee_credits)} kr
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(section === "generations" || section === "usage") && (
            <div className="mx-auto max-w-5xl space-y-6 p-6">
              <h2 className="font-display text-xl font-bold">
                {section === "generations" ? "Riwayat generasi AI" : "Ringkasan penggunaan AI"}
              </h2>
              {section === "usage" && usage.byModel.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {usage.byModel.map((m) => (
                    <div
                      key={`${String(m.provider_slug)}-${String(m.model_id)}`}
                      className="rounded-xl border border-black/[0.08] bg-white p-4 dark:border-white/[0.08] dark:bg-[#12151B]"
                    >
                      <div className="font-mono text-xs text-[#3B82F6]">{String(m.model_id)}</div>
                      <div className="mt-2 text-lg font-bold tabular-nums">
                        {formatCredits(Number(m.credits || 0))} kr
                      </div>
                      <div className="mt-1 text-xs text-[#6B7280] tabular-nums">
                        {String(m.calls)} request · {formatCredits(Number(m.input_tokens) + Number(m.output_tokens))} token
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] text-[#6B7280] dark:border-white/[0.08]">
                      <th className="px-4 py-3">Waktu</th>
                      <th className="px-4 py-3">Model</th>
                      <th className="px-4 py-3">Prompt</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Token</th>
                      <th className="px-4 py-3 text-right">Kredit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {usage.requests.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-[#6B7280]">
                          Belum ada riwayat generasi AI.
                        </td>
                      </tr>
                    ) : (
                      usage.requests.map((r) => (
                        <tr key={String(r.id)}>
                          <td className="px-4 py-3 tabular-nums">{formatDateTime(Number(r.created_at))}</td>
                          <td className="px-4 py-3 font-mono">{String(r.model_id)}</td>
                          <td className="max-w-xs truncate px-4 py-3">{String(r.prompt_preview)}</td>
                          <td className="px-4 py-3 capitalize">{String(r.status)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatCredits(Number(r.input_tokens || 0) + Number(r.output_tokens || 0))}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatCredits(Number(r.billed_credits || 0))} kr
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "wallet" && (
            <div className="mx-auto max-w-5xl space-y-6 p-6">
              <div className="rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12151B]">
                <div className="text-xs text-[#6B7280]">Saldo kredit aktif</div>
                <div className="font-display mt-1 text-4xl font-bold tabular-nums">
                  {formatCredits(walletData.balance)} <span className="text-lg font-medium text-[#6B7280]">kredit</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSection("topup")}
                  className="mt-4 cursor-pointer rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                >
                  Top Up Saldo
                </button>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] text-[#6B7280] dark:border-white/[0.08]">
                      <th className="px-4 py-3">Waktu</th>
                      <th className="px-4 py-3">Tipe</th>
                      <th className="px-4 py-3">Keterangan</th>
                      <th className="px-4 py-3 text-right">Mutasi</th>
                      <th className="px-4 py-3 text-right">Saldo Akhir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {walletData.transactions.map((t) => {
                      const amt = Number(t.amount_credits);
                      return (
                        <tr key={String(t.id)}>
                          <td className="px-4 py-3 tabular-nums">{formatDateTime(Number(t.created_at))}</td>
                          <td className="px-4 py-3 capitalize">{String(t.type).replace("_", " ")}</td>
                          <td className="px-4 py-3">{String(t.description)}</td>
                          <td
                            className={`px-4 py-3 text-right font-mono font-medium tabular-nums ${
                              amt >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"
                            }`}
                          >
                            {amt >= 0 ? "+" : ""}
                            {formatCredits(amt)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatCredits(Number(t.balance_after))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "topup" && (
            <div className="mx-auto max-w-3xl space-y-6 p-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Top Up kredit via NeetPay</h2>
                <p className="mt-1 text-sm text-[#6B7280]">
                  Pembayaran diproses otomatis. Saldo ditambahkan hanya setelah webhook pembayaran
                  terverifikasi sah oleh server.
                </p>
              </div>
              {!catalog?.paymentConfigured && (
                <div className="rounded-xl border border-[#D97706]/40 bg-[#FFFBEB] p-4 text-xs text-[#92400E] dark:bg-[#231A0B] dark:text-[#FCD34D]">
                  Status integrasi NeetPay: belum diaktifkan atau API Key belum diisi oleh admin.
                  Konfigurasikan di <span className="font-mono">/admin → Payment Gateway</span>.
                </div>
              )}
              {topupError && (
                <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#991B1B] dark:bg-[#231012] dark:text-[#FCA5A5]">
                  {topupError}
                </div>
              )}
              <form onSubmit={handleCreateTopup} className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(catalog?.packages ?? []).map((pkg) => (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPkgId(pkg.id)}
                      className={`cursor-pointer rounded-xl border p-4 text-left transition-colors ${
                        selectedPkgId === pkg.id
                          ? "border-[#3B82F6] bg-[#3B82F6]/10"
                          : "border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]"
                      }`}
                    >
                      <div className="font-semibold">{pkg.name}</div>
                      <div className="font-display mt-1 text-lg font-bold tabular-nums">
                        {formatIdr(pkg.price_idr)}
                      </div>
                      <div className="mt-0.5 font-mono text-xs tabular-nums text-[#3B82F6]">
                        {formatCredits(pkg.credits + pkg.bonus_credits)} kredit
                      </div>
                    </button>
                  ))}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Kode kupon (opsional)"
                    className="rounded-xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm dark:border-white/[0.1] dark:bg-[#12151B]"
                  />
                  <input
                    type="tel"
                    value={topupPhone}
                    onChange={(e) => setTopupPhone(e.target.value)}
                    placeholder="Nomor WhatsApp/HP (opsional)"
                    className="rounded-xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm dark:border-white/[0.1] dark:bg-[#12151B]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!selectedPkgId || topupLoading}
                  className="cursor-pointer rounded-xl bg-[#3B82F6] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {topupLoading ? "Membuat invoice..." : "Buat Invoice NeetPay"}
                </button>
              </form>
            </div>
          )}

          {section === "transactions" && (
            <div className="mx-auto max-w-5xl p-6">
              <h2 className="font-display mb-4 text-xl font-bold">Riwayat transaksi top up</h2>
              <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#12151B]">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] text-[#6B7280] dark:border-white/[0.08]">
                      <th className="px-4 py-3">Order ID</th>
                      <th className="px-4 py-3">Paket</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Kredit</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Link</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {orders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-[#6B7280]">
                          Belum ada transaksi top up.
                        </td>
                      </tr>
                    ) : (
                      orders.map((o) => (
                        <tr key={String(o.id)}>
                          <td className="px-4 py-3 font-mono">{String(o.order_id)}</td>
                          <td className="px-4 py-3">{String(o.package_name)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatIdr(Number(o.total_idr))}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatCredits(Number(o.credits_to_add))} kr
                          </td>
                          <td className="px-4 py-3 capitalize">{String(o.status)}</td>
                          <td className="px-4 py-3">
                            {typeof o.payment_url === "string" && o.payment_url.startsWith("http") ? (
                              <a
                                href={o.payment_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#3B82F6] hover:underline"
                              >
                                Bayar
                              </a>
                            ) : (
                              "-"
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "subscriptions" && (
            <div className="mx-auto max-w-5xl space-y-6 p-6">
              <h2 className="font-display text-xl font-bold">Langganan saya</h2>
              <div className="rounded-xl border border-black/[0.08] bg-white p-5 text-sm dark:border-white/[0.08] dark:bg-[#12151B]">
                Paket aktif:{" "}
                <strong className="uppercase">{String(subPlan.current?.plan_code || "free")}</strong>
              </div>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {subPlan.plans.map((plan) => (
                  <div
                    key={String(plan.id)}
                    className="rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]"
                  >
                    <div className="font-display font-semibold">{String(plan.name)}</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums">
                      {Number(plan.monthly_price_idr) === 0
                        ? "Gratis"
                        : formatIdr(Number(plan.monthly_price_idr))}
                    </div>
                    <div className="mt-1 text-xs text-[#3B82F6] tabular-nums">
                      {formatCredits(Number(plan.monthly_credits))} kr/bln
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === "apikeys" && (
            <div className="mx-auto max-w-3xl space-y-6 p-6">
              <h2 className="font-display text-xl font-bold">API Keys pribadi</h2>
              <form onSubmit={handleCreateApiKey} className="flex gap-2">
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Nama key (mis. CI/CD)"
                  className="flex-1 rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-sm dark:border-white/[0.1] dark:bg-[#12151B]"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                >
                  Buat Key
                </button>
              </form>
              {createdPlaintextKey && (
                <div className="rounded-xl border border-[#16A34A]/40 bg-[#F0FDF4] p-4 text-xs dark:bg-[#0B2214]">
                  <div className="font-semibold text-[#166534] dark:text-[#86EFAC]">
                    Salin key sekarang (hanya ditampilkan satu kali):
                  </div>
                  <div className="mt-2 select-all break-all font-mono">{createdPlaintextKey}</div>
                </div>
              )}
              <div className="space-y-2">
                {apiKeys.map((k) => (
                  <div
                    key={String(k.id)}
                    className="flex items-center justify-between rounded-xl border border-black/[0.08] bg-white px-4 py-3 text-xs dark:border-white/[0.08] dark:bg-[#12151B]"
                  >
                    <div>
                      <div className="font-semibold">{String(k.name)}</div>
                      <div className="font-mono text-[#6B7280]">{String(k.key_prefix)}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="capitalize">{String(k.status)}</span>
                      {k.status === "active" && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/user/api-keys/${String(k.id)}`, { method: "DELETE" });
                            const list = await apiFetch<{ keys: Array<Record<string, unknown>> }>("/api/user/api-keys");
                            setApiKeys(list.keys);
                          }}
                          className="cursor-pointer text-[#DC2626] hover:underline"
                        >
                          Cabut
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === "notifications" && (
            <div className="mx-auto max-w-3xl space-y-4 p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold">Notifikasi</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch("/api/user/notifications/read-all", { method: "POST" });
                    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
                    void loadOverview();
                  }}
                  className="cursor-pointer text-xs font-medium text-[#3B82F6]"
                >
                  Tandai semua dibaca
                </button>
              </div>
              {notifications.length === 0 ? (
                <div className="rounded-xl border border-black/[0.08] bg-white p-8 text-center text-sm text-[#6B7280] dark:border-white/[0.08] dark:bg-[#12151B]">
                  Belum ada notifikasi.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={String(n.id)}
                    className={`rounded-xl border p-4 text-sm ${
                      n.is_read
                        ? "border-black/[0.06] bg-white/60 dark:border-white/[0.06] dark:bg-[#12151B]/60"
                        : "border-[#3B82F6]/30 bg-white dark:bg-[#12151B]"
                    }`}
                  >
                    <div className="font-semibold">{String(n.title)}</div>
                    <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">{String(n.message)}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {section === "support" && (
            <div className="mx-auto max-w-3xl space-y-6 p-6">
              <h2 className="font-display text-xl font-bold">Tiket bantuan</h2>
              <form
                onSubmit={handleCreateTicket}
                className="space-y-3 rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]"
              >
                <input
                  required
                  value={ticketForm.subject}
                  onChange={(e) => setTicketForm((f) => ({ ...f, subject: e.target.value }))}
                  placeholder="Subjek pertanyaan atau kendala"
                  className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2 text-sm dark:border-white/[0.1] dark:bg-[#0D1015]"
                />
                <textarea
                  required
                  rows={3}
                  value={ticketForm.message}
                  onChange={(e) => setTicketForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Jelaskan detail kendala Anda..."
                  className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2 text-sm dark:border-white/[0.1] dark:bg-[#0D1015]"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                >
                  Kirim Tiket
                </button>
              </form>
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div
                    key={String(t.id)}
                    className="rounded-xl border border-black/[0.08] bg-white p-4 dark:border-white/[0.08] dark:bg-[#12151B]"
                  >
                    <div className="flex items-center justify-between text-xs text-[#6B7280]">
                      <span className="font-semibold text-[#111827] dark:text-white">
                        {String(t.subject)}
                      </span>
                      <span className="capitalize">{String(t.status)}</span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {((t.messages as Array<Record<string, unknown>>) ?? []).map((m) => (
                        <div key={String(m.id)} className="rounded-lg bg-[#F7F8FA] p-2.5 text-xs dark:bg-[#0D1015]">
                          <span className="font-semibold capitalize">{String(m.sender_role)}: </span>
                          {String(m.message)}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(section === "settings" || section === "profile") && (
            <div className="mx-auto max-w-xl space-y-6 p-6">
              <h2 className="font-display text-xl font-bold">
                {section === "profile" ? "Profil saya" : "Pengaturan akun"}
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch("/api/auth/profile", {
                    method: "PATCH",
                    body: JSON.stringify({ name: profileName }),
                  });
                  showNotice("Profil diperbarui.");
                }}
                className="space-y-3 rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]"
              >
                <label className="block text-xs font-medium text-[#6B7280]">Nama lengkap</label>
                <input
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2 text-sm dark:border-white/[0.1] dark:bg-[#0D1015]"
                />
                <div className="text-xs text-[#6B7280]">
                  Email: {user.email} · Role: {user.role}
                </div>
                <button
                  type="submit"
                  className="cursor-pointer rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                >
                  Simpan profil
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch("/api/auth/password", {
                      method: "PATCH",
                      body: JSON.stringify(pwForm),
                    });
                    setPwForm({ currentPassword: "", newPassword: "" });
                    showNotice("Password berhasil diubah.");
                  } catch (err: unknown) {
                    showNotice(err instanceof Error ? err.message : "Gagal mengubah password.");
                  }
                }}
                className="space-y-3 rounded-2xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12151B]"
              >
                <div className="text-sm font-semibold">Ubah password</div>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  placeholder="Password saat ini"
                  className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2 text-sm dark:border-white/[0.1] dark:bg-[#0D1015]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                  placeholder="Password baru (min 8 karakter)"
                  className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2 text-sm dark:border-white/[0.1] dark:bg-[#0D1015]"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-xl border border-black/[0.1] px-4 py-2 text-xs font-semibold dark:border-white/[0.1]"
                >
                  Perbarui password
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
