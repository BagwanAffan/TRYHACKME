import type { Finding } from "@/lib/schemas";

export interface HighlightSegment {
  key: string;
  text: string;
  findingId: string | null;
  label: "confirmed" | "unclear" | null;
  title: string | null;
}

interface SpanCandidate {
  findingId: string;
  label: "confirmed" | "unclear";
  title: string;
  start: number;
  end: number;
}

/**
 * Splits `text` into ordered, non-overlapping segments so highlighted spans
 * match the exact character offsets from `findings` and reconstruct `text` verbatim.
 */
export function buildHighlightSegments(
  text: string,
  findings: readonly Finding[],
): HighlightSegment[] {
  if (!text) {
    return [];
  }

  const candidates: SpanCandidate[] = [];
  for (const finding of findings) {
    if (finding.label === "missing") continue;
    if (finding.start === null || finding.end === null) continue;
    if (finding.start < 0 || finding.end > text.length || finding.end <= finding.start) {
      continue;
    }

    candidates.push({
      findingId: finding.id,
      label: finding.label,
      title: finding.title,
      start: finding.start,
      end: finding.end,
    });
  }

  candidates.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - b.start - (a.end - a.start);
  });

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  for (const span of candidates) {
    if (span.start < cursor) {
      continue;
    }

    if (span.start > cursor) {
      segments.push({
        key: `plain-${cursor}-${span.start}`,
        text: text.slice(cursor, span.start),
        findingId: null,
        label: null,
        title: null,
      });
    }

    segments.push({
      key: `hl-${span.findingId}-${span.start}-${span.end}`,
      text: text.slice(span.start, span.end),
      findingId: span.findingId,
      label: span.label,
      title: span.title,
    });

    cursor = span.end;
  }

  if (cursor < text.length) {
    segments.push({
      key: `plain-${cursor}-${text.length}`,
      text: text.slice(cursor),
      findingId: null,
      label: null,
      title: null,
    });
  }

  return segments;
}
