import { describe, expect, it } from "vitest";
import { FindingSchema } from "@/lib/schemas";
import { extractRuleFindings } from "@/lib/rules/extract";
import { CHECKLIST_PACKS, detectProjectType, findMissing } from "@/lib/rules/missing";

describe("checklist packs", () => {
  it("loads valid website, mobile-app, design, content, and general packs", () => {
    expect(CHECKLIST_PACKS.website.length).toBeGreaterThanOrEqual(8);
    expect(CHECKLIST_PACKS["mobile-app"].length).toBeGreaterThanOrEqual(8);
    expect(CHECKLIST_PACKS.design.length).toBeGreaterThanOrEqual(7);
    expect(CHECKLIST_PACKS.content.length).toBeGreaterThanOrEqual(7);
    expect(CHECKLIST_PACKS.general.length).toBeGreaterThanOrEqual(6);
  });

  it("ensures every pack item has unique id, priority 1-3, reason, and plain-English question", () => {
    for (const pack of Object.values(CHECKLIST_PACKS)) {
      const ids = new Set<string>();
      for (const item of pack) {
        expect(ids.has(item.id)).toBe(false);
        ids.add(item.id);
        expect([1, 2, 3]).toContain(item.priority);
        expect(item.question.endsWith("?")).toBe(true);
        expect(item.reason.length).toBeGreaterThan(5);
      }
    }
  });
});

describe("detectProjectType", () => {
  it("detects website when clearly web-related", () => {
    expect(detectProjectType("Build a modern website quickly")).toBe("website");
    expect(detectProjectType("We need a SaaS landing page with Stripe checkout")).toBe("website");
  });

  it("detects mobile-app for iOS/Android requests", () => {
    expect(detectProjectType("Build an iOS and Android mobile app with 5 screens")).toBe(
      "mobile-app",
    );
  });

  it("detects design for logo/poster/UI requests", () => {
    expect(detectProjectType("Design a logo, poster, and brand guidelines in Figma")).toBe(
      "design",
    );
  });

  it("detects content for writing/video requests", () => {
    expect(detectProjectType("Write 4 blog posts and edit a promo video")).toBe("content");
  });

  it("falls back to general when request is not clearly domain-specific", () => {
    expect(detectProjectType("Help us organize our internal quarterly operations")).toBe("general");
    expect(detectProjectType("")).toBe("general");
  });
});

describe("findMissing", () => {
  it("flags pages, features, content owner, budget, and definition of done for 'Build a modern website quickly'", () => {
    const text = "Build a modern website quickly";
    const findings = extractRuleFindings(text);
    const missing = findings.filter((f) => f.label === "missing");

    for (const item of missing) {
      expect(FindingSchema.safeParse(item).success).toBe(true);
      expect(item.quote).toBeNull();
      expect(item.start).toBeNull();
      expect(item.end).toBeNull();
    }

    const ids = new Set(missing.map((m) => m.id));
    expect(ids.has("missing-website-pages")).toBe(true);
    expect(ids.has("missing-website-features")).toBe(true);
    expect(ids.has("missing-website-content-owner")).toBe(true);
    expect(ids.has("missing-website-budget")).toBe(true);
    expect(ids.has("missing-website-definition-of-done")).toBe(true);
  });

  it("flags pages, content owner, payments, budget, and definition of done for the bakery example", () => {
    const text =
      "We need a modern, simple website for our bakery with online ordering. ASAP please. Our logo is ready.";
    const findings = extractRuleFindings(text);
    const missing = findings.filter((f) => f.label === "missing");

    for (const item of missing) {
      expect(FindingSchema.safeParse(item).success).toBe(true);
      expect(item.quote).toBeNull();
    }

    const ids = new Set(missing.map((m) => m.id));
    expect(ids.has("missing-website-pages")).toBe(true);
    expect(ids.has("missing-website-content-owner")).toBe(true);
    expect(ids.has("missing-website-payments")).toBe(true);
    expect(ids.has("missing-website-budget")).toBe(true);
    expect(ids.has("missing-website-definition-of-done")).toBe(true);
  });

  it("does not flag website-payments when a payment provider is specified", () => {
    const text =
      "Build a 5-page website with online ordering via Stripe. We will provide copy and photos.";
    const findings = extractRuleFindings(text);
    const missingIds = new Set(findings.filter((f) => f.label === "missing").map((m) => m.id));

    expect(missingIds.has("missing-website-payments")).toBe(false);
    expect(missingIds.has("missing-website-content-owner")).toBe(false);
  });

  it("produces few or zero missing items for a detailed website request", () => {
    const text =
      "Build a 5-page website with login, payments, and a contact form. " +
      "We will provide copy and logo, and you handle hosting on Vercel. " +
      "Style reference site: https://stripe.com. Launch by 15 Jan. " +
      "Budget is $3000. Done means deployed live with 2 rounds of revisions.";
    const findings = extractRuleFindings(text);
    const missing = findings.filter((f) => f.label === "missing");

    expect(missing).toHaveLength(0);
  });

  it("flags missing mobile-app decisions appropriately", () => {
    const text = "Build an iOS mobile app";
    const missing = findMissing(text, [], "mobile-app");
    const ids = new Set(missing.map((m) => m.id));

    expect(ids.has("missing-mobile-platforms")).toBe(false);
    expect(ids.has("missing-mobile-screens")).toBe(true);
    expect(ids.has("missing-mobile-budget")).toBe(true);
    expect(ids.has("missing-mobile-deadline")).toBe(true);
  });

  it("returns empty array for empty text", () => {
    expect(findMissing("", [], "website")).toEqual([]);
  });
});
