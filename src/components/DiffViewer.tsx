import { useMemo, useState } from "react";
import { GitCompare } from "lucide-react";
import type { AppSnapshot } from "../types";
import { computeLineDiff } from "../utils/diff";
import { formatRelativeTime } from "../utils/storage";

interface DiffViewerProps {
  snapshots: AppSnapshot[];
  currentSnapshotId: string;
}

function getFileContent(snapshot: AppSnapshot, filePath: string): string {
  if (filePath === "preview.html") return snapshot.previewHtml;
  return snapshot.files.find((f) => f.path === filePath)?.content ?? "";
}

export function DiffViewer({ snapshots, currentSnapshotId }: DiffViewerProps) {
  const currentIndex = Math.max(
    0,
    snapshots.findIndex((s) => s.id === currentSnapshotId)
  );
  const currentSnapshot = snapshots[currentIndex];
  const defaultBase = currentIndex > 0 ? snapshots[currentIndex - 1]?.id : snapshots[0]?.id;

  const [baseSnapshotId, setBaseSnapshotId] = useState(defaultBase ?? "");
  const [selectedFile, setSelectedFile] = useState("preview.html");

  const baseSnapshot = snapshots.find((s) => s.id === baseSnapshotId) ?? snapshots[0];

  const filePaths = useMemo(() => {
    if (!currentSnapshot) return [];
    const set = new Set<string>(["preview.html"]);
    currentSnapshot.files.forEach((f) => set.add(f.path));
    baseSnapshot?.files.forEach((f) => set.add(f.path));
    return Array.from(set);
  }, [currentSnapshot, baseSnapshot]);

  const diffLines = useMemo(() => {
    if (!currentSnapshot || !baseSnapshot) return [];
    return computeLineDiff(
      getFileContent(baseSnapshot, selectedFile),
      getFileContent(currentSnapshot, selectedFile)
    );
  }, [baseSnapshot, currentSnapshot, selectedFile]);

  const stats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const line of diffLines) {
      if (line.type === "add") added++;
      if (line.type === "remove") removed++;
    }
    return { added, removed };
  }, [diffLines]);

  if (!currentSnapshot || snapshots.length < 2) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-white p-8 text-center dark:bg-[#0D1015]">
        <GitCompare className="mb-3 h-8 w-8 text-[#9CA3AF]" />
        <h3 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">
          No version changes yet
        </h3>
        <p className="mt-1.5 max-w-sm text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          Send a follow-up prompt in the chat panel to create a new version and compare code diffs
          side by side.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-white dark:bg-[#0D1015]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] bg-[#F7F8FA] px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#101318]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="text-[#6B7280] dark:text-[#9CA3AF]">Compare</label>
          <select
            value={baseSnapshot?.id ?? ""}
            onChange={(e) => setBaseSnapshotId(e.target.value)}
            className="rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 font-medium text-[#111827] focus:outline-none dark:border-white/[0.1] dark:bg-[#181C24] dark:text-[#F3F4F6]"
          >
            {snapshots.map((s, idx) => (
              <option key={s.id} value={s.id}>
                v{idx + 1}: {s.label} ({formatRelativeTime(s.createdAt)})
              </option>
            ))}
          </select>
          <span className="text-[#9CA3AF]">→</span>
          <span className="font-medium text-[#111827] dark:text-[#F3F4F6]">
            v{currentIndex + 1}: {currentSnapshot.label}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className="font-medium text-[#16A34A]">+{stats.added} added</span>
          <span className="font-medium text-[#DC2626]">-{stats.removed} removed</span>
        </div>
      </div>

      <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-black/[0.06] bg-[#FAFAFB] px-3 py-2 dark:border-white/[0.06] dark:bg-[#101318]">
        {filePaths.map((fp) => (
          <button
            key={fp}
            type="button"
            onClick={() => setSelectedFile(fp)}
            className={`shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
              selectedFile === fp
                ? "bg-[#3B82F6]/15 font-medium text-[#2563EB] dark:text-[#93C5FD]"
                : "text-[#4B5563] hover:bg-black/[0.05] dark:text-[#9CA3AF] dark:hover:bg-white/[0.05]"
            }`}
          >
            {fp}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto font-mono text-[12px] leading-6">
        {diffLines.map((line, i) => (
          <div
            key={i}
            className={`flex min-w-max ${
              line.type === "add"
                ? "bg-[#16A34A]/10 text-[#14532D] dark:bg-[#16A34A]/15 dark:text-[#BBF7D0]"
                : line.type === "remove"
                  ? "bg-[#DC2626]/10 text-[#7F1D1D] dark:bg-[#DC2626]/15 dark:text-[#FECACA]"
                  : "text-[#374151] dark:text-[#CBD5E1]"
            }`}
          >
            <span className="w-11 shrink-0 select-none px-2 text-right tabular-nums opacity-45">
              {line.oldNum ?? ""}
            </span>
            <span className="w-11 shrink-0 select-none px-2 text-right tabular-nums opacity-45">
              {line.newNum ?? ""}
            </span>
            <span className="w-5 shrink-0 select-none text-center opacity-70">
              {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
            </span>
            <pre className="whitespace-pre pr-6">{line.text || " "}</pre>
          </div>
        ))}
      </div>
    </div>
  );
}
