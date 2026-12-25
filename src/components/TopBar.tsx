import type { AppView } from "../types";

interface TopBarProps {
  view: AppView;
  hasActiveProject: boolean;
  onNavigate: (view: AppView) => void;
  onNewApp: () => void;
}

export function TopBar({ view, hasActiveProject, onNavigate, onNewApp }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-black/[0.08] bg-[#F6F7F9]/90 px-5 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0B0D10]/90">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate("home")}
          className="font-display shrink-0 cursor-pointer whitespace-nowrap text-lg font-bold tracking-tight text-[#111827] transition-opacity hover:opacity-80 dark:text-[#F3F4F6]"
        >
          Vibra Code
        </button>

        <nav className="hidden items-center gap-6 md:flex">
          <button
            type="button"
            onClick={() => onNavigate("home")}
            className={`shrink-0 cursor-pointer whitespace-nowrap text-sm font-medium transition-colors ${
              view === "home"
                ? "text-[#111827] underline decoration-[#3B82F6] decoration-2 underline-offset-8 dark:text-white"
                : "text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-white"
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate("templates")}
            className={`shrink-0 cursor-pointer whitespace-nowrap text-sm font-medium transition-colors ${
              view === "templates"
                ? "text-[#111827] underline decoration-[#3B82F6] decoration-2 underline-offset-8 dark:text-white"
                : "text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-white"
            }`}
          >
            Templates
          </button>
          {hasActiveProject && (
            <button
              type="button"
              onClick={() => onNavigate("workspace")}
              className={`shrink-0 cursor-pointer whitespace-nowrap text-sm font-medium transition-colors ${
                view === "workspace"
                  ? "text-[#111827] underline decoration-[#3B82F6] decoration-2 underline-offset-8 dark:text-white"
                  : "text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-white"
              }`}
            >
              Workspace
            </button>
          )}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onNewApp}
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            New App
          </button>
        </div>
      </div>
    </header>
  );
}
