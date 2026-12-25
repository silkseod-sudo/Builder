import { useEffect, useState } from "react";
import { Check, Copy, FileCode2, Save } from "lucide-react";
import type { ProjectFile } from "../types";

interface CodeInspectorProps {
  previewHtml: string;
  files: ProjectFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
  onSaveFile: (path: string, content: string) => void;
}

export function CodeInspector({
  previewHtml,
  files,
  selectedPath,
  onSelectPath,
  onSaveFile,
}: CodeInspectorProps) {
  const allFiles: ProjectFile[] = [
    { path: "preview.html", language: "html", content: previewHtml },
    ...files,
  ];
  const activeFile = allFiles.find((f) => f.path === selectedPath) ?? allFiles[0];

  const [draft, setDraft] = useState(activeFile.content);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDraft(activeFile.content);
  }, [activeFile.path, activeFile.content]);

  const isDirty = draft !== activeFile.content;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSave = () => {
    if (!isDirty) return;
    onSaveFile(activeFile.path, draft);
  };

  const lines = draft.split("\n");

  return (
    <div className="flex h-full min-h-0 flex-col bg-white md:flex-row dark:bg-[#0D1015]">
      <aside className="w-full shrink-0 border-b border-black/[0.08] bg-[#F7F8FA] md:w-56 md:border-b-0 md:border-r dark:border-white/[0.08] dark:bg-[#101318]">
        <div className="border-b border-black/[0.06] px-4 py-3 text-xs font-semibold text-[#4B5563] dark:border-white/[0.06] dark:text-[#9CA3AF]">
          Project files ({allFiles.length})
        </div>
        <div className="flex gap-1 overflow-x-auto p-2 md:flex-col md:overflow-x-visible">
          {allFiles.map((file) => {
            const active = file.path === activeFile.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => onSelectPath(file.path)}
                className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left font-mono text-xs transition-colors ${
                  active
                    ? "bg-[#3B82F6]/12 font-medium text-[#2563EB] dark:bg-[#3B82F6]/18 dark:text-[#93C5FD]"
                    : "text-[#374151] hover:bg-black/[0.04] dark:text-[#CBD5E1] dark:hover:bg-white/[0.05]"
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                <span className="truncate">{file.path}</span>
              </button>
            );
          })}
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-black/[0.08] bg-[#F7F8FA] px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#101318]">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="truncate font-mono font-medium text-[#111827] dark:text-[#F3F4F6]">
              {activeFile.path}
            </span>
            <span className="text-[#9CA3AF]">·</span>
            <span className="shrink-0 tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
              {lines.length} lines
            </span>
            {isDirty && (
              <>
                <span className="text-[#9CA3AF]">·</span>
                <span className="shrink-0 font-medium text-[#D97706]">Unsaved</span>
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {isDirty && (
              <button
                type="button"
                onClick={handleSave}
                className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Apply</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs font-medium text-[#374151] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#181C24] dark:text-[#E5E7EB] dark:hover:bg-white/[0.06]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 overflow-auto bg-[#FAFAFB] dark:bg-[#0B0D10]">
          <div
            aria-hidden="true"
            className="select-none border-r border-black/[0.06] px-3 py-4 text-right font-mono text-[12px] leading-6 text-[#9CA3AF] dark:border-white/[0.06] dark:text-[#4B5563]"
          >
            {lines.map((_, i) => (
              <div key={i} className="tabular-nums">
                {i + 1}
              </div>
            ))}
          </div>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            aria-label={`Code editor for ${activeFile.path}`}
            className="min-h-full w-full flex-1 resize-none bg-transparent px-4 py-4 font-mono text-[12px] leading-6 text-[#111827] focus:outline-none dark:text-[#E5E7EB]"
          />
        </div>
      </div>
    </div>
  );
}
