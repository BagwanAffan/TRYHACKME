"use client";

import type { Finding, FindingLabel } from "@/lib/schemas";

interface FindingsPanelProps {
  findings: readonly Finding[];
  activeFindingId: string | null;
  pulsingFindingId: string | null;
  onSelectFinding: (findingId: string) => void;
}

const GROUP_CONFIG: ReadonlyArray<{
  label: FindingLabel;
  heading: string;
  emptyText: string;
  badgeText: string;
  badgeClasses: string;
}> = [
  {
    label: "confirmed",
    heading: "Confirmed",
    emptyText: "No confirmed points were explicitly stated.",
    badgeText: "Confirmed",
    badgeClasses: "border-emerald-300 bg-emerald-100 text-emerald-900",
  },
  {
    label: "unclear",
    heading: "Unclear",
    emptyText: "No unclear or vague terms detected.",
    badgeText: "Unclear",
    badgeClasses: "border-amber-300 bg-amber-100 text-amber-950",
  },
  {
    label: "missing",
    heading: "Missing",
    emptyText: "No missing checklist decisions detected.",
    badgeText: "Missing",
    badgeClasses: "border-rose-300 bg-rose-100 text-rose-950",
  },
];

export function FindingsPanel({
  findings,
  activeFindingId,
  pulsingFindingId,
  onSelectFinding,
}: FindingsPanelProps) {
  return (
    <section
      aria-labelledby="findings-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-4 border-b border-slate-200 pb-3">
        <h2 id="findings-heading" className="text-base font-semibold text-slate-900">
          Review findings ({findings.length})
        </h2>
        <p className="mt-0.5 text-xs text-slate-600">
          Confirmed and unclear cards link directly to the highlighted text on the left.
        </p>
      </div>

      <div className="space-y-6">
        {GROUP_CONFIG.map((group) => {
          const items = findings.filter((f) => f.label === group.label);

          return (
            <div key={group.label} className="space-y-2.5">
              <h3 className="flex items-center justify-between text-sm font-semibold text-slate-900">
                <span>{group.heading}</span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                  {items.length}
                </span>
              </h3>

              {items.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                  {group.emptyText}
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {items.map((finding) => {
                    const hasHighlight =
                      finding.label !== "missing" &&
                      finding.start !== null &&
                      finding.end !== null &&
                      finding.quote !== null;
                    const isActive = activeFindingId === finding.id;
                    const isPulsing = pulsingFindingId === finding.id;

                    const cardClasses = `w-full rounded-lg border p-3.5 text-left transition-colors ${
                      isActive
                        ? "border-blue-700 bg-blue-50/40 ring-2 ring-blue-700"
                        : "border-slate-200 bg-white"
                    } ${isPulsing ? "animate-pulse" : ""}`;

                    const content = (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${group.badgeClasses}`}
                            >
                              {group.badgeText}
                            </span>
                            <span className="text-sm font-semibold text-slate-900">
                              {finding.title}
                            </span>
                          </div>
                          <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-800">
                            {finding.source === "ai" ? "AI" : "rule"}
                          </span>
                        </div>

                        <p className="mt-2 text-sm text-slate-800">
                          {finding.label === "missing" ? (
                            <span className="italic text-slate-700">
                              Not mentioned in the request
                            </span>
                          ) : finding.quote !== null ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-900">
                              &ldquo;{finding.quote}&rdquo;
                            </span>
                          ) : (
                            <span className="italic text-slate-700">
                              Not quoted verbatim in the request
                            </span>
                          )}
                        </p>

                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                          {finding.reason}
                        </p>
                      </>
                    );

                    return (
                      <li key={finding.id} id={`finding-${finding.id}`}>
                        {hasHighlight ? (
                          <button
                            type="button"
                            onClick={() => onSelectFinding(finding.id)}
                            aria-pressed={isActive}
                            className={`${cardClasses} cursor-pointer hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2`}
                          >
                            {content}
                          </button>
                        ) : (
                          <article className={cardClasses}>{content}</article>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
