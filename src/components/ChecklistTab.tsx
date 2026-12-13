"use client";

import { CopyButton, DownloadMarkdownButton } from "@/components/ActionButtons";
import { formatChecklistMarkdown, type ChecklistItemState } from "@/lib/brief";

interface ChecklistTabProps {
  items: readonly ChecklistItemState[];
  onToggleItem: (id: string) => void;
  onChangeItemText: (id: string, text: string) => void;
}

export function ChecklistTab({ items, onToggleItem, onChangeItemText }: ChecklistTabProps) {
  const checkedCount = items.filter((i) => i.checked).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Deliverables &amp; decisions checklist ({checkedCount}/{items.length} checked)
          </h3>
          <p className="text-xs text-slate-600">
            Edit any line inline or check off items as the client confirms them.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton
            label="Copy checklist"
            getText={() => formatChecklistMarkdown(items)}
            variant="primary"
          />
          <DownloadMarkdownButton
            filename="deliverables-checklist.md"
            getText={() => formatChecklistMarkdown(items)}
          />
        </div>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-600">
          No deliverables or open decisions extracted yet.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item, idx) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-3">
                <input
                  id={`check-${item.id}`}
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => onToggleItem(item.id)}
                  aria-label={`Mark checklist item ${idx + 1} complete`}
                  className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-400 text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                />
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => onChangeItemText(item.id, e.target.value)}
                  aria-label={`Checklist item ${idx + 1} text`}
                  className={`w-full rounded border border-transparent bg-transparent px-2 py-1 text-sm focus-visible:border-slate-300 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                    item.checked ? "text-slate-500 line-through" : "text-slate-900"
                  }`}
                />
              </div>

              <span
                className={`inline-flex w-fit shrink-0 items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                  item.status === "confirmed"
                    ? "border-emerald-300 bg-emerald-100 text-emerald-900"
                    : "border-rose-300 bg-rose-100 text-rose-950"
                }`}
              >
                {item.status === "confirmed" ? "Confirmed" : "To be confirmed"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
