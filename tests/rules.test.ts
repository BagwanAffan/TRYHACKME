import { describe, expect, it } from "vitest";
import { FindingSchema, type Finding } from "@/lib/schemas";
import { extractRuleFindings } from "@/lib/rules/extract";
import { VAGUE_TERMS } from "@/lib/rules/vague-terms";

function assertAllFindingsValid(text: string, findings: Finding[]) {
  const ids = new Set<string>();
  for (const finding of findings) {
    expect(FindingSchema.safeParse(finding).success).toBe(true);
    expect(finding.source).toBe("rule");
    expect(ids.has(finding.id)).toBe(false);
    ids.add(finding.id);

    if (finding.label === "missing") {
      expect(finding.quote).toBeNull();
      expect(finding.start).toBeNull();
      expect(finding.end).toBeNull();
    } else {
      expect(finding.quote).not.toBeNull();
      expect(finding.start).not.toBeNull();
      expect(finding.end).not.toBeNull();
      expect(finding.quote).toBe(text.slice(finding.start!, finding.end!));
    }
  }
}

describe("vague-terms.json dataset", () => {
  it("contains at least 80 unique vague terms with why and question", () => {
    expect(VAGUE_TERMS.length).toBeGreaterThanOrEqual(80);
    const seen = new Set(VAGUE_TERMS.map((t) => t.term.toLowerCase()));
    expect(seen.size).toBe(VAGUE_TERMS.length);
  });

  it("includes key prompt examples like modern, ASAP, SEO-friendly, and like Amazon", () => {
    const terms = new Set(VAGUE_TERMS.map((t) => t.term.toLowerCase()));
    for (const expected of [
      "modern",
      "simple",
      "clean",
      "user-friendly",
      "professional",
      "asap",
      "quickly",
      "soon",
      "scalable",
      "secure",
      "fast",
      "beautiful",
      "minimal",
      "seo-friendly",
      "responsive",
      "like amazon",
    ]) {
      expect(terms.has(expected)).toBe(true);
    }
  });
});

describe("extractRuleFindings — golden case and core behaviors", () => {
  it("handles the golden case 'Build a modern website quickly'", () => {
    const text = "Build a modern website quickly";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const modern = findings.find((f) => f.quote === "modern");
    const quickly = findings.find((f) => f.quote === "quickly");
    const website = findings.find((f) => f.quote === "website");

    expect(modern?.label).toBe("unclear");
    expect(quickly?.label).toBe("unclear");
    expect(quickly?.category).toBe("date");
    expect(website?.label).toBe("confirmed");
    expect(website?.category).toBe("deliverable");

    const missingTitles = findings
      .filter((f) => f.label === "missing")
      .map((f) => f.title.toLowerCase());
    expect(missingTitles.some((t) => t.includes("pages"))).toBe(true);
    expect(missingTitles.some((t) => t.includes("features"))).toBe(true);
    expect(missingTitles.some((t) => t.includes("content"))).toBe(true);
  });

  it("detects multiple vague style and UX terms with exact offsets", () => {
    const text = "We want a clean, minimal, user-friendly and responsive site.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    for (const term of ["clean", "minimal", "user-friendly", "responsive"]) {
      const hit = findings.find((f) => f.quote === term);
      expect(hit?.label).toBe("unclear");
    }
  });

  it("detects multi-word vague phrases like 'easy to use' and 'like Amazon'", () => {
    const text = "Make an easy to use store like Amazon.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.label === "unclear" && f.quote === "easy to use")).toBe(true);
    expect(findings.some((f) => f.label === "unclear" && f.quote === "like Amazon")).toBe(true);
  });

  it("detects hyphenated vague terms like SEO-friendly and mobile-friendly", () => {
    const text = "Need an SEO-friendly and mobile-friendly website.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.label === "unclear" && f.quote === "SEO-friendly")).toBe(true);
    expect(findings.some((f) => f.label === "unclear" && f.quote === "mobile-friendly")).toBe(true);
  });

  it("marks real calendar dates like 'by 15 Jan' as confirmed date", () => {
    const text = "Deliver the landing page by 15 Jan.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const date = findings.find((f) => f.category === "date" && f.label === "confirmed");
    expect(date?.quote).toBe("by 15 Jan");
  });

  it("marks ISO and month-first dates as confirmed date", () => {
    const text = "Launch on January 20, 2027 with freeze on 2027-01-10.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const confirmedDates = findings.filter((f) => f.category === "date" && f.label === "confirmed");
    expect(confirmedDates.length).toBeGreaterThanOrEqual(2);
  });

  it("marks 'next week' as unclear date", () => {
    const text = "Can we launch the website next week?";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const date = findings.find((f) => f.category === "date");
    expect(date?.label).toBe("unclear");
    expect(date?.quote).toBe("next week");
  });

  it("marks 'in 2 days' as unclear date", () => {
    const text = "Need the logo in 2 days.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const date = findings.find((f) => f.category === "date");
    expect(date?.label).toBe("unclear");
    expect(date?.quote).toBe("in 2 days");
  });

  it("marks 'before Diwali' as unclear date", () => {
    const text = "Finish the online store before Diwali.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const date = findings.find((f) => f.category === "date");
    expect(date?.label).toBe("unclear");
    expect(date?.quote).toBe("before Diwali");
  });

  it("marks 'ASAP' and 'soon' as unclear dates", () => {
    const text = "We need a report ASAP, ideally soon.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const asap = findings.find((f) => f.quote === "ASAP");
    const soon = findings.find((f) => f.quote === "soon");
    expect(asap?.label).toBe("unclear");
    expect(asap?.category).toBe("date");
    expect(soon?.label).toBe("unclear");
    expect(soon?.category).toBe("date");
  });

  it("detects numbers tied to deliverables like '5 pages'", () => {
    const text = "Build a website with 5 pages.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const pages = findings.find((f) => f.quote === "5 pages");
    expect(pages?.label).toBe("confirmed");
    expect(pages?.category).toBe("deliverable");
    expect(findings.some((f) => f.label === "missing" && f.id === "missing-website-pages")).toBe(
      false,
    );
  });

  it("detects '3 screens' and '2 logos' as confirmed deliverables", () => {
    const text = "Design 3 screens and 2 logos.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.label === "confirmed" && f.quote === "3 screens")).toBe(true);
    expect(findings.some((f) => f.label === "confirmed" && f.quote === "2 logos")).toBe(true);
  });

  it("detects hyphenated quantified deliverables like '5-page website'", () => {
    const text = "Need a 5-page website.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.label === "confirmed" && f.quote === "5-page")).toBe(true);
    expect(findings.some((f) => f.label === "confirmed" && f.quote === "website")).toBe(true);
  });

  it("detects quantified deliverables with one modifier word like '3 blog posts' and '5 landing pages'", () => {
    const text = "Create 3 blog posts and 5 landing pages.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.label === "confirmed" && f.quote === "3 blog posts")).toBe(true);
    expect(findings.some((f) => f.label === "confirmed" && f.quote === "5 landing pages")).toBe(
      true,
    );
  });

  it("detects explicit deliverable nouns as confirmed", () => {
    const text = "Deliver a landing page, dashboard, report, video, and mobile app.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    for (const noun of ["landing page", "dashboard", "report", "video", "mobile app"]) {
      const hit = findings.find((f) => f.quote === noun);
      expect(hit?.label).toBe("confirmed");
      expect(hit?.category).toBe("deliverable");
    }
  });

  it("does not match partial words like 'apple' as deliverable 'app'", () => {
    const text = "Write a report about apple farming.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.quote === "app")).toBe(false);
    expect(findings.some((f) => f.quote === "report" && f.label === "confirmed")).toBe(true);
  });

  it("extracts feature phrases after 'with' and 'including'", () => {
    const text = "Build a website with online ordering and contact form, including payments.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    for (const feature of ["online ordering", "contact form", "payments"]) {
      const hit = findings.find((f) => f.quote === feature);
      expect(hit?.label).toBe("confirmed");
      expect(hit?.category).toBe("feature");
    }
  });

  it("extracts feature phrases after 'needs' and 'should include'", () => {
    const text = "The web app needs login. It should include analytics and dark mode.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    for (const feature of ["login", "analytics", "dark mode"]) {
      const hit = findings.find((f) => f.quote === feature);
      expect(hit?.label).toBe("confirmed");
      expect(hit?.category).toBe("feature");
    }
  });

  it("does not misclassify vague adjectives after 'with' as confirmed features", () => {
    const text = "Build a website with modern, fast, etc.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.label === "confirmed" && f.category === "feature")).toBe(false);
    expect(findings.some((f) => f.label === "unclear" && f.quote === "modern")).toBe(true);
  });

  it("extracts responsibility statements like 'we will provide', 'our logo is ready', and 'you handle hosting'", () => {
    const text =
      "Build a website. We will provide copy, our logo is ready, and you handle hosting.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const responsibilities = findings.filter(
      (f) => f.label === "confirmed" && f.category === "responsibility",
    );
    expect(responsibilities.length).toBeGreaterThanOrEqual(3);
    expect(responsibilities.some((r) => r.quote?.includes("We will provide copy"))).toBe(true);
    expect(responsibilities.some((r) => r.quote?.includes("our logo is ready"))).toBe(true);
    expect(responsibilities.some((r) => r.quote?.includes("you handle hosting"))).toBe(true);
  });
});

describe("extractRuleFindings — edge cases", () => {
  it("returns an empty array for empty text", () => {
    expect(extractRuleFindings("")).toEqual([]);
  });

  it("returns an empty array for whitespace-only text", () => {
    expect(extractRuleFindings("   \n\t  ")).toEqual([]);
  });

  it("handles mixed case for vague terms, dates, and deliverables", () => {
    const text = "Need a MODERN WEBSITE with LOGIN asap BY 15 jan.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.quote === "MODERN" && f.label === "unclear")).toBe(true);
    expect(findings.some((f) => f.quote === "WEBSITE" && f.label === "confirmed")).toBe(true);
    expect(findings.some((f) => f.quote === "LOGIN" && f.label === "confirmed")).toBe(true);
    expect(findings.some((f) => f.quote === "asap" && f.label === "unclear")).toBe(true);
    expect(findings.some((f) => f.quote === "BY 15 jan" && f.label === "confirmed")).toBe(true);
  });

  it("deduplicates repeated words without losing exact offsets or colliding IDs", () => {
    const text = "modern modern website website fast fast";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.filter((f) => f.quote?.toLowerCase() === "modern")).toHaveLength(1);
    expect(findings.filter((f) => f.quote?.toLowerCase() === "website")).toHaveLength(1);
    expect(findings.filter((f) => f.quote?.toLowerCase() === "fast")).toHaveLength(1);
  });

  it("handles repeated words in different positions and matches first occurrence offset", () => {
    const text = "First sentence. Build a clean website and keep it clean.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const clean = findings.find((f) => f.quote === "clean");
    expect(clean?.start).toBe(text.indexOf("clean"));
    expect(clean?.end).toBe(text.indexOf("clean") + "clean".length);
  });

  it("handles very long text cleanly with exact offsets", () => {
    const filler = "We operate a local bakery serving fresh bread every morning. ".repeat(150);
    const text = `${filler}Build a 5-page website with online ordering by 2026-06-01.`;
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    expect(findings.some((f) => f.quote === "5-page")).toBe(true);
    expect(findings.some((f) => f.quote === "website")).toBe(true);
    expect(findings.some((f) => f.quote === "online ordering")).toBe(true);
    expect(findings.some((f) => f.quote === "by 2026-06-01")).toBe(true);
  });

  it("strips trailing emojis and punctuation from feature chunks while keeping exact offsets", () => {
    const text = "🚀🔥 Need a modern website with online ordering 😊!";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const feature = findings.find((f) => f.category === "feature" && f.label === "confirmed");
    expect(feature?.quote).toBe("online ordering");
    expect(text.slice(feature!.start!, feature!.end!)).toBe("online ordering");
  });

  it("preserves exact offsets when preceded by emojis or punctuation", () => {
    const text = "🚀 Hey! Need a modern website with contact form by 15 Jan.";
    const findings = extractRuleFindings(text);
    assertAllFindingsValid(text, findings);

    const modern = findings.find((f) => f.quote === "modern");
    expect(modern?.start).toBe(text.indexOf("modern"));
    expect(text.slice(modern!.start!, modern!.end!)).toBe("modern");
  });
});
