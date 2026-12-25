import { useState } from "react";
import { Check, Copy, Download, FileJson, Trash2 } from "lucide-react";
import type { VibraProject } from "../types";
import { downloadTextFile } from "../utils/storage";

interface ProjectDetailsPanelProps {
  project: VibraProject;
  onUpdateMeta: (updates: Partial<Pick<VibraProject, "name" | "bundleId" | "description" | "accentColor">>) => void;
  onDeleteProject: () => void;
}

const ACCENT_OPTIONS = ["#3B82F6", "#0EA5E9", "#16A34A", "#9A4A28", "#D97706", "#DC2626"];

export function ProjectDetailsPanel({
  project,
  onUpdateMeta,
  onDeleteProject,
}: ProjectDetailsPanelProps) {
  const [copiedCmd, setCopiedCmd] = useState(false);

  const slug =
    project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "vibra-app";

  const expoSnippet = `npx create-expo-app@latest ${slug} --template blank-typescript\ncd ${slug}\nnpx expo install expo-router react-native-safe-area-context`;

  const handleCopyExpo = async () => {
    try {
      await navigator.clipboard.writeText(expoSnippet);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleExportHtml = () => {
    downloadTextFile(`${slug}.html`, project.previewHtml, "text/html");
  };

  const handleExportJson = () => {
    const bundle = {
      name: project.name,
      bundleId: project.bundleId,
      platform: project.platform,
      description: project.description,
      accentColor: project.accentColor,
      exportedAt: new Date().toISOString(),
      previewHtml: project.previewHtml,
      files: project.files,
    };
    downloadTextFile(`${slug}-bundle.json`, JSON.stringify(bundle, null, 2), "application/json");
  };

  return (
    <div className="h-full overflow-y-auto bg-white p-6 md:p-8 dark:bg-[#0D1015]">
      <div className="mx-auto max-w-2xl space-y-8">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#111827] dark:text-[#F3F4F6]">
            App configuration
          </h2>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            Update app identity details and export your runnable preview or Expo source bundle.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF]">
              App name
            </label>
            <input
              type="text"
              value={project.name}
              onChange={(e) => onUpdateMeta({ name: e.target.value })}
              className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#3B82F6] focus:outline-none dark:border-white/[0.1] dark:bg-[#141820] dark:text-[#F3F4F6]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF]">
              Bundle identifier
            </label>
            <input
              type="text"
              value={project.bundleId}
              onChange={(e) => onUpdateMeta({ bundleId: e.target.value })}
              className="w-full rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2.5 font-mono text-sm text-[#111827] focus:border-[#3B82F6] focus:outline-none dark:border-white/[0.1] dark:bg-[#141820] dark:text-[#F3F4F6]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF]">
              Description
            </label>
            <textarea
              rows={3}
              value={project.description}
              onChange={(e) => onUpdateMeta({ description: e.target.value })}
              className="w-full resize-none rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#3B82F6] focus:outline-none dark:border-white/[0.1] dark:bg-[#141820] dark:text-[#F3F4F6]"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF]">
              Accent color
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              {ACCENT_OPTIONS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdateMeta({ accentColor: hex })}
                  aria-label={`Select accent color ${hex}`}
                  className={`h-8 w-8 cursor-pointer rounded-full transition-transform ${
                    project.accentColor.toLowerCase() === hex.toLowerCase()
                      ? "scale-110 ring-2 ring-[#111827] ring-offset-2 dark:ring-white dark:ring-offset-[#0D1015]"
                      : "hover:scale-105"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-black/[0.08] pt-6 dark:border-white/[0.08]">
          <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">Export</h3>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExportHtml}
              className="flex cursor-pointer items-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB]"
            >
              <Download className="h-4 w-4" />
              <span>Download HTML Preview</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-4 py-2.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-black/[0.04] dark:border-white/[0.1] dark:bg-[#161A22] dark:text-[#F3F4F6] dark:hover:bg-white/[0.06]"
            >
              <FileJson className="h-4 w-4" />
              <span>Download Project Bundle (JSON)</span>
            </button>
          </div>
        </div>

        <div className="border-t border-black/[0.08] pt-6 dark:border-white/[0.08]">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Run locally with Expo
            </h3>
            <button
              type="button"
              onClick={handleCopyExpo}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:bg-black/[0.05] dark:text-[#9CA3AF] dark:hover:bg-white/[0.07]"
            >
              {copiedCmd ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedCmd ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre className="mt-2.5 overflow-x-auto rounded-xl border border-black/[0.08] bg-[#F7F8FA] p-4 font-mono text-xs leading-relaxed text-[#1F2937] dark:border-white/[0.08] dark:bg-[#12151B] dark:text-[#D1D5DB]">
            {expoSnippet}
          </pre>
        </div>

        <div className="border-t border-black/[0.08] pt-6 dark:border-white/[0.08]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#DC2626]">Delete project</h3>
              <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Removes this app and all saved snapshots from local browser storage.
              </p>
            </div>
            <button
              type="button"
              onClick={onDeleteProject}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-3.5 py-2 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#DC2626]/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
