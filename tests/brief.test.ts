import { describe, expect, it } from "vitest";
import {
  buildBrief,
  buildChecklist,
  buildQuestions,
  formatChecklistMarkdown,
  formatQuestionsAll,
  formatQuestionsEmail,
  formatQuestionsWhatsApp,
} from "@/lib/brief";
import { extractRuleFindings } from "@/lib/rules/extract";
import { UNVERIFIED_QUOTE_REASON, type Finding } from "@/lib/schemas";

function getSectionBody(markdown: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`## ${escaped}\\n([\\s\\S]*?)(?=\\n## |$)`).exec(markdown);
  return match ? match[1].trim() : "";
}

describe("buildBrief", () => {
  it("contains all required sections and sets every empty section to 'To be confirmed'", () => {
    const brief = buildBrief([]);

    for (const section of [
      "Project summary",
      "Deliverables",
      "Features",
      "Constraints",
      "Dates",
      "Responsibilities",
      "Open items",
    ]) {
      expect(brief).toContain(`## ${section}`);
    }
    expect(brief).toContain("### Needs clarification");

    expect(getSectionBody(brief, "Project summary")).toBe("To be confirmed");
    expect(getSectionBody(brief, "Deliverables")).toBe("- To be confirmed");
    expect(getSectionBody(brief, "Features")).toBe("- To be confirmed");
    expect(getSectionBody(brief, "Constraints")).toBe("- To be confirmed");
    expect(getSectionBody(brief, "Dates")).toBe("- To be confirmed");
    expect(getSectionBody(brief, "Responsibilities")).toBe("- To be confirmed");
  });

  it("never presents unclear or missing items as confirmed facts in golden case", () => {
    const findings = extractRuleFindings("Build a modern website quickly");
    const brief = buildBrief(findings);

    expect(getSectionBody(brief, "Deliverables")).toContain('Website ("website")');
    expect(getSectionBody(brief, "Features")).toBe("- To be confirmed");
    expect(getSectionBody(brief, "Constraints")).toBe("- To be confirmed");
    expect(getSectionBody(brief, "Dates")).toBe("- To be confirmed");
    expect(getSectionBody(brief, "Responsibilities")).toBe("- To be confirmed");

    // Unclear terms must NOT appear in confirmed factual sections
    for (const factualSection of [
      "Project summary",
      "Deliverables",
      "Features",
      "Constraints",
      "Dates",
      "Responsibilities",
    ]) {
      const body = getSectionBody(brief, factualSection).toLowerCase();
      expect(body).not.toContain("modern");
      expect(body).not.toContain("quickly");
    }

    // Unclear terms appear under Needs clarification with the client's quote
    const openItems = getSectionBody(brief, "Open items");
    expect(openItems).toContain("### Needs clarification");
    expect(openItems).toContain('("modern")');
    expect(openItems).toContain('("quickly")');
    expect(openItems).toContain("To be confirmed");
  });

  it("keeps unverified AI findings (downgraded to unclear) out of factual sections", () => {
    const findings: Finding[] = [
      {
        id: "ai-hallucinated-budget",
        label: "unclear",
        category: "constraint",
        title: "Budget $9,000",
        quote: null,
        start: null,
        end: null,
        reason: UNVERIFIED_QUOTE_REASON,
        source: "ai",
        priority: 1,
      },
      {
        id: "rule-date-unclear",
        label: "unclear",
        category: "date",
        title: "Relative deadline (before Diwali)",
        quote: "before Diwali",
        start: 10,
        end: 23,
        reason: "No calendar date.",
        source: "rule",
        priority: 1,
      },
    ];

    const brief = buildBrief(findings);
    expect(getSectionBody(brief, "Project summary")).toBe("To be confirmed");
    expect(getSectionBody(brief, "Constraints")).toBe("- To be confirmed");
    expect(getSectionBody(brief, "Dates")).toBe("- To be confirmed");

    const openItems = getSectionBody(brief, "Open items");
    expect(openItems).toContain("Budget $9,000 (To be confirmed)");
    expect(openItems).toContain('("before Diwali")');
  });

  it("populates all confirmed sections when explicit confirmed findings exist", () => {
    const findings = extractRuleFindings(
      "Build a 5-page website with login and payments by 15 Jan. We will provide copy.",
    );
    const brief = buildBrief(findings);

    expect(getSectionBody(brief, "Deliverables")).toContain('5-page ("5-page")');
    expect(getSectionBody(brief, "Deliverables")).toContain('Website ("website")');
    expect(getSectionBody(brief, "Features")).toContain('Login ("login")');
    expect(getSectionBody(brief, "Features")).toContain('Payments ("payments")');
    expect(getSectionBody(brief, "Dates")).toContain('"by 15 Jan"');
    expect(getSectionBody(brief, "Responsibilities")).toContain('"We will provide copy"');
    expect(getSectionBody(brief, "Constraints")).toBe("- To be confirmed");
  });
});

describe("buildChecklist", () => {
  it("creates items from confirmed deliverables/features plus 'To be confirmed' for missing items", () => {
    const findings = extractRuleFindings("Build a modern website with login quickly");
    const items = buildChecklist(findings);

    expect(items.some((i) => i.status === "confirmed" && i.text.includes("Website"))).toBe(true);
    expect(items.some((i) => i.status === "confirmed" && i.text.includes("Login"))).toBe(true);
    expect(items.some((i) => i.status === "tbc" && i.text.endsWith("To be confirmed"))).toBe(true);
    expect(items.every((i) => i.checked === false)).toBe(true);

    const md = formatChecklistMarkdown(items);
    expect(md).toContain("- [ ] Website");
    expect(md).toContain("To be confirmed");
  });
});

describe("buildQuestions and formatters", () => {
  it("ranks unclear and missing findings by priority and includes whyItMatters", () => {
    const findings = extractRuleFindings("Build a modern website quickly");
    const questions = buildQuestions(findings);

    expect(questions.length).toBeGreaterThan(0);
    for (let i = 1; i < questions.length; i += 1) {
      expect(questions[i].priority).toBeGreaterThanOrEqual(questions[i - 1].priority);
    }
    for (const q of questions) {
      expect(q.question.length).toBeGreaterThan(5);
      expect(q.whyItMatters.length).toBeGreaterThan(5);
    }

    const allText = formatQuestionsAll(questions);
    expect(allText).toContain("Why it matters:");

    const whatsapp = formatQuestionsWhatsApp(questions);
    expect(whatsapp).toContain("1. ");
    expect(whatsapp).toContain("Thank you!");

    const email = formatQuestionsEmail(questions);
    expect(email).toContain("Subject:");
    expect(email).toContain("1. ");
    expect(email).toContain("Best regards,");
  });
});
