import { findChecklistQuestion } from "@/lib/rules/missing";
import { findVagueTermQuestion } from "@/lib/rules/vague-terms";
import type { Finding, FindingCategory, FindingPriority } from "@/lib/schemas";

export interface ChecklistItemState {
  id: string;
  text: string;
  status: "confirmed" | "tbc";
  checked: boolean;
}

export interface ClientQuestion {
  id: string;
  question: string;
  whyItMatters: string;
  priority: FindingPriority;
}

function formatConfirmedLines(
  findings: readonly Finding[],
  categories: readonly FindingCategory[],
): string {
  const confirmed = findings.filter(
    (f) => f.label === "confirmed" && categories.includes(f.category),
  );

  if (confirmed.length === 0) {
    return "- To be confirmed";
  }

  return confirmed
    .map((f) => (f.quote !== null ? `- ${f.title} ("${f.quote}")` : `- ${f.title}`))
    .join("\n");
}

function buildProjectSummary(findings: readonly Finding[]): string {
  const confirmed = findings.filter((f) => f.label === "confirmed");
  if (confirmed.length === 0) {
    return "To be confirmed";
  }

  const deliverables = confirmed
    .filter((f) => f.category === "deliverable")
    .map((f) => (f.quote !== null ? `${f.title} ("${f.quote}")` : f.title));
  const dates = confirmed
    .filter((f) => f.category === "date")
    .map((f) => (f.quote !== null ? `"${f.quote}"` : f.title));

  const parts: string[] = [];
  if (deliverables.length > 0) {
    parts.push(`Confirmed deliverables: ${deliverables.join(", ")}.`);
  } else {
    parts.push("Deliverables: To be confirmed.");
  }

  if (dates.length > 0) {
    parts.push(`Confirmed dates: ${dates.join(", ")}.`);
  } else {
    parts.push("Target dates: To be confirmed.");
  }

  parts.push('All other unconfirmed or missing details remain "To be confirmed".');
  return parts.join(" ");
}

function formatNeedsClarification(findings: readonly Finding[]): string {
  const unclear = findings.filter((f) => f.label === "unclear");
  if (unclear.length === 0) {
    return "- None";
  }

  return unclear
    .map((f) => {
      if (f.quote !== null) {
        return `- ${f.title} ("${f.quote}"): ${f.reason}`;
      }
      return `- ${f.title} (To be confirmed): ${f.reason}`;
    })
    .join("\n");
}

function formatMissingItems(findings: readonly Finding[]): string {
  const missing = findings.filter((f) => f.label === "missing");
  if (missing.length === 0) {
    return "- None";
  }

  return missing.map((f) => `- ${f.title}: To be confirmed — ${f.reason}`).join("\n");
}

/**
 * Generates a strict, template-based Markdown brief.
 * Only "confirmed" findings populate factual sections; unresolved sections say "To be confirmed".
 */
export function buildBrief(findings: readonly Finding[]): string {
  const summary = buildProjectSummary(findings);
  const deliverables = formatConfirmedLines(findings, ["deliverable"]);
  const features = formatConfirmedLines(findings, ["feature"]);
  const constraints = formatConfirmedLines(findings, ["constraint", "style", "decision"]);
  const dates = formatConfirmedLines(findings, ["date"]);
  const responsibilities = formatConfirmedLines(findings, ["responsibility"]);
  const needsClarification = formatNeedsClarification(findings);
  const missingItems = formatMissingItems(findings);

  return [
    "# Project Brief",
    "",
    "## Project summary",
    summary,
    "",
    "## Deliverables",
    deliverables,
    "",
    "## Features",
    features,
    "",
    "## Constraints",
    constraints,
    "",
    "## Dates",
    dates,
    "",
    "## Responsibilities",
    responsibilities,
    "",
    "## Open items",
    "",
    "### Needs clarification",
    needsClarification,
    "",
    "### Missing (To be confirmed)",
    missingItems,
  ].join("\n");
}

export function buildChecklist(findings: readonly Finding[]): ChecklistItemState[] {
  const confirmedItems: ChecklistItemState[] = findings
    .filter(
      (f) => f.label === "confirmed" && (f.category === "deliverable" || f.category === "feature"),
    )
    .map((f) => ({
      id: `chk-${f.id}`,
      text: f.quote !== null ? `${f.title} ("${f.quote}")` : f.title,
      status: "confirmed",
      checked: false,
    }));

  const missingItems: ChecklistItemState[] = findings
    .filter((f) => f.label === "missing")
    .map((f) => ({
      id: `chk-${f.id}`,
      text: `${f.title}: To be confirmed`,
      status: "tbc",
      checked: false,
    }));

  return [...confirmedItems, ...missingItems];
}

export function formatChecklistMarkdown(items: readonly ChecklistItemState[]): string {
  if (items.length === 0) {
    return "# Deliverables Checklist\n\n- [ ] To be confirmed";
  }

  const lines = items.map((item) => `- [${item.checked ? "x" : " "}] ${item.text}`);
  return `# Deliverables Checklist\n\n${lines.join("\n")}`;
}

function buildQuestionText(finding: Finding): string {
  if (finding.label === "unclear") {
    if (finding.quote !== null) {
      const lookup = findVagueTermQuestion(finding.quote);
      if (lookup) return lookup;

      if (finding.category === "date") {
        return `What exact calendar date should we target instead of "${finding.quote}"?`;
      }
      return `Could you clarify what you mean by "${finding.quote}" for ${finding.title.toLowerCase()}?`;
    }

    return `Could you clarify the exact details for ${finding.title.toLowerCase()}?`;
  }

  const checklistQuestion = findChecklistQuestion(finding.id);
  if (checklistQuestion) {
    return checklistQuestion;
  }

  return `Could you confirm your expectations for ${finding.title.toLowerCase()}?`;
}

export function buildQuestions(findings: readonly Finding[]): ClientQuestion[] {
  const actionable = findings
    .filter((f) => f.label === "unclear" || f.label === "missing")
    .sort((a, b) => a.priority - b.priority);

  return actionable.map((finding) => ({
    id: `q-${finding.id}`,
    question: buildQuestionText(finding),
    whyItMatters: finding.reason,
    priority: finding.priority,
  }));
}

export function formatQuestionsAll(questions: readonly ClientQuestion[]): string {
  if (questions.length === 0) {
    return "No open questions.";
  }

  return questions
    .map((q, index) => `${index + 1}. ${q.question}\n   Why it matters: ${q.whyItMatters}`)
    .join("\n\n");
}

export function formatQuestionsWhatsApp(questions: readonly ClientQuestion[]): string {
  if (questions.length === 0) {
    return "Hi! Everything looks clear—ready to get started whenever you are.";
  }

  const numbered = questions.map((q, index) => `${index + 1}. ${q.question}`).join("\n");
  return `Hi! Thanks for sharing the project details. Before we start, could you confirm a few quick points?\n\n${numbered}\n\nThank you!`;
}

export function formatQuestionsEmail(questions: readonly ClientQuestion[]): string {
  if (questions.length === 0) {
    return "Subject: Quick follow-up on your project brief\n\nHi,\n\nThanks for sharing the project details—everything looks clear on our side.\n\nBest regards,";
  }

  const numbered = questions.map((q, index) => `${index + 1}. ${q.question}`).join("\n");
  return [
    "Subject: Quick questions before we finalize your project brief",
    "",
    "Hi,",
    "",
    "Thank you for sending over the details. To make sure we estimate and plan accurately, could you help clarify these points?",
    "",
    numbered,
    "",
    "Once confirmed, we can lock in the scope and timeline.",
    "",
    "Best regards,",
  ].join("\n");
}

export function formatQuestionsMarkdown(questions: readonly ClientQuestion[]): string {
  if (questions.length === 0) {
    return "# Questions for Client\n\nNo open questions.";
  }

  const body = questions
    .map((q, index) => `${index + 1}. **${q.question}**\n   - *Why it matters:* ${q.whyItMatters}`)
    .join("\n\n");

  return `# Questions for Client\n\n${body}`;
}
