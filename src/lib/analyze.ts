import {
  AnalyzeResultSchema,
  type AnalyzeProvider,
  type AnalyzeResult,
  type FallbackReason,
  type Finding,
} from "@/lib/schemas";
import { extractRuleFindings } from "@/lib/rules/extract";
import { LLMError, normalizeToLLMError, type LLMProviderConfig } from "@/lib/ai/client";
import { getAIConfig, HARD_AI_DEADLINE_MS } from "@/lib/ai/config";
import { extractWithAI, type ExtractWithAIResult, type LLMCaller } from "@/lib/ai/extract";
import { verifyFindings } from "@/lib/verify";

export const MAX_AI_MISSING_ITEMS = 3;

export interface AnalyzeOptions {
  llmCall?: LLMCaller;
  extractAI?: (text: string) => Promise<Finding[] | ExtractWithAIResult>;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  deadlineMs?: number;
  providers?: readonly LLMProviderConfig[];
}

const FILLER_WORDS = new Set([
  "project",
  "delivery",
  "details",
  "detail",
  "requirements",
  "requirement",
  "specifications",
  "specification",
  "guidelines",
  "guideline",
  "needed",
  "setup",
  "system",
  "information",
  "info",
  "and",
  "or",
  "the",
  "for",
  "of",
  "in",
  "to",
  "on",
  "with",
  "a",
  "an",
]);

const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ["budget", "cost", "price", "pricing", "fee", "fees", "rate", "rates"],
  [
    "deadline",
    "deadlines",
    "delivery date",
    "delivery dates",
    "timeline",
    "timelines",
    "launch date",
    "launch dates",
    "due date",
    "due dates",
    "schedule",
    "target date",
  ],
  [
    "content",
    "copy",
    "text",
    "photos",
    "photo",
    "images",
    "image",
    "content owner",
    "content provider",
    "copywriting",
  ],
  ["revisions", "revision", "revision rounds", "feedback rounds", "iterations", "edits"],
  [
    "pages",
    "page",
    "screens",
    "screen",
    "number of pages",
    "number of screens",
    "page count",
    "screen count",
  ],
  ["definition of done", "acceptance criteria", "sign off", "sign-off", "handoff", "handover"],
  ["hosting", "domain", "hosting and domain", "deployment"],
  [
    "style",
    "style references",
    "visual style",
    "design guidelines",
    "branding",
    "brand guidelines",
  ],
  ["payment", "payments", "checkout", "payment gateway", "payment method", "payment methods"],
];

export function normalizeMissingTitle(title: string): { text: string; tokens: string[] } {
  const rawTokens = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const meaningful = rawTokens.filter((token) => !FILLER_WORDS.has(token));
  const tokens = meaningful.length > 0 ? meaningful : rawTokens;
  return {
    text: tokens.join(" "),
    tokens,
  };
}

function getMatchedSynonymGroups(normalizedText: string, tokens: readonly string[]): Set<number> {
  const matched = new Set<number>();
  const tokenSet = new Set(tokens);

  SYNONYM_GROUPS.forEach((group, groupIdx) => {
    for (const term of group) {
      if (term.includes(" ")) {
        if (normalizedText.includes(term)) {
          matched.add(groupIdx);
          break;
        }
      } else if (tokenSet.has(term)) {
        matched.add(groupIdx);
        break;
      }
    }
  });

  return matched;
}

export function areMissingFindingsSimilar(a: Finding, b: Finding): boolean {
  const normA = normalizeMissingTitle(a.title);
  const normB = normalizeMissingTitle(b.title);

  if (!normA.text || !normB.text) {
    return false;
  }

  if (normA.text === normB.text) {
    return true;
  }

  const groupsA = getMatchedSynonymGroups(normA.text, normA.tokens);
  const groupsB = getMatchedSynonymGroups(normB.text, normB.tokens);
  for (const g of groupsA) {
    if (groupsB.has(g)) {
      return true;
    }
  }

  if (a.category === b.category) {
    const setA = new Set(normA.tokens);
    let overlap = 0;
    for (const token of new Set(normB.tokens)) {
      if (setA.has(token)) {
        overlap += 1;
      }
    }
    if (overlap >= 2) {
      return true;
    }
    if (overlap >= 1 && (normA.tokens.length === 1 || normB.tokens.length === 1)) {
      return true;
    }
  }

  return false;
}

function isDuplicateSpanFinding(candidate: Finding, existing: readonly Finding[]): boolean {
  const { start, end } = candidate;
  if (start !== null && end !== null) {
    return existing.some((item) => {
      if (item.start === null || item.end === null) return false;
      if (item.start === start && item.end === end) return true;
      const overlaps = item.start < end && start < item.end;
      return overlaps && item.category === candidate.category;
    });
  }

  const normCandidate = normalizeMissingTitle(candidate.title);
  return existing.some(
    (item) =>
      item.start === null &&
      item.label === candidate.label &&
      item.category === candidate.category &&
      normalizeMissingTitle(item.title).text === normCandidate.text,
  );
}

export function mergeAndDedupeFindings(
  ruleFindings: readonly Finding[],
  aiFindings: readonly Finding[],
): Finding[] {
  const merged: Finding[] = [...ruleFindings];
  const ruleMissing = ruleFindings.filter((f) => f.label === "missing");

  const aiNonMissing = aiFindings.filter((f) => f.label !== "missing");
  for (const candidate of aiNonMissing) {
    if (!isDuplicateSpanFinding(candidate, merged)) {
      merged.push(candidate);
    }
  }

  const aiMissingCandidates = aiFindings
    .filter((f) => f.label === "missing" && f.reason.trim().length > 0)
    .sort((a, b) => a.priority - b.priority);

  const acceptedAiMissing: Finding[] = [];
  for (const candidate of aiMissingCandidates) {
    if (acceptedAiMissing.length >= MAX_AI_MISSING_ITEMS) {
      break;
    }

    const duplicatesRule = ruleMissing.some((ruleItem) =>
      areMissingFindingsSimilar(ruleItem, candidate),
    );
    if (duplicatesRule) {
      continue;
    }

    const duplicatesPriorAi = acceptedAiMissing.some((aiItem) =>
      areMissingFindingsSimilar(aiItem, candidate),
    );
    if (duplicatesPriorAi) {
      continue;
    }

    acceptedAiMissing.push(candidate);
    merged.push(candidate);
  }

  return merged.sort((a, b) => a.priority - b.priority);
}

export function analyzeRulesOnly(text: string): AnalyzeResult {
  const ruleFindings = extractRuleFindings(text);
  const sortedRuleFindings = [...ruleFindings].sort((a, b) => a.priority - b.priority);

  return AnalyzeResultSchema.parse({
    findings: sortedRuleFindings,
    mode: "rules-only",
    provider: "none",
  });
}

async function runWithHardDeadline<T>(work: Promise<T>, deadlineMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new LLMError("timeout", "AI analysis exceeded overall request deadline."));
        }, deadlineMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function analyze(text: string, options: AnalyzeOptions = {}): Promise<AnalyzeResult> {
  const ruleFindings = extractRuleFindings(text);
  const sortedRuleFindings = [...ruleFindings].sort((a, b) => a.priority - b.priority);

  const hasCustomAI = Boolean(
    options.extractAI || options.llmCall || options.providers || options.fetchFn,
  );

  if (!hasCustomAI) {
    try {
      const cfg = getAIConfig();
      if (!cfg.primary && !cfg.fallback) {
        return AnalyzeResultSchema.parse({
          findings: sortedRuleFindings,
          mode: "rules-only",
          provider: "none",
          fallbackReason: "missing_config",
        });
      }
    } catch {
      return AnalyzeResultSchema.parse({
        findings: sortedRuleFindings,
        mode: "rules-only",
        provider: "none",
        fallbackReason: "missing_config",
      });
    }
  }

  const deadlineMs = options.deadlineMs ?? HARD_AI_DEADLINE_MS;
  const existingTitles = ruleFindings.map((f) => f.title);

  try {
    const extractionPromise = (async (): Promise<{
      rawAiFindings: Finding[];
      provider: AnalyzeProvider;
    }> => {
      if (options.extractAI) {
        const extracted = await options.extractAI(text);
        if (Array.isArray(extracted)) {
          return { rawAiFindings: extracted, provider: "primary" };
        }
        return { rawAiFindings: extracted.findings, provider: extracted.provider };
      }

      const extracted = await extractWithAI(text, {
        llmCall: options.llmCall,
        fetchFn: options.fetchFn,
        timeoutMs: options.timeoutMs,
        providers: options.providers,
        existingTitles,
      });
      return { rawAiFindings: extracted.findings, provider: extracted.provider };
    })();

    const { rawAiFindings, provider } = await runWithHardDeadline(extractionPromise, deadlineMs);

    const verifiedAiFindings = verifyFindings(text, rawAiFindings);
    const merged = mergeAndDedupeFindings(ruleFindings, verifiedAiFindings);

    return AnalyzeResultSchema.parse({
      findings: merged,
      mode: "ai",
      provider,
    });
  } catch (error) {
    const llmError = normalizeToLLMError(error);
    const fallbackReason: FallbackReason = llmError.type;
    return AnalyzeResultSchema.parse({
      findings: sortedRuleFindings,
      mode: "rules-only",
      provider: "none",
      fallbackReason,
    });
  }
}
