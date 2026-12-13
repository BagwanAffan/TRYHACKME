"use client";

import { CopyButton, DownloadMarkdownButton } from "@/components/ActionButtons";
import {
  formatQuestionsAll,
  formatQuestionsEmail,
  formatQuestionsMarkdown,
  formatQuestionsWhatsApp,
  type ClientQuestion,
} from "@/lib/brief";

interface QuestionsTabProps {
  questions: readonly ClientQuestion[];
  onChangeQuestion: (id: string, value: string) => void;
  onMoveQuestion: (index: number, direction: "up" | "down") => void;
  onDeleteQuestion: (id: string) => void;
}

const PRIORITY_BADGE: Record<1 | 2 | 3, { label: string; classes: string }> = {
  1: {
    label: "P1 — Ask first",
    classes: "border-rose-300 bg-rose-100 text-rose-950",
  },
  2: {
    label: "P2 — Clarify",
    classes: "border-amber-300 bg-amber-100 text-amber-950",
  },
  3: {
    label: "P3 — Nice to confirm",
    classes: "border-slate-300 bg-slate-100 text-slate-800",
  },
};

export function QuestionsTab({
  questions,
  onChangeQuestion,
  onMoveQuestion,
  onDeleteQuestion,
}: QuestionsTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Prioritised client questions ({questions.length})
          </h3>
          <p className="text-xs text-slate-600">
            Edit wording inline, reorder priority, or remove questions before sending.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton
            label="Copy all"
            getText={() => formatQuestionsAll(questions)}
            variant="primary"
          />
          <CopyButton
            label="Copy as WhatsApp message"
            getText={() => formatQuestionsWhatsApp(questions)}
          />
          <CopyButton label="Copy as email" getText={() => formatQuestionsEmail(questions)} />
          <DownloadMarkdownButton
            filename="client-questions.md"
            getText={() => formatQuestionsMarkdown(questions)}
          />
        </div>
      </div>

      {questions.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-600">
          No open questions remain.
        </p>
      ) : (
        <ol className="space-y-3">
          {questions.map((item, index) => {
            const badge = PRIORITY_BADGE[item.priority];

            return (
              <li key={item.id} className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700">#{index + 1}</span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onMoveQuestion(index, "up")}
                      disabled={index === 0}
                      aria-label={`Move question ${index + 1} up`}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveQuestion(index, "down")}
                      disabled={index === questions.length - 1}
                      aria-label={`Move question ${index + 1} down`}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteQuestion(item.id)}
                      aria-label={`Delete question ${index + 1}`}
                      className="rounded border border-rose-300 bg-white px-2 py-1 text-xs font-medium text-rose-900 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={item.question}
                  onChange={(e) => onChangeQuestion(item.id, e.target.value)}
                  aria-label={`Edit question ${index + 1}`}
                  className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                />

                <p className="mt-1.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-800">Why it matters:</span>{" "}
                  {item.whyItMatters}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
