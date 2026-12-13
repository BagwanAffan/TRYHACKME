import { describe, expect, it } from "vitest";
import { buildHighlightSegments } from "@/lib/highlight";
import type { Finding } from "@/lib/schemas";

function makeFinding(overrides: Partial<Finding>): Finding {
  return {
    id: "f-1",
    label: "confirmed",
    category: "deliverable",
    title: "Website",
    quote: "website",
    start: 0,
    end: 7,
    reason: "Explicit deliverable.",
    source: "rule",
    priority: 2,
    ...overrides,
  };
}

describe("buildHighlightSegments", () => {
  it("returns empty array for empty text", () => {
    expect(buildHighlightSegments("", [])).toEqual([]);
  });

  it("reconstructs the original text verbatim around confirmed and unclear spans", () => {
    const text = "Build a modern website quickly.";
    const findings: Finding[] = [
      makeFinding({
        id: "f-1",
        label: "unclear",
        title: "Modern",
        quote: "modern",
        start: 8,
        end: 14,
      }),
      makeFinding({
        id: "f-2",
        label: "confirmed",
        title: "Website",
        quote: "website",
        start: 15,
        end: 22,
      }),
      makeFinding({
        id: "f-3",
        label: "unclear",
        title: "Quickly",
        quote: "quickly",
        start: 23,
        end: 30,
      }),
      makeFinding({
        id: "f-4",
        label: "missing",
        title: "Budget",
        quote: null,
        start: null,
        end: null,
      }),
    ];

    const segments = buildHighlightSegments(text, findings);
    expect(segments.map((s) => s.text).join("")).toBe(text);

    const highlighted = segments.filter((s) => s.findingId !== null);
    expect(highlighted).toHaveLength(3);
    expect(highlighted.map((s) => [s.text, s.label])).toEqual([
      ["modern", "unclear"],
      ["website", "confirmed"],
      ["quickly", "unclear"],
    ]);
  });

  it("ignores overlapping or out-of-bounds spans without duplicating characters", () => {
    const text = "Build a 5-page website.";
    const findings: Finding[] = [
      makeFinding({ id: "f-1", start: 8, end: 14, quote: "5-page" }),
      makeFinding({ id: "f-2", start: 10, end: 22, quote: "page website" }),
      makeFinding({ id: "f-3", start: -1, end: 5, quote: "bad" }),
      makeFinding({ id: "f-4", start: 0, end: 999, quote: "too long" }),
    ];

    const segments = buildHighlightSegments(text, findings);
    expect(segments.map((s) => s.text).join("")).toBe(text);
    expect(segments.filter((s) => s.findingId !== null)).toHaveLength(1);
  });
});
