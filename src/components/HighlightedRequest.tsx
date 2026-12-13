"use client";

import { useMemo } from "react";
import { buildHighlightSegments } from "@/lib/highlight";
import type { Finding } from "@/lib/schemas";

interface HighlightedRequestProps {
  text: string;
  findings: readonly Finding[];
  activeFindingId: string | null;
  pulsingFindingId: string | null;
  onSelectFinding: (findingId: string) => void;
}

export function HighlightedRequest({
  text,
  findings,
  activeFindingId,
  pulsingFindingId,
  onSelectFinding,
}: HighlightedRequestProps) {
  const segments = useMemo(() => buildHighlightSegments(text, findings), [text, findings]);

  return (
    <section
      aria-labelledby="highlighted-request-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <h2 id="highlighted-request-heading" className="text-base font-semibold text-slate-900">
          Original request
        </h2>
        <div className="flex items-center gap-3 text-xs font-medium text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-sm border border-emerald-600 bg-emerald-200"
            />
            Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-sm border border-amber-600 bg-amber-200"
            />
            Unclear
          </span>
        </div>
      </div>

      <p className="mb-3 text-xs text-slate-600">
        Select any highlighted phrase to jump to its finding card.
      </p>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-7 whitespace-pre-wrap break-words text-slate-900">
        {segments.map((segment) => {
          if (!segment.findingId || !segment.label) {
            return <span key={segment.key}>{segment.text}</span>;
          }

          const isActive = activeFindingId === segment.findingId;
          const isPulsing = pulsingFindingId === segment.findingId;
          const colorClasses =
            segment.label === "confirmed"
              ? "border-b-2 border-emerald-700 bg-emerald-100 text-emerald-950 hover:bg-emerald-200"
              : "border-b-2 border-amber-700 bg-amber-100 text-amber-950 hover:bg-amber-200";

          return (
            <button
              key={segment.key}
              id={`highlight-${segment.findingId}`}
              type="button"
              onClick={() => onSelectFinding(segment.findingId!)}
              aria-pressed={isActive}
              aria-label={`${segment.text} — ${segment.label === "confirmed" ? "Confirmed" : "Unclear"}${segment.title ? `: ${segment.title}` : ""}`}
              className={`inline cursor-pointer rounded px-1 py-0.5 text-left font-medium transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1 ${colorClasses} ${
                isActive ? "ring-2 ring-blue-700 ring-offset-1" : ""
              } ${isPulsing ? "animate-pulse" : ""}`}
            >
              {segment.text}
            </button>
          );
        })}
      </div>
    </section>
  );
}
