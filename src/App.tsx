import { useCallback, useEffect, useState } from "react";
import { AdminPanel } from "./components/AdminPanel";
import { AuthView, type AuthenticatedUser } from "./components/AuthView";
import { LandingPage, type PublicCatalog } from "./components/LandingPage";
import { UserDashboard } from "./components/UserDashboard";
import type { StarterTemplate } from "./types";
import { apiFetch, getAuthToken, setAuthToken } from "./utils/api";
import { loadTheme, saveTheme } from "./utils/storage";

type RouteView = "landing" | "login" | "register" | "dashboard" | "admin";

const ADMIN_ROLE_SET = new Set([
  "super_admin",
  "admin",
  "finance_admin",
  "support_admin",
  "moderator",
]);

function pathToRoute(pathname: string): RouteView {
  if (pathname.startsWith("/admin")) return "admin";
  if (pathname.startsWith("/dashboard")) return "dashboard";
  if (pathname.startsWith("/login")) return "login";
  if (pathname.startsWith("/register")) return "register";
  return "landing";
}

function routeToPath(route: RouteView): string {
  if (route === "admin") return "/admin";
  if (route === "dashboard") return "/dashboard";
  if (route === "login") return "/login";
  if (route === "register") return "/register";
  return "/";
}

export default function App() {
  const [theme, setTheme] = useState<"dark" | "light">(() => loadTheme());
  const [route, setRoute] = useState<RouteView>(() => pathToRoute(window.location.pathname));
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [requiresSetupKey, setRequiresSetupKey] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<StarterTemplate | null>(null);

  const navigate = useCallback((next: RouteView) => {
    setRoute(next);
    const targetPath = routeToPath(next);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, "", targetPath);
    }
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(pathToRoute(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    saveTheme(theme);
  }, [theme]);

  const refreshMeta = useCallback(async () => {
    try {
      const [status, cat] = await Promise.all([
        apiFetch<{ needsAdminSetup: boolean; requiresSetupKey: boolean }>("/api/auth/status"),
        apiFetch<PublicCatalog>("/api/public/catalog"),
      ]);
      setNeedsAdminSetup(status.needsAdminSetup);
      setRequiresSetupKey(status.requiresSetupKey);
      setCatalog(cat);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void refreshMeta();
    if (getAuthToken()) {
      apiFetch<{ user: AuthenticatedUser }>("/api/auth/me")
        .then((d) => setUser(d.user))
        .catch(() => {
          setAuthToken(null);
          setUser(null);
        });
    }
  }, [refreshMeta]);

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  const handleAuthSuccess = (authedUser: AuthenticatedUser) => {
    setUser(authedUser);
    setNeedsAdminSetup(false);
    void refreshMeta();
    if (pendingTemplate) {
      navigate("dashboard");
      return;
    }
    if (route === "admin" && ADMIN_ROLE_SET.has(authedUser.role)) {
      navigate("admin");
      return;
    }
    navigate(ADMIN_ROLE_SET.has(authedUser.role) && route === "admin" ? "admin" : "dashboard");
  };

  const handleLogout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore
    }
    setAuthToken(null);
    setUser(null);
    navigate("landing");
  };

  const handleSelectTemplate = (tpl: StarterTemplate) => {
    setPendingTemplate(tpl);
    if (user) {
      navigate("dashboard");
    } else {
      navigate(needsAdminSetup ? "login" : "register");
    }
  };

  const isAdmin = Boolean(user && ADMIN_ROLE_SET.has(user.role));

  if ((route === "login" || route === "register") || ((route === "dashboard" || route === "admin") && !user)) {
    return (
      <AuthView
        mode={route === "register" ? "register" : "login"}
        needsAdminSetup={needsAdminSetup}
        requiresSetupKey={requiresSetupKey}
        onSwitchMode={(m) => navigate(m)}
        onBackHome={() => navigate("landing")}
        onSuccess={handleAuthSuccess}
      />
    );
  }

  if (route === "admin" && user) {
    if (!isAdmin) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F7F9] p-6 text-center dark:bg-[#0B0D10]">
          <h1 className="font-display text-2xl font-bold text-[#111827] dark:text-white">
            Akses Admin Ditolak
          </h1>
          <p className="mt-2 max-w-sm text-sm text-[#6B7280]">
            Akun Anda ({user.email}) memiliki role <strong className="font-mono">{user.role}</strong>{" "}
            dan tidak diizinkan mengakses <span className="font-mono">/admin</span>.
          </p>
          <button
            type="button"
            onClick={() => navigate("dashboard")}
            className="mt-5 cursor-pointer rounded-xl bg-[#3B82F6] px-5 py-2.5 text-xs font-semibold text-white"
          >
            Kembali ke Dashboard
          </button>
        </div>
      );
    }
    return (
      <AdminPanel
        user={user}
        theme={theme}
        onToggleTheme={toggleTheme}
        onBackToDashboard={() => navigate("dashboard")}
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (route === "dashboard" && user) {
    return (
      <UserDashboard
        user={user}
        catalog={catalog}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLogout={() => void handleLogout()}
        onGoAdmin={() => navigate("admin")}
        onGoHome={() => navigate("landing")}
        pendingTemplate={pendingTemplate}
        onClearPendingTemplate={() => setPendingTemplate(null)}
      />
    );
  }

  return (
    <LandingPage
      catalog={catalog}
      theme={theme}
      onToggleTheme={toggleTheme}
      isSignedIn={Boolean(user)}
      isAdmin={isAdmin}
      onGoLogin={() => navigate("login")}
      onGoRegister={() => navigate("register")}
      onGoDashboard={() => navigate("dashboard")}
      onGoAdmin={() => navigate("admin")}
      onSelectTemplate={handleSelectTemplate}
    />
  );
}
