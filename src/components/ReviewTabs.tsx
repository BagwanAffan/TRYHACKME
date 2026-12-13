"use client";

import type { KeyboardEvent } from "react";
import type { ChecklistItemState, ClientQuestion } from "@/lib/brief";
import { ChecklistTab } from "@/components/ChecklistTab";
import { DraftBriefTab } from "@/components/DraftBriefTab";
import { QuestionsTab } from "@/components/QuestionsTab";

export type OutputTabId = "brief" | "checklist" | "questions";

const TABS: ReadonlyArray<{ id: OutputTabId; label: string }> = [
  { id: "brief", label: "Draft brief" },
  { id: "checklist", label: "Deliverables checklist" },
  { id: "questions", label: "Questions for client" },
];

interface ReviewTabsProps {
  activeTab: OutputTabId;
  onSelectTab: (tab: OutputTabId) => void;
  briefText: string;
  onChangeBrief: (value: string) => void;
  checklistItems: readonly ChecklistItemState[];
  onToggleChecklistItem: (id: string) => void;
  onChangeChecklistItemText: (id: string, text: string) => void;
  questions: readonly ClientQuestion[];
  onChangeQuestion: (id: string, value: string) => void;
  onMoveQuestion: (index: number, direction: "up" | "down") => void;
  onDeleteQuestion: (id: string) => void;
}

export function ReviewTabs({
  activeTab,
  onSelectTab,
  briefText,
  onChangeBrief,
  checklistItems,
  onToggleChecklistItem,
  onChangeChecklistItemText,
  questions,
  onChangeQuestion,
  onMoveQuestion,
  onDeleteQuestion,
}: ReviewTabsProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
      return;
    }
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (currentIndex + delta + TABS.length) % TABS.length;
    const nextTab = TABS[nextIndex];
    onSelectTab(nextTab.id);
    document.getElementById(`tab-${nextTab.id}`)?.focus();
  }

  return (
    <section
      aria-label="Generated outputs"
      className="rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <div
        role="tablist"
        aria-label="Brief outputs"
        className="flex flex-wrap gap-1 border-b border-slate-200 px-3 pt-3 sm:px-6"
      >
        {TABS.map((tab, index) => {
          const isSelected = activeTab === tab.id;
          const badgeCount =
            tab.id === "checklist"
              ? checklistItems.length
              : tab.id === "questions"
                ? questions.length
                : null;

          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelectTab(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={`inline-flex items-center gap-2 rounded-t-lg border-b-2 px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1 ${
                isSelected
                  ? "border-slate-900 bg-slate-50 text-slate-900"
                  : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
              {badgeCount !== null && (
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-800">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div
        id={`panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className="p-4 sm:p-6"
      >
        {activeTab === "brief" && (
          <DraftBriefTab briefText={briefText} onChangeBrief={onChangeBrief} />
        )}
        {activeTab === "checklist" && (
          <ChecklistTab
            items={checklistItems}
            onToggleItem={onToggleChecklistItem}
            onChangeItemText={onChangeChecklistItemText}
          />
        )}
        {activeTab === "questions" && (
          <QuestionsTab
            questions={questions}
            onChangeQuestion={onChangeQuestion}
            onMoveQuestion={onMoveQuestion}
            onDeleteQuestion={onDeleteQuestion}
          />
        )}
      </div>
    </section>
  );
}
