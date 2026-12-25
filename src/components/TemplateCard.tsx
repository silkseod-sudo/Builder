import type { StarterTemplate } from "../types";

interface TemplateCardProps {
  template: StarterTemplate;
  onSelect: (template: StarterTemplate) => void;
}

export function TemplateCard({ template, onSelect }: TemplateCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(template)}
      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-white text-left transition-all hover:border-[#3B82F6]/50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] dark:border-white/[0.08] dark:bg-[#12151B] dark:hover:border-[#3B82F6]/55"
    >
      <div className="relative flex h-60 w-full items-start justify-center overflow-hidden border-b border-black/[0.06] bg-[#EDEFF3] pt-5 dark:border-white/[0.06] dark:bg-[#0B0D10]">
        <div className="pointer-events-none relative h-[380px] w-[196px] overflow-hidden rounded-[28px] border-[5px] border-[#1A1D24] bg-[#0D1015] shadow-2xl transition-transform duration-300 group-hover:-translate-y-1">
          <div className="absolute left-1/2 top-1.5 z-10 h-3 w-12 -translate-x-1/2 rounded-full bg-black" />
          <iframe
            srcDoc={template.previewHtml}
            title={`${template.name} thumbnail`}
            tabIndex={-1}
            sandbox="allow-scripts"
            className="h-[740px] w-[372px] origin-top-left scale-[0.5] border-0"
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          <span>{template.category}</span>
          <span aria-hidden="true" className="mx-1.5">
            ·
          </span>
          <span>{template.platform === "ios" ? "iOS" : template.platform === "android" ? "Android" : "Web"}</span>
        </div>
        <h3 className="font-display mt-1.5 text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
          {template.name}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]">
          {template.description}
        </p>
      </div>
    </button>
  );
}
