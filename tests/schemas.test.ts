import { describe, expect, it } from "vitest";
import {
  AnalyzeRequestSchema,
  AnalyzeResultSchema,
  FindingSchema,
  MAX_REQUEST_CHARS,
  UNVERIFIED_QUOTE_REASON,
} from "@/lib/schemas";

describe("BriefReady core schemas", () => {
  it("accepts a valid confirmed finding with exact quote and offsets", () => {
    const result = FindingSchema.safeParse({
      id: "f-1",
      label: "confirmed",
      category: "feature",
      title: "Online ordering",
      quote: "online ordering",
      start: 12,
      end: 27,
      reason: "Explicitly requested by the client.",
      source: "rule",
      priority: 2,
    });

    expect(result.success).toBe(true);
  });

  it("accepts a valid missing finding when quote and offsets are null", () => {
    const result = FindingSchema.safeParse({
      id: "f-2",
      label: "missing",
      category: "date",
      title: "Launch date",
      quote: null,
      start: null,
      end: null,
      reason: "No target launch date was mentioned.",
      source: "rule",
      priority: 1,
    });

    expect(result.success).toBe(true);
  });

  it("rejects a missing finding that includes a non-null quote or offset", () => {
    const result = FindingSchema.safeParse({
      id: "f-3",
      label: "missing",
      category: "date",
      title: "Launch date",
      quote: "ASAP",
      start: 0,
      end: 4,
      reason: "Should be null when missing.",
      source: "rule",
      priority: 1,
    });

    expect(result.success).toBe(false);
  });

  it("rejects an unclear finding without quote or valid offsets", () => {
    const result = FindingSchema.safeParse({
      id: "f-4",
      label: "unclear",
      category: "date",
      title: "Target timeline",
      quote: null,
      start: null,
      end: null,
      reason: "'ASAP' gives no date",
      source: "ai",
      priority: 1,
    });

    expect(result.success).toBe(false);
  });

  it("validates a complete AnalyzeResult", () => {
    const parsed = AnalyzeResultSchema.safeParse({
      mode: "rules-only",
      provider: "none",
      findings: [
        {
          id: "f-1",
          label: "unclear",
          category: "date",
          title: "Delivery date",
          quote: "ASAP",
          start: 20,
          end: 24,
          reason: "'ASAP' gives no date",
          source: "rule",
          priority: 1,
        },
      ],
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects empty or over-5000-char requestText in AnalyzeRequestSchema", () => {
    expect(AnalyzeRequestSchema.safeParse({ requestText: "   " }).success).toBe(false);
    expect(
      AnalyzeRequestSchema.safeParse({ requestText: "a".repeat(MAX_REQUEST_CHARS + 1) }).success,
    ).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({ requestText: "Need a bakery website." }).success).toBe(
      true,
    );
  });

  it("accepts a downgraded unverified unclear finding with null quote", () => {
    const parsed = FindingSchema.safeParse({
      id: "ai-1",
      label: "unclear",
      category: "constraint",
      title: "Budget",
      quote: null,
      start: null,
      end: null,
      reason: UNVERIFIED_QUOTE_REASON,
      source: "ai",
      priority: 1,
    });
    expect(parsed.success).toBe(true);
  });
});
