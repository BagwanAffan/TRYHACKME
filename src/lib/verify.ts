import { FindingSchema, UNVERIFIED_QUOTE_REASON, type Finding } from "@/lib/schemas";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findNormalizedSpan(text: string, quote: string): { start: number; end: number } | null {
  const tokens = quote.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return null;
  }

  const firstChar = tokens[0][0];
  const lastToken = tokens[tokens.length - 1];
  const lastChar = lastToken[lastToken.length - 1];

  const prefix = /[A-Za-z0-9]/.test(firstChar) ? "(?<![A-Za-z0-9])" : "";
  const suffix = /[A-Za-z0-9]/.test(lastChar) ? "(?![A-Za-z0-9])" : "";
  const body = tokens.map(escapeRegex).join("\\s+");

  const regex = new RegExp(`${prefix}${body}${suffix}`, "i");
  const hit = regex.exec(text);
  if (!hit) {
    return null;
  }

  return {
    start: hit.index,
    end: hit.index + hit[0].length,
  };
}

export function verifyFindings(text: string, findings: readonly Finding[]): Finding[] {
  const verified: Finding[] = [];

  for (const finding of findings) {
    const title = finding.title.trim();
    if (!title) {
      continue;
    }

    if (finding.label === "missing") {
      verified.push(
        FindingSchema.parse({
          ...finding,
          title,
          quote: null,
          start: null,
          end: null,
        }),
      );
      continue;
    }

    const rawQuote = finding.quote?.trim() ?? "";
    if (!rawQuote) {
      continue;
    }

    const span = findNormalizedSpan(text, rawQuote);
    if (span) {
      verified.push(
        FindingSchema.parse({
          ...finding,
          title,
          quote: text.slice(span.start, span.end),
          start: span.start,
          end: span.end,
        }),
      );
      continue;
    }

    verified.push(
      FindingSchema.parse({
        ...finding,
        label: "unclear",
        title,
        quote: null,
        start: null,
        end: null,
        reason: UNVERIFIED_QUOTE_REASON,
      }),
    );
  }

  return verified;
}
