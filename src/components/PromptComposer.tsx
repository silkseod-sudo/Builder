import { useEffect, useRef, useState } from "react";
import { ArrowUp, ImagePlus, Loader2, Mic, MicOff, Wand2, X } from "lucide-react";
import type { AttachedImage, Platform } from "../types";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface PromptComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (images: AttachedImage[]) => void;
  platform: Platform;
  onPlatformChange?: (p: Platform) => void;
  showPlatformSelector?: boolean;
  placeholder?: string;
  submitLabel?: string;
  isLoading?: boolean;
  compact?: boolean;
  onRefineError?: (message: string) => void;
}

export function PromptComposer({
  value,
  onChange,
  onSubmit,
  platform,
  onPlatformChange,
  showPlatformSelector = false,
  placeholder = "Describe the mobile app you want to build...",
  submitLabel = "Build",
  isLoading = false,
  compact = false,
  onRefineError,
}: PromptComposerProps) {
  const [images, setImages] = useState<AttachedImage[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, Math.max(0, 3 - images.length));
    files.forEach((file) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        const commaIndex = result.indexOf(",");
        if (commaIndex === -1) return;
        const base64 = result.slice(commaIndex + 1);
        setImages((prev) => [
          ...prev.slice(0, 2),
          {
            name: file.name,
            mimeType: file.type || "image/png",
            data: base64,
            previewUrl: result,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  const toggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const chunks: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const txt = event.results[i]?.[0]?.transcript;
        if (txt) chunks.push(txt);
      }
      const spoken = chunks.join(" ").trim();
      if (spoken) {
        onChange(value ? `${value.trim()} ${spoken}` : spoken);
      }
    };
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleRefine = async () => {
    if (!value.trim() || isRefining || isLoading) return;
    setIsRefining(true);
    try {
      const res = await fetch("/api/refine-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: value, platform }),
      });
      const data = (await res.json()) as { refined?: string; error?: string };
      if (!res.ok || !data.refined) {
        onRefineError?.(data.error || "Could not refine prompt.");
        return;
      }
      onChange(data.refined);
    } catch {
      onRefineError?.("Network error while refining prompt.");
    } finally {
      setIsRefining(false);
    }
  };

  const handleSubmit = () => {
    if ((!value.trim() && images.length === 0) || isLoading) return;
    const toSend = [...images];
    setImages([]);
    onSubmit(toSend);
  };

  return (
    <div
      className={`rounded-2xl border border-black/[0.1] bg-white shadow-sm transition-colors focus-within:border-[#3B82F6]/60 dark:border-white/[0.1] dark:bg-[#12151B] ${
        compact ? "p-3" : "p-4"
      }`}
    >
      {images.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {images.map((img, idx) => (
            <div
              key={`${img.name}-${idx}`}
              className="group relative h-14 w-14 overflow-hidden rounded-lg border border-black/10 dark:border-white/10"
            >
              <img
                src={img.previewUrl}
                alt={img.name}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Remove image"
                className="absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white transition-opacity"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSubmit();
          }
        }}
        rows={compact ? 2 : 3}
        placeholder={placeholder}
        className={`w-full resize-none bg-transparent text-[#111827] placeholder-[#6B7280] focus:outline-none dark:text-[#F3F4F6] dark:placeholder-[#6B7280] ${
          compact ? "text-sm leading-relaxed" : "text-[15px] leading-relaxed"
        }`}
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-3 dark:border-white/[0.06]">
        <div className="flex flex-wrap items-center gap-1.5">
          {showPlatformSelector && onPlatformChange && (
            <div className="mr-2 flex items-center rounded-lg bg-[#F1F3F5] p-0.5 dark:bg-[#1A1E26]">
              {(
                [
                  { id: "ios", label: "iOS" },
                  { id: "android", label: "Android" },
                  { id: "web", label: "Web" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPlatformChange(item.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    platform === item.id
                      ? "bg-white text-[#111827] shadow-sm dark:bg-[#2A303C] dark:text-white"
                      : "text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={images.length >= 3 || isLoading}
            title="Attach mockup or screenshot"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B5563] transition-colors hover:bg-black/[0.05] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#9CA3AF] dark:hover:bg-white/[0.07] dark:hover:text-white"
          >
            <ImagePlus className="h-4 w-4" />
          </button>

          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoice}
              title={isListening ? "Stop dictation" : "Dictate prompt"}
              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                isListening
                  ? "bg-[#DC2626]/15 text-[#DC2626]"
                  : "text-[#4B5563] hover:bg-black/[0.05] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:bg-white/[0.07] dark:hover:text-white"
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}

          {!compact && (
            <button
              type="button"
              onClick={handleRefine}
              disabled={!value.trim() || isRefining || isLoading}
              className="flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-[#4B5563] transition-colors hover:bg-black/[0.05] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#9CA3AF] dark:hover:bg-white/[0.07] dark:hover:text-white"
            >
              {isRefining ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              <span>Refine</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={(!value.trim() && images.length === 0) || isLoading}
          className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ArrowUp className="h-3.5 w-3.5" />
          )}
          <span>{isLoading ? "Building" : submitLabel}</span>
        </button>
      </div>
    </div>
  );
}
