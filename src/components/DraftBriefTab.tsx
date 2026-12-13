"use client";

import { CopyButton, DownloadMarkdownButton } from "@/components/ActionButtons";

interface DraftBriefTabProps {
  briefText: string;
  onChangeBrief: (value: string) => void;
}

export function DraftBriefTab({ briefText, onChangeBrief }: DraftBriefTabProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <label htmlFor="draft-brief-editor" className="text-sm font-semibold text-slate-900">
            Editable draft brief
          </label>
          <p className="text-xs text-slate-600">
            Populated strictly from confirmed points; unresolved sections stay &ldquo;To be
            confirmed&rdquo;.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton label="Copy brief" getText={() => briefText} variant="primary" />
          <DownloadMarkdownButton filename="project-brief.md" getText={() => briefText} />
        </div>
      </div>

      <textarea
        id="draft-brief-editor"
        rows={16}
        value={briefText}
        onChange={(e) => onChangeBrief(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-3 font-mono text-xs leading-relaxed text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 sm:text-sm"
      />
    </div>
  );
}
