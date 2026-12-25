import { useEffect, useRef, useState } from "react";
import { AlertCircle, FileCode2, History, Loader2 } from "lucide-react";
import type { AttachedImage, ChatMessage, Platform } from "../types";
import { formatRelativeTime } from "../utils/storage";
import { PromptComposer } from "./PromptComposer";

interface ChatPanelProps {
  messages: ChatMessage[];
  currentSnapshotId: string;
  platform: Platform;
  promptValue: string;
  onPromptChange: (val: string) => void;
  onSend: (images: AttachedImage[]) => void;
  isGenerating: boolean;
  onOpenFile: (path: string) => void;
  onRevertSnapshot: (snapshotId: string) => void;
}

export function ChatPanel({
  messages,
  currentSnapshotId,
  platform,
  promptValue,
  onPromptChange,
  onSend,
  isGenerating,
  onOpenFile,
  onRevertSnapshot,
}: ChatPanelProps) {
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, isGenerating]);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F8F9FB] dark:bg-[#0D1015]">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5">
        {messages.length === 0 && (
          <div className="py-12 text-center">
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Ready to iterate
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              Describe a new screen, color theme, interaction, or bug fix below.
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const isCurrentSnapshot = Boolean(msg.snapshotId && msg.snapshotId === currentSnapshotId);

          if (isUser) {
            return (
              <div key={msg.id} className="animate-vibra-in flex flex-col items-end">
                <div className="max-w-[90%] rounded-2xl bg-[#1F2937] px-4 py-3 text-sm leading-relaxed text-white dark:bg-[#1E2430]">
                  {msg.attachedImages && msg.attachedImages.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-2">
                      {msg.attachedImages.map((img, i) => (
                        <img
                          key={i}
                          src={img.previewUrl}
                          alt={img.name}
                          className="h-14 w-14 rounded-lg border border-white/15 object-cover"
                        />
                      ))}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
                <span className="mt-1 px-1 text-[11px] tabular-nums text-[#6B7280] dark:text-[#6B7280]">
                  {formatRelativeTime(msg.createdAt)}
                </span>
              </div>
            );
          }

          return (
            <div key={msg.id} className="animate-vibra-in space-y-2.5">
              <div className="flex items-center gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                <span className="font-semibold text-[#111827] dark:text-[#F3F4F6]">Vibra Code</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatRelativeTime(msg.createdAt)}</span>
              </div>

              {msg.error ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B] dark:bg-[#231012] dark:text-[#FCA5A5]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="leading-relaxed">{msg.content}</p>
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-black/[0.08] bg-white p-4 text-sm leading-relaxed text-[#1F2937] dark:border-white/[0.08] dark:bg-[#13171F] dark:text-[#E5E7EB]">
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {msg.changedFiles && msg.changedFiles.length > 0 && (
                    <div className="border-t border-black/[0.06] pt-3 dark:border-white/[0.06]">
                      <div className="mb-2 text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                        Updated files ({msg.changedFiles.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.changedFiles.map((filePath) => (
                          <button
                            key={filePath}
                            type="button"
                            onClick={() => onOpenFile(filePath)}
                            className="flex cursor-pointer items-center gap-1.5 rounded-md bg-[#F3F4F6] px-2 py-1 font-mono text-[11px] text-[#374151] transition-colors hover:bg-[#3B82F6]/15 hover:text-[#2563EB] dark:bg-[#1B212C] dark:text-[#CBD5E1] dark:hover:bg-[#3B82F6]/20 dark:hover:text-[#93C5FD]"
                          >
                            <FileCode2 className="h-3 w-3 opacity-70" />
                            <span>{filePath}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.snapshotId && !isCurrentSnapshot && (
                    <div className="border-t border-black/[0.06] pt-2.5 dark:border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => onRevertSnapshot(msg.snapshotId!)}
                        className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#4B5563] transition-colors hover:text-[#3B82F6] dark:text-[#9CA3AF] dark:hover:text-[#93C5FD]"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>Restore this version</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {isGenerating && (
          <div className="animate-vibra-in flex items-center gap-3 rounded-2xl border border-black/[0.08] bg-white px-4 py-3.5 dark:border-white/[0.08] dark:bg-[#13171F]">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#3B82F6]" />
            <div className="text-sm text-[#374151] dark:text-[#E5E7EB]">
              Generating app update
              <span className="ml-2 font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                {elapsedSec}s
              </span>
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      <div className="shrink-0 border-t border-black/[0.08] bg-white p-3 dark:border-white/[0.08] dark:bg-[#101318]">
        <PromptComposer
          value={promptValue}
          onChange={onPromptChange}
          onSubmit={onSend}
          platform={platform}
          placeholder="Ask for a change, new screen, or style update..."
          submitLabel="Send"
          isLoading={isGenerating}
          compact
        />
      </div>
    </div>
  );
}
