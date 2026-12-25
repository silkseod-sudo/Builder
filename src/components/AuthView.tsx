import { useState } from "react";
import { AlertCircle, ArrowLeft, Loader2, ShieldCheck } from "lucide-react";
import { apiFetch, setAuthToken } from "../utils/api";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
}

interface AuthViewProps {
  mode: "login" | "register";
  needsAdminSetup: boolean;
  requiresSetupKey: boolean;
  onSwitchMode: (mode: "login" | "register") => void;
  onBackHome: () => void;
  onSuccess: (user: AuthenticatedUser) => void;
}

export function AuthView({
  mode,
  needsAdminSetup,
  requiresSetupKey,
  onSwitchMode,
  onBackHome,
  onSuccess,
}: AuthViewProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [setupKey, setSetupKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = needsAdminSetup && mode === "register";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let endpoint = "/api/auth/login";
      const body: Record<string, string> = { email, password };
      if (needsAdminSetup) {
        endpoint = "/api/auth/setup-admin";
        body.name = name;
        if (requiresSetupKey) body.setupKey = setupKey;
      } else if (mode === "register") {
        endpoint = "/api/auth/register";
        body.name = name;
      }

      const data = await apiFetch<{ token: string; user: AuthenticatedUser }>(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setAuthToken(data.token);
      onSuccess(data.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Autentikasi gagal.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F7F9] px-4 py-12 dark:bg-[#0B0D10]">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={onBackHome}
          className="mb-6 flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke beranda</span>
        </button>

        <div className="rounded-2xl border border-black/[0.08] bg-white p-7 shadow-sm dark:border-white/[0.08] dark:bg-[#12151B]">
          {needsAdminSetup ? (
            <div className="mb-5">
              <div className="mb-2 flex items-center gap-2 text-[#3B82F6]">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-xs font-semibold">Setup awal diperlukan</span>
              </div>
              <h1 className="font-display text-2xl font-bold text-[#111827] dark:text-white">
                Buat akun Super Admin
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                Belum ada administrator terdaftar. Klaim akun Super Admin pertama Anda untuk membuka
                akses penuh ke panel <span className="font-mono">/admin</span>. Formulir ini terkunci
                otomatis setelah digunakan satu kali.
              </p>
            </div>
          ) : (
            <div className="mb-6">
              <h1 className="font-display text-2xl font-bold text-[#111827] dark:text-white">
                {mode === "login" ? "Masuk ke Vibra Code" : "Buat akun baru"}
              </h1>
              <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                {mode === "login"
                  ? "Akses dashboard proyek, saldo kredit, dan AI App Builder."
                  : "Mulai membangun aplikasi mobile dengan AI."}
              </p>
            </div>
          )}

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#991B1B] dark:bg-[#231012] dark:text-[#FCA5A5]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(needsAdminSetup || isSetup || mode === "register") && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                  Nama lengkap
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama Anda"
                  className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#3B82F6] focus:outline-none dark:border-white/[0.1] dark:bg-[#0D1015] dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@domain.com"
                className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#3B82F6] focus:outline-none dark:border-white/[0.1] dark:bg-[#0D1015] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#3B82F6] focus:outline-none dark:border-white/[0.1] dark:bg-[#0D1015] dark:text-white"
              />
            </div>

            {needsAdminSetup && requiresSetupKey && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                  Admin Setup Key
                </label>
                <input
                  type="password"
                  required
                  value={setupKey}
                  onChange={(e) => setSetupKey(e.target.value)}
                  placeholder="Sesuai env ADMIN_SETUP_KEY"
                  className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#3B82F6] focus:outline-none dark:border-white/[0.1] dark:bg-[#0D1015] dark:text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#3B82F6] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {needsAdminSetup
                  ? "Aktifkan Super Admin"
                  : mode === "login"
                    ? "Masuk"
                    : "Daftar akun"}
              </span>
            </button>
          </form>

          {!needsAdminSetup && (
            <div className="mt-5 text-center text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              {mode === "login" ? (
                <>
                  Belum punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => onSwitchMode("register")}
                    className="cursor-pointer font-semibold text-[#3B82F6] hover:underline"
                  >
                    Daftar sekarang
                  </button>
                </>
              ) : (
                <>
                  Sudah punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => onSwitchMode("login")}
                    className="cursor-pointer font-semibold text-[#3B82F6] hover:underline"
                  >
                    Masuk
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
