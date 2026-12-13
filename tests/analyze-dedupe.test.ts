import { describe, expect, it, vi } from "vitest";
import {
  analyze,
  analyzeRulesOnly,
  areMissingFindingsSimilar,
  MAX_AI_MISSING_ITEMS,
  mergeAndDedupeFindings,
} from "@/lib/analyze";
import { buildExtractionPrompt } from "@/lib/ai/extract";
import type { LLMProviderConfig } from "@/lib/ai/config";
import type { Finding } from "@/lib/schemas";

const TEST_PRIMARY: LLMProviderConfig = {
  role: "primary",
  apiKey: "sk-test-primary",
  baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  model: "gemini-2.5-flash",
  timeoutMs: 12_000,
  extraHeaders: {},
  extraBody: { reasoning_effort: "none" },
};

function makeFinding(overrides: Partial<Finding>): Finding {
  return {
    id: "f-1",
    label: "missing",
    category: "constraint",
    title: "Budget",
    quote: null,
    start: null,
    end: null,
    reason: "No budget stated.",
    source: "rule",
    priority: 1,
    ...overrides,
  };
}

describe("semantic missing-finding deduplication and cap", () => {
  it("recognizes synonym pairs and filler-stripped duplicates across rule and AI missing items", () => {
    const ruleBudget = makeFinding({ id: "rule-b", category: "constraint", title: "Budget" });
    const aiBudget = makeFinding({
      id: "ai-b",
      source: "ai",
      category: "constraint",
      title: "Project Budget Details",
    });
    const aiCost = makeFinding({
      id: "ai-cost",
      source: "ai",
      category: "constraint",
      title: "Expected Cost",
    });

    expect(areMissingFindingsSimilar(ruleBudget, aiBudget)).toBe(true);
    expect(areMissingFindingsSimilar(ruleBudget, aiCost)).toBe(true);

    const ruleDeadline = makeFinding({ id: "rule-d", category: "date", title: "Deadline" });
    const aiTimeline = makeFinding({
      id: "ai-t",
      source: "ai",
      category: "date",
      title: "Delivery Dates and Timeline",
    });
    expect(areMissingFindingsSimilar(ruleDeadline, aiTimeline)).toBe(true);

    const ruleRevisions = makeFinding({
      id: "rule-r",
      category: "decision",
      title: "Revision rounds",
    });
    const aiFeedback = makeFinding({
      id: "ai-f",
      source: "ai",
      category: "decision",
      title: "Feedback rounds",
    });
    expect(areMissingFindingsSimilar(ruleRevisions, aiFeedback)).toBe(true);
  });

  it("keeps rule-based missing items and drops AI synonym duplicates", () => {
    const ruleItems: Finding[] = [
      makeFinding({ id: "rule-budget", category: "constraint", title: "Budget", priority: 1 }),
      makeFinding({ id: "rule-deadline", category: "date", title: "Deadline", priority: 1 }),
    ];

    const aiItems: Finding[] = [
      makeFinding({
        id: "ai-budget",
        source: "ai",
        category: "constraint",
        title: "Project Budget",
        reason: "AI duplicate budget.",
        priority: 1,
      }),
      makeFinding({
        id: "ai-deadline",
        source: "ai",
        category: "date",
        title: "Delivery Deadlines",
        reason: "AI duplicate deadline.",
        priority: 1,
      }),
      makeFinding({
        id: "ai-unique",
        source: "ai",
        category: "feature",
        title: "Order confirmation emails",
        reason: "Clarify whether automated order emails are required.",
        priority: 2,
      }),
    ];

    const merged = mergeAndDedupeFindings(ruleItems, aiItems);
    const missing = merged.filter((f) => f.label === "missing");

    expect(missing.map((m) => m.id)).toEqual(["rule-budget", "rule-deadline", "ai-unique"]);
    expect(missing.every((m) => m.id !== "ai-budget" && m.id !== "ai-deadline")).toBe(true);
  });

  it("caps AI-added missing items to at most 3 ordered by priority and drops empty reasons", () => {
    const ruleItems: Finding[] = [
      makeFinding({ id: "rule-budget", category: "constraint", title: "Budget", priority: 1 }),
    ];

    const aiItems: Finding[] = [
      makeFinding({
        id: "ai-empty-reason",
        source: "ai",
        category: "decision",
        title: "Legal terms",
        reason: "   ",
        priority: 1,
      }),
      makeFinding({
        id: "ai-p3",
        source: "ai",
        category: "decision",
        title: "Analytics tracking",
        reason: "Specify GA4 or Plausible.",
        priority: 3,
      }),
      makeFinding({
        id: "ai-p1-a",
        source: "ai",
        category: "constraint",
        title: "Menu item count",
        reason: "Affects catalog layout.",
        priority: 1,
      }),
      makeFinding({
        id: "ai-p2",
        source: "ai",
        category: "responsibility",
        title: "Delivery radius zones",
        reason: "Needed for local delivery checkout.",
        priority: 2,
      }),
      makeFinding({
        id: "ai-p1-b",
        source: "ai",
        category: "feature",
        title: "Tax calculation rules",
        reason: "Needed for order totals.",
        priority: 1,
      }),
    ];

    const merged = mergeAndDedupeFindings(ruleItems, aiItems);
    const aiMissing = merged.filter((f) => f.label === "missing" && f.source === "ai");

    expect(aiMissing).toHaveLength(MAX_AI_MISSING_ITEMS);
    expect(aiMissing.map((m) => m.id)).toEqual(["ai-p1-a", "ai-p1-b", "ai-p2"]);
  });

  it("passes already-detected titles into buildExtractionPrompt", () => {
    const prompt = buildExtractionPrompt("Build a website.", ["Website", "Budget", "Deadline"]);
    expect(prompt).toContain("Already detected by rules");
    expect(prompt).toContain("Website, Budget, Deadline");
  });

  it("enforces hard overall deadline returning rules-only with fallbackReason='timeout'", async () => {
    const neverResolves = vi.fn<typeof fetch>(
      () =>
        new Promise(() => {
          // Intentionally never settles to trigger hard overall deadline.
        }),
    );

    const result = await analyze("Build a modern website quickly.", {
      providers: [TEST_PRIMARY],
      fetchFn: neverResolves,
      deadlineMs: 35,
    });

    expect(result.mode).toBe("rules-only");
    expect(result.provider).toBe("none");
    expect(result.fallbackReason).toBe("timeout");
    expect(result.findings.length).toBeGreaterThan(0);
  });

  it("analyzeRulesOnly returns instant rules-only result", () => {
    const res = analyzeRulesOnly("Build a modern website quickly.");
    expect(res.mode).toBe("rules-only");
    expect(res.provider).toBe("none");
    expect(res.findings.every((f) => f.source === "rule")).toBe(true);
  });
});
