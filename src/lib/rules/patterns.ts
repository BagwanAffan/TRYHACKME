import type { RawMatch } from "@/lib/rules/vague-terms";

const MONTH_PATTERN =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";

const WEEKDAY_PATTERN = "(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)";

const NUMBER_WORD_PATTERN = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";

const QUANTIFIED_UNITS =
  "(?:pages?|screens?|views?|logos?|templates?|sections?|dashboards?|reports?|videos?|banners?|mockups?|wireframes?|slides?|emails?|posts?|modules?|forms?)";

const DELIVERABLE_NOUNS: ReadonlyArray<{ pattern: string; title: string }> = [
  { pattern: "e-?commerce\\s+(?:site|website|store|platform)", title: "E-commerce site" },
  { pattern: "landing\\s+pages?", title: "Landing page" },
  { pattern: "web\\s+apps?", title: "Web app" },
  { pattern: "mobile\\s+apps?", title: "Mobile app" },
  { pattern: "online\\s+stores?", title: "Online store" },
  { pattern: "websites?", title: "Website" },
  { pattern: "apps?", title: "App" },
  { pattern: "logos?", title: "Logo" },
  { pattern: "dashboards?", title: "Dashboard" },
  { pattern: "reports?", title: "Report" },
  { pattern: "videos?", title: "Video" },
  { pattern: "prototypes?", title: "Prototype" },
  { pattern: "wireframes?", title: "Wireframe" },
  { pattern: "brochures?", title: "Brochure" },
  { pattern: "newsletters?", title: "Newsletter" },
];

const FEATURE_TRIGGER_REGEX =
  /(?<![A-Za-z0-9])(?:with|including|needs|need\s+to\s+have|should\s+(?:have|include|support)|must\s+(?:have|include|support))\s+([^.!?\n;]+)/gi;

const FEATURE_STOP_TAIL_REGEX =
  /\s+(?:by|before|until|after|on|within|in\s+\d+|next\s+week|next\s+month|quickly|asap|soon|urgently|right\s+away|immediately|we\s+will|our\s+\w+\s+is|you\s+handle)\b.*$/i;

const DELIVERABLE_OR_VAGUE_NOISE_REGEX =
  /\b(?:website|web\s+app|mobile\s+app|landing\s+page|online\s+store|logo|dashboard|report|video|modern|clean|minimal|minimalist|simple|user-friendly|mobile-friendly|seo-friendly|responsive|fast|quick|professional)\b/i;

const NON_FEATURE_WORDS = new Set([
  "etc",
  "and so on",
  "and more",
  "more",
  "modern",
  "clean",
  "simple",
  "fast",
  "quick",
  "quickly",
  "asap",
  "soon",
  "basic",
  "standard",
  "advanced",
  "various",
  "some",
  "many",
  "several",
  "a few",
  "something",
  "everything",
  "nothing",
]);

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function collectRegexMatches(
  text: string,
  regex: RegExp,
  build: (hit: RegExpExecArray) => RawMatch | null,
): RawMatch[] {
  const results: RawMatch[] = [];
  let hit: RegExpExecArray | null;

  while ((hit = regex.exec(text)) !== null) {
    if (hit[0].length === 0) {
      regex.lastIndex += 1;
      continue;
    }
    const item = build(hit);
    if (item) {
      results.push(item);
    }
  }

  return results;
}

export function findDateMatches(text: string): RawMatch[] {
  const confirmedPatterns = [
    new RegExp(
      `(?<![A-Za-z0-9])(?:(?:by|on|before|until)\\s+)?\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH_PATTERN}(?:\\s*,?\\s*\\d{4})?(?![A-Za-z0-9])`,
      "gi",
    ),
    new RegExp(
      `(?<![A-Za-z0-9])(?:(?:by|on|before|until)\\s+)?${MONTH_PATTERN}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*,?\\s*\\d{4})?(?![A-Za-z0-9])`,
      "gi",
    ),
    /(?<![A-Za-z0-9])(?:(?:by|on|before|until)\s+)?\d{4}-\d{2}-\d{2}(?![A-Za-z0-9])/gi,
    /(?<![A-Za-z0-9])(?:(?:by|on|before|until)\s+)?\d{1,2}[/-]\d{1,2}[/-]\d{2,4}(?![A-Za-z0-9])/gi,
  ];

  const unclearPatterns = [
    new RegExp(
      `(?<![A-Za-z0-9])(?:(?:by|on|before|in|within|until)\\s+)?(?:this|next|coming|end\\s+of(?:\\s+the)?|early|mid|late)\\s+(?:week|month|quarter|year|weekend|${WEEKDAY_PATTERN}|spring|summer|fall|autumn|winter)(?![A-Za-z0-9])`,
      "gi",
    ),
    new RegExp(
      `(?<![A-Za-z0-9])(?:in|within)\\s+(?:\\d+|a|an|a\\s+couple\\s+of|a\\s+few|several|${NUMBER_WORD_PATTERN})\\s+(?:hours?|days?|weeks?|months?)(?![A-Za-z0-9])`,
      "gi",
    ),
    new RegExp(
      `(?<![A-Za-z0-9])(?:tomorrow|tonight|by\\s+${WEEKDAY_PATTERN}|Q[1-4](?:\\s+\\d{4})?)(?![A-Za-z0-9])`,
      "gi",
    ),
    /(?<![A-Za-z0-9])(?:by|before|after|until|around)\s+(?:Diwali|Eid|Christmas|Easter|Thanksgiving|Hanukkah|Holi|New\s+Year(?:'s)?|the\s+event|the\s+conference|launch)(?![A-Za-z0-9])/gi,
  ];

  const results: RawMatch[] = [];

  for (const regex of confirmedPatterns) {
    results.push(
      ...collectRegexMatches(text, regex, (hit) => ({
        label: "confirmed",
        category: "date",
        title: `Target date (${hit[0]})`,
        quote: hit[0],
        start: hit.index,
        end: hit.index + hit[0].length,
        reason: "Specific calendar date stated by the client.",
        priority: 2,
        key: `date:confirmed:${hit[0].toLowerCase()}`,
      })),
    );
  }

  for (const regex of unclearPatterns) {
    results.push(
      ...collectRegexMatches(text, regex, (hit) => ({
        label: "unclear",
        category: "date",
        title: `Relative deadline (${hit[0]})`,
        quote: hit[0],
        start: hit.index,
        end: hit.index + hit[0].length,
        reason: `'${hit[0]}' is relative or event-based and gives no exact calendar date.`,
        priority: 1,
        key: `date:unclear:${hit[0].toLowerCase()}`,
      })),
    );
  }

  return results;
}

export function findQuantifiedDeliverableMatches(text: string): RawMatch[] {
  const regex = new RegExp(
    `(?<![A-Za-z0-9])(?:\\d+|${NUMBER_WORD_PATTERN})(?:[-\\s]+(?!(?:and|or|with|for|of|in|to)\\b)[A-Za-z-]+)?[-\\s]+${QUANTIFIED_UNITS}(?![A-Za-z0-9])`,
    "gi",
  );

  return collectRegexMatches(text, regex, (hit) => ({
    label: "confirmed",
    category: "deliverable",
    title: capitalize(hit[0].replace(/\s+/g, " ")),
    quote: hit[0],
    start: hit.index,
    end: hit.index + hit[0].length,
    reason: "Explicit deliverable quantity stated in the request.",
    priority: 2,
    key: `deliverable:qty:${hit[0].toLowerCase()}`,
  }));
}

export function findDeliverableNounMatches(text: string): RawMatch[] {
  const results: RawMatch[] = [];

  for (const entry of DELIVERABLE_NOUNS) {
    const regex = new RegExp(`(?<![A-Za-z0-9-])${entry.pattern}(?![A-Za-z0-9-])`, "gi");
    results.push(
      ...collectRegexMatches(text, regex, (hit) => ({
        label: "confirmed",
        category: "deliverable",
        title: entry.title,
        quote: hit[0],
        start: hit.index,
        end: hit.index + hit[0].length,
        reason: "Explicit deliverable named in the request.",
        priority: 2,
        key: `deliverable:noun:${entry.title.toLowerCase()}`,
      })),
    );
  }

  return results;
}

function splitFeatureSegment(
  text: string,
  segmentStart: number,
  rawSegment: string,
): Array<{ quote: string; start: number; end: number }> {
  const trimmedTail = rawSegment.replace(FEATURE_STOP_TAIL_REGEX, "");
  const parts: Array<{ quote: string; start: number; end: number }> = [];

  const separatorRegex = /,?\s*\b(?:including|with)\b|,|\s+&\s+|\s+and\s+/gi;
  let cursor = 0;
  let sep: RegExpExecArray | null;

  const pushChunk = (rawChunk: string, baseOffset: number) => {
    let localStart = 0;
    let localEnd = rawChunk.length;

    const leadingTrim = /^[^\p{L}\p{N}]+/u.exec(rawChunk.slice(localStart, localEnd));
    if (leadingTrim) {
      localStart += leadingTrim[0].length;
    }
    const trailingTrim = /[^\p{L}\p{N})]+$/u.exec(rawChunk.slice(localStart, localEnd));
    if (trailingTrim) {
      localEnd -= trailingTrim[0].length;
    }

    const articleMatch = /^(?:a|an|the)\s+/i.exec(rawChunk.slice(localStart, localEnd));
    if (articleMatch) {
      localStart += articleMatch[0].length;
    }

    const afterArticleTrailing = /[^\p{L}\p{N})]+$/u.exec(rawChunk.slice(localStart, localEnd));
    if (afterArticleTrailing) {
      localEnd -= afterArticleTrailing[0].length;
    }

    if (localEnd <= localStart) return;

    const absStart = baseOffset + localStart;
    const absEnd = baseOffset + localEnd;
    const quote = text.slice(absStart, absEnd);

    if (quote.length >= 2) {
      parts.push({ quote, start: absStart, end: absEnd });
    }
  };

  while ((sep = separatorRegex.exec(trimmedTail)) !== null) {
    pushChunk(trimmedTail.slice(cursor, sep.index), segmentStart + cursor);
    cursor = sep.index + sep[0].length;
  }
  pushChunk(trimmedTail.slice(cursor), segmentStart + cursor);

  return parts;
}

function isLikelyConcreteFeature(quote: string): boolean {
  const normalized = quote.toLowerCase().trim();
  if (NON_FEATURE_WORDS.has(normalized)) return false;
  if (
    new RegExp(
      `^(?:\\d+|${NUMBER_WORD_PATTERN})(?:[-\\s]+[A-Za-z-]+)?[-\\s]+${QUANTIFIED_UNITS}$`,
      "i",
    ).test(normalized)
  ) {
    return false;
  }
  if (/^(?:we|i|you|they|our|my)\b/i.test(normalized)) return false;
  if (DELIVERABLE_OR_VAGUE_NOISE_REGEX.test(normalized)) return false;
  if (quote.split(/\s+/).length > 5) return false;
  return /[a-z]/i.test(normalized);
}

export function findFeatureMatches(text: string): RawMatch[] {
  const results: RawMatch[] = [];
  const regex = new RegExp(FEATURE_TRIGGER_REGEX.source, FEATURE_TRIGGER_REGEX.flags);
  let hit: RegExpExecArray | null;

  while ((hit = regex.exec(text)) !== null) {
    const segment = hit[1];
    const segmentStart = hit.index + hit[0].length - segment.length;
    const chunks = splitFeatureSegment(text, segmentStart, segment);

    for (const chunk of chunks) {
      if (!isLikelyConcreteFeature(chunk.quote)) continue;
      results.push({
        label: "confirmed",
        category: "feature",
        title: capitalize(chunk.quote),
        quote: chunk.quote,
        start: chunk.start,
        end: chunk.end,
        reason: "Feature explicitly requested by the client.",
        priority: 2,
        key: `feature:${chunk.quote.toLowerCase()}`,
      });
    }
  }

  return results;
}

export function findResponsibilityMatches(text: string): RawMatch[] {
  const patterns = [
    /\b(?:we|I|our\s+team|the\s+client|client)\s+(?:will|can|'ll|are\s+going\s+to)\s+(?:provide|supply|send|share|prepare|write|handle|manage|cover|deliver)\b[^.,;!?\n]*/gi,
    /\b(?:our|my|the)\s+(?:logo|branding|brand\s+assets?|copy|content|text|photos?|images?|videos?|domain|hosting|assets?)\s+(?:is|are)\s+(?:already\s+)?(?:ready|done|final|finalized|prepared|available|provided)\b[^.,;!?\n]*/gi,
    /\b(?:we|I|our\s+team)\s+(?:already\s+)?have\s+(?:the\s+|our\s+)?(?:logo|branding|copy|content|text|photos?|images?|domain|hosting|assets?)\b[^.,;!?\n]*/gi,
    /\b(?:you|your\s+team|developer|agency|freelancer)\s+(?:will|should|can|'ll|need\s+to|needs\s+to)?\s*(?:handle|manage|set\s+up|setup|configure|provide|cover|host|deploy|write|take\s+care\s+of)\b[^.,;!?\n]*/gi,
  ];

  const results: RawMatch[] = [];
  const clauseSplitRegex = /\s+and\s+(?=(?:we|I|you|our|my|the\s+client)\b)/i;

  for (const regex of patterns) {
    results.push(
      ...collectRegexMatches(text, regex, (hit) => {
        const splitIdx = hit[0].search(clauseSplitRegex);
        const rawSlice = splitIdx >= 0 ? hit[0].slice(0, splitIdx) : hit[0];
        const trimmed = rawSlice.trimEnd();
        if (!trimmed) return null;

        const start = hit.index;
        const end = start + trimmed.length;
        const quote = text.slice(start, end);

        return {
          label: "confirmed",
          category: "responsibility",
          title: "Responsibility assignment",
          quote,
          start,
          end,
          reason: "Client stated ownership or asset readiness.",
          priority: 2,
          key: `responsibility:${quote.toLowerCase()}`,
        };
      }),
    );
  }

  return results;
}
