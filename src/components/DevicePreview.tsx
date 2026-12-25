import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Download,
  Monitor,
  RefreshCw,
  Smartphone,
  Wrench,
  X,
} from "lucide-react";
import type { Platform, PreviewConsoleError } from "../types";
import { injectRuntimeBridge } from "../utils/iframeBridge";
import { downloadTextFile } from "../utils/storage";

interface DevicePreviewProps {
  appName: string;
  previewHtml: string;
  platform: Platform;
  onPlatformChange: (platform: Platform) => void;
  refreshKey: number;
  onRefresh: () => void;
  onFixWithAI: (errorSummary: string) => void;
}

export function DevicePreview({
  appName,
  previewHtml,
  platform,
  onPlatformChange,
  refreshKey,
  onRefresh,
  onFixWithAI,
}: DevicePreviewProps) {
  const [consoleErrors, setConsoleErrors] = useState<PreviewConsoleError[]>([]);
  const [clockText, setClockText] = useState("9:41");

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: false })
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setConsoleErrors([]);
  }, [previewHtml, refreshKey]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        message?: string;
        source?: string;
        line?: number;
      };
      if (data && data.type === "vibra-runtime-error" && data.message) {
        setConsoleErrors((prev) => [
          ...prev.slice(-4),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            message: data.message || "Runtime error",
            source: data.source,
            line: data.line,
            timestamp: Date.now(),
          },
        ]);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const srcDoc = useMemo(() => injectRuntimeBridge(previewHtml), [previewHtml]);

  const handleDownload = () => {
    const slug = appName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app";
    downloadTextFile(`${slug}.html`, previewHtml, "text/html");
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#EDEFF3] dark:bg-[#080A0D]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] bg-white px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#101318]">
        <div className="flex items-center gap-1 rounded-lg bg-[#F1F3F5] p-0.5 dark:bg-[#181C24]">
          {(
            [
              { id: "ios", label: "iPhone", icon: Smartphone },
              { id: "android", label: "Android", icon: Smartphone },
              { id: "web", label: "Web", icon: Monitor },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onPlatformChange(id)}
              className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                platform === id
                  ? "bg-white text-[#111827] shadow-sm dark:bg-[#262C38] dark:text-white"
                  : "text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefresh}
            title="Reload preview"
            className="flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-[#374151] transition-colors hover:bg-black/[0.06] dark:text-[#D1D5DB] dark:hover:bg-white/[0.08]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Download standalone HTML"
            className="flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-[#374151] transition-colors hover:bg-black/[0.06] dark:text-[#D1D5DB] dark:hover:bg-white/[0.08]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-5">
        {platform === "web" ? (
          <div className="flex h-full min-h-[520px] w-full max-w-[960px] flex-col overflow-hidden rounded-xl border border-black/[0.12] bg-white shadow-xl dark:border-white/[0.12] dark:bg-[#12151B]">
            <div className="flex h-10 shrink-0 items-center gap-3 border-b border-black/[0.08] bg-[#F3F4F6] px-4 dark:border-white/[0.08] dark:bg-[#181C24]">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D1D5DB] dark:bg-[#374151]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#D1D5DB] dark:bg-[#374151]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#D1D5DB] dark:bg-[#374151]" />
              </div>
              <div className="flex-1 truncate rounded-md bg-white px-3 py-1 text-center font-mono text-[11px] text-[#6B7280] dark:bg-[#0E1116] dark:text-[#9CA3AF]">
                {appName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.local
              </div>
            </div>
            <iframe
              key={`${refreshKey}-web`}
              srcDoc={srcDoc}
              title={`${appName} web preview`}
              sandbox="allow-scripts allow-forms allow-modals"
              className="h-full w-full flex-1 border-0 bg-white"
            />
          </div>
        ) : (
          <div
            className={`relative flex shrink-0 flex-col overflow-hidden bg-[#111318] shadow-[0_28px_80px_-16px_rgba(0,0,0,0.65)] ring-1 ring-white/15 ${
              platform === "ios"
                ? "h-[720px] w-[356px] rounded-[50px] p-[11px]"
                : "h-[720px] w-[352px] rounded-[36px] p-[10px]"
            }`}
          >
            <div
              className={`relative flex h-full w-full flex-col overflow-hidden bg-[#0D1015] ${
                platform === "ios" ? "rounded-[40px]" : "rounded-[27px]"
              }`}
            >
              {/* Status bar / notch chrome */}
              <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex h-11 items-center justify-between px-6 text-[12px] font-semibold text-white mix-blend-difference">
                <span className="tabular-nums">{clockText}</span>
                {platform === "ios" ? (
                  <div className="h-[26px] w-[96px] rounded-full bg-black shadow-inner" />
                ) : (
                  <div className="h-3.5 w-3.5 rounded-full bg-black" />
                )}
                <span className="text-[11px] tabular-nums">100%</span>
              </div>

              <iframe
                key={`${refreshKey}-${platform}`}
                srcDoc={srcDoc}
                title={`${appName} live preview`}
                sandbox="allow-scripts allow-forms allow-modals"
                className="h-full w-full flex-1 border-0 bg-[#0D1015]"
              />

              {/* Home indicator */}
              <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-center">
                <div className="h-1 w-28 rounded-full bg-white/40 mix-blend-difference" />
              </div>
            </div>
          </div>
        )}
      </div>

      {consoleErrors.length > 0 && (
        <div className="shrink-0 border-t border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 dark:bg-[#231012]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                  Preview error ({consoleErrors.length})
                </div>
                <div className="mt-0.5 truncate font-mono text-xs text-[#7F1D1D] dark:text-[#FECACA]">
                  {consoleErrors[consoleErrors.length - 1]?.message}
                  {consoleErrors[consoleErrors.length - 1]?.line
                    ? ` (line ${consoleErrors[consoleErrors.length - 1]?.line})`
                    : ""}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onFixWithAI(
                    consoleErrors
                      .map((e) => `${e.message}${e.line ? ` (line ${e.line})` : ""}`)
                      .join("\n")
                  )
                }
                className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C]"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Fix with AI</span>
              </button>
              <button
                type="button"
                onClick={() => setConsoleErrors([])}
                aria-label="Dismiss error"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#991B1B] hover:bg-black/10 dark:text-[#FCA5A5]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
